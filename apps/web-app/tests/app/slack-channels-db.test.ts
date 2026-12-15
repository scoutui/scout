import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Pool } from "pg";
import { revalidatePath } from "next/cache";
import { addChannel, removeChannel, sendTest, testWebhook } from "@/app/settings/slack-channel-actions";
import { getPool } from "@/db/client";
import { NOTIFICATIONS_REFUSAL } from "@/lib/access";
import { publishScan } from "@/lib/scan-projection";
import { listSlackChannels } from "@/lib/slack-channels";
import { runNotifications } from "@/worker/notifications";
import { artifact, component, packageExport, resolvedAt } from "../../../../packages/web-shared/tests/helpers/builders.js";
import { insertPerson } from "../helpers/people";
import { openReadModelDatabase } from "../helpers/read-model-db";
import { answer, startSlack } from "../helpers/slack";

const session = vi.hoisted(() => ({ current: null as { user: { id: string } } | null }));
vi.mock("@/auth", () => ({ auth: vi.fn(async () => session.current) }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

// biome-ignore lint/complexity/useLiteralKeys: env access
const RUN_DB = process.env["DATABASE_URL"] != null;

const AUTH_SECRET = "test-auth-secret";
const PATH = "/services/T000/B000/design-system-token";
const WEBHOOK = `https://hooks.slack.com${PATH}`;
const TEST_TEXT = "Test message from Scout";
const UNREACHABLE = "Couldn't reach Slack. Try again.";
const NAME_TAKEN = "Another channel has this name. Enter a different one.";
const REFUSED = "Slack refused the test message. Create a new webhook and paste its URL.";

const legacyButton = component(packageExport("@acme/ui", "LegacyButton"));

/** A scan of acme/web with `uses` uses of LegacyButton from @acme/ui. */
function scan(scanId: string, day: number, uses: number) {
  const built = artifact({
    scanId, repoId: "acme/web", scannedAt: `2026-09-0${day}T00:00:00Z`, components: [legacyButton],
    occurrences: Array.from({ length: uses }, (_, index) => resolvedAt(legacyButton, "src/page.tsx", index + 1)),
  });
  built.meta.repo.commit = `commit-${scanId}`;
  return built;
}

describe.skipIf(!RUN_DB)("Slack channel actions against PostgreSQL", { timeout: 30_000 }, () => {
  let pool: Pool;
  let database: ReturnType<typeof openReadModelDatabase>;
  let admin: string;
  let slack: Awaited<ReturnType<typeof startSlack>>;
  let lines: string[];

  const signInAs = (userId: string) => {
    session.current = { user: { id: userId } };
  };
  const stored = async (): Promise<string[]> =>
    (await pool.query("SELECT to_jsonb(destination)::text AS columns FROM notification_destinations AS destination ORDER BY name")).rows
      .map(({ columns }) => columns);

  /** Adds #design-system as the signed-in person and returns its id. */
  async function addDesignSystem(): Promise<string> {
    const added = await addChannel({ url: WEBHOOK, name: "#design-system" });
    if (!added.ok) throw new Error(`The channel wasn't added: ${JSON.stringify(added)}`);
    return added.id;
  }

  /** Publishes a scan of acme/web with a deprecated component, then one with two more uses of it. */
  async function publishNewDeprecatedUses(): Promise<void> {
    await pool.query(`INSERT INTO governance (id, grain, target_package, target_export, disposition)
      VALUES ('legacy-button', 'component', '@acme/ui', 'LegacyButton', '{"kind":"retired","reason":"Unused"}')`);
    for (const [scanId, day, uses] of [["before", 1, 1], ["after", 2, 3]] as const) {
      await publishScan(pool, scan(scanId, day, uses), { uploadedByUserId: null, rescan: false });
    }
  }

  /** Runs the worker's loop until every due message has been claimed, then stops it. */
  async function runWorker(): Promise<void> {
    const stop = new AbortController();
    const loop = runNotifications(pool, { authSecret: AUTH_SECRET, dashboardUrl: null, signal: stop.signal, idleMs: 5 });
    await vi.waitFor(async () => {
      expect((await pool.query("SELECT 1 FROM notifications WHERE available_at <= now()")).rowCount).toBe(0);
    }, { timeout: 10_000, interval: 10 });
    stop.abort();
    await loop;
  }

  beforeAll(async () => {
    database = openReadModelDatabase();
    pool = await database.pool;
  });

  beforeEach(async () => {
    vi.stubEnv("DATABASE_URL", pool.options.connectionString);
    vi.stubEnv("AUTH_SECRET", AUTH_SECRET);
    admin = await insertPerson(pool, { email: "ana@example.com", role: "admin" });
    signInAs(admin);
    slack = await startSlack();
    lines = [];
    for (const method of ["log", "warn", "error"] as const) {
      vi.spyOn(console, method).mockImplementation((...args) => { lines.push(args.join(" ")); });
    }
  });

  afterEach(async () => {
    slack.close();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
    vi.mocked(revalidatePath).mockClear();
    session.current = null;
    await pool.query("DELETE FROM notification_destinations");
    await pool.query("DELETE FROM governance");
    await pool.query("DELETE FROM scans");
    await pool.query("DELETE FROM repos");
    await pool.query('DELETE FROM "user"');
    expect(lines.join("\n")).not.toContain("/services/");
  });

  afterAll(async () => {
    await getPool().end();
    await database.close();
  });

  it("adds a channel once Slack takes the test message, and the worker then posts a scan's new deprecated uses there", async () => {
    const added = await addChannel({ url: ` ${WEBHOOK} `, name: " #design-system " });
    expect(slack.requests.map(({ path }) => path)).toEqual([PATH]);
    const example = slack.requests[0]?.message;
    expect(example?.text).toBe(TEST_TEXT);
    expect(example?.blocks.map(({ type }) => type)).toEqual(["context", "section", "table", "container"]);
    expect(example?.blocks[0]?.elements?.[0]?.text).toBe("Test message with example data");
    expect(JSON.stringify(example?.blocks)).not.toContain("http");
    expect(revalidatePath).toHaveBeenCalledExactlyOnceWith("/settings");
    const listed = await listSlackChannels();
    expect(listed).toEqual([{ id: expect.any(String), name: "#design-system", lastSentAt: null, failedAt: null }]);
    expect(added).toEqual({ ok: true, id: listed[0]?.id });

    await publishNewDeprecatedUses();
    await runWorker();
    expect(slack.requests.map(({ path, message }) => [path, message.text])).toEqual([
      [PATH, TEST_TEXT],
      [PATH, "New deprecated uses in acme/web: LegacyButton +2"],
    ]);
    expect(await listSlackChannels()).toEqual([{ ...listed[0], lastSentAt: expect.any(String) }]);
    expect(JSON.stringify([added, listed, await stored()])).not.toContain("/services/");
  });

  it("sends a test to a channel and says when Slack doesn't take it, changing nothing either way", async () => {
    const id = await addDesignSystem();
    const before = await stored();
    slack.answers.push(answer(200), answer(404), answer(500), answer(429));

    expect(await sendTest(id)).toEqual({ ok: true });
    expect(await sendTest(id)).toEqual({ ok: false, error: "Slack refused the test message. Remove the channel and add it again with a new webhook." });
    expect(await sendTest(id)).toEqual({ ok: false, error: UNREACHABLE });
    expect(await sendTest(id)).toEqual({ ok: false, error: UNREACHABLE });
    expect(slack.requests.map(({ path, message }) => [path, message.text])).toEqual(Array.from({ length: 5 }, () => [PATH, TEST_TEXT]));
    expect(await stored()).toEqual(before);
    expect(revalidatePath).toHaveBeenCalledOnce();
  });

  it("can't send to a channel added before AUTH_SECRET changed, and sends again once it's removed and added again", async () => {
    const id = await addDesignSystem();
    vi.stubEnv("AUTH_SECRET", "another-auth-secret");
    expect(await sendTest(id)).toEqual({ ok: false, error: "Couldn't read the webhook URL. Remove the channel and add it again." });
    expect(slack.requests).toHaveLength(1);
    expect(await removeChannel(id)).toEqual({ ok: true });
    expect(await listSlackChannels()).toEqual([]);
    const again = await addDesignSystem();
    expect(await sendTest(again)).toEqual({ ok: true });
    expect(await listSlackChannels()).toEqual([{ id: again, name: "#design-system", lastSentAt: null, failedAt: null }]);
    expect(slack.requests).toHaveLength(3);
  });

  it("posts nothing and stores nothing without AUTH_SECRET", async () => {
    vi.stubEnv("AUTH_SECRET", undefined);
    await expect(addChannel({ url: WEBHOOK, name: "#design-system" })).rejects.toThrow("AUTH_SECRET is not set");
    expect(slack.requests).toEqual([]);
    expect(await stored()).toEqual([]);
  });

  const errors = (url: string | null, name: string | null) => ({ ok: false, fieldErrors: { url, name } });
  it.each<[string, { url?: string; name?: string; slack?: ReturnType<typeof answer>; result: object; posted: number }]>([
    ["no URL", { url: " ", result: errors("Enter a webhook URL.", null), posted: 0 }],
    ["an address that isn't a Slack webhook", {
      url: "https://hooks.slack.com/workflows/T000/B000/token", result: errors("Enter a URL that starts with https://hooks.slack.com/services/", null), posted: 0,
    }],
    ["no name", { name: "", result: errors(null, "Enter a name."), posted: 0 }],
    ["a name another channel has", { name: "#taken", result: errors(null, NAME_TAKEN), posted: 0 }],
    ["neither a URL nor a name", { url: "", name: " ", result: errors("Enter a webhook URL.", "Enter a name."), posted: 0 }],
    ["Slack refusing the test message", {
      slack: answer(404), result: errors(REFUSED, null), posted: 1,
    }],
    ["Slack failing", { slack: answer(500), result: errors(UNREACHABLE, null), posted: 1 }],
    ["Slack limiting the rate", { slack: answer(429, { "retry-after": "30" }), result: errors(UNREACHABLE, null), posted: 1 }],
  ])("doesn't add a channel given %s", async (_name, { url = WEBHOOK, name = "#design-system", slack: answered, result, posted }) => {
    await pool.query("INSERT INTO notification_destinations (id, type, name, url_encrypted) VALUES ('taken', 'slack', '#taken', 'unreadable')");
    const before = await stored();
    if (answered) slack.answers.push(answered);
    expect(await addChannel({ url, name })).toEqual(result);
    expect(slack.requests).toHaveLength(posted);
    expect(await stored()).toEqual(before);
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("doesn't add a webhook another channel has, and adds a different one", async () => {
    await addDesignSystem();
    const before = await stored();
    expect(await addChannel({ url: WEBHOOK, name: "#foo" })).toEqual(errors("This webhook is already added as #design-system.", null));
    expect(slack.requests).toHaveLength(1);
    expect(await stored()).toEqual(before);
    expect(await addChannel({ url: `${WEBHOOK}-other`, name: "#foo" })).toMatchObject({ ok: true });
    expect((await listSlackChannels()).map(({ name }) => name)).toEqual(["#design-system", "#foo"]);
  });

  it("tests a webhook that isn't added without storing anything, and refuses one that's taken or isn't a webhook without posting", async () => {
    await addDesignSystem();
    const before = await stored();
    slack.answers.push(answer(200), answer(404));

    expect(await testWebhook(` ${WEBHOOK}-other `)).toEqual({ ok: true });
    expect(await testWebhook(`${WEBHOOK}-other`)).toEqual({ ok: false, urlError: REFUSED });
    expect(await testWebhook(WEBHOOK)).toEqual({ ok: false, urlError: "This webhook is already added as #design-system." });
    expect(await testWebhook("https://hooks.slack.com/workflows/T000/B000/token"))
      .toEqual({ ok: false, urlError: "Enter a URL that starts with https://hooks.slack.com/services/" });
    expect(slack.requests.map(({ path, message }) => [path, message.text])).toEqual([[PATH, TEST_TEXT], ...Array.from({ length: 2 }, () => [`${PATH}-other`, TEST_TEXT])]);
    expect(await stored()).toEqual(before);
    expect(revalidatePath).toHaveBeenCalledOnce();
  });

  it("adds a channel without posting again when its URL's test was just sent, and posts when the URL tested was another", async () => {
    expect(await testWebhook(WEBHOOK)).toEqual({ ok: true });
    expect(await addChannel({ url: `${WEBHOOK}-other`, name: "#foo", testedUrl: WEBHOOK })).toMatchObject({ ok: true });
    expect(await addChannel({ url: ` ${WEBHOOK} `, name: "#design-system", testedUrl: WEBHOOK })).toMatchObject({ ok: true });
    expect(slack.requests.map(({ path }) => path)).toEqual([PATH, `${PATH}-other`]);
    expect((await listSlackChannels()).map(({ name }) => name)).toEqual(["#foo", "#design-system"]);
  });

  it("doesn't add a channel whose name another Admin took while Slack was answering", async () => {
    slack.answers.push(async response => {
      await pool.query("INSERT INTO notification_destinations (id, type, name, url_encrypted) VALUES ('meanwhile', 'slack', '#design-system', 'theirs')");
      answer(200)(response);
    });
    expect(await addChannel({ url: WEBHOOK, name: "#design-system" })).toEqual(errors(null, NAME_TAKEN));
    expect((await listSlackChannels()).map(({ id }) => id)).toEqual(["meanwhile"]);
  });

  it("refuses an Editor all four actions, without posting or changing anything", async () => {
    const id = await addDesignSystem();
    const before = await stored();
    signInAs(await insertPerson(pool, { email: "bo@example.com", role: "editor" }));
    const refused = { ok: false, error: NOTIFICATIONS_REFUSAL };

    expect(await addChannel({ url: WEBHOOK, name: "#web-platform" })).toEqual(refused);
    expect(await testWebhook(`${WEBHOOK}-other`)).toEqual(refused);
    expect(await sendTest(id)).toEqual(refused);
    expect(await removeChannel(id)).toEqual(refused);
    expect(slack.requests).toHaveLength(1);
    expect(await stored()).toEqual(before);
  });
});
