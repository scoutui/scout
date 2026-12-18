import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Pool } from "pg";
import { revalidatePath } from "next/cache";
import { addDestination, editDestination, removeDestination, sendTest, showHistory, testDestination } from "@/app/settings/destination-actions";
import { getPool } from "@/db/client";
import { NOTIFICATIONS_REFUSAL } from "@/lib/access";
import { listDestinations } from "@/lib/notification-destinations";
import type { Delivery } from "@/lib/notification-history";
import { publishScan } from "@/lib/scan-projection";
import { newSigningSecret } from "@/lib/signing-secret";
import { runNotifications } from "@/worker/notifications";
import { artifact, component, packageExport, resolvedAt } from "../../../../packages/web-shared/tests/helpers/builders.js";
import { insertPerson } from "../helpers/people";
import { openReadModelDatabase } from "../helpers/read-model-db";
import { answer, startDiscord, startSlack } from "../helpers/chat-apps";
import { startWebhook } from "../helpers/webhook";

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
const NAME_TAKEN = "This name is taken. Enter a different one.";
const REFUSED = "Slack refused the test message. Create a new webhook and paste its URL.";
const TAKEN = "This webhook is already added as #design-system. Edit that channel instead.";
const BOTH = ["new-deprecated-uses", "finished-migrations"] as const;
/** What the dialog sends with nothing changed: both messages, about every repo. */
const SETTINGS = { messages: [...BOTH], allRepos: true, repoIds: [] };
/** What a Slack channel's dialog sends besides its URL and settings. */
const SLACK = { type: "slack", secret: null } as const;
/** What Settings lists for a channel that has sent nothing yet, besides its id, name and settings. */
const UNSENT = { type: "slack", origin: null, lastSentAt: null, failedAt: null, failureReason: null };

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

describe.skipIf(!RUN_DB)("notification destination actions against PostgreSQL", { timeout: 30_000 }, () => {
  let pool: Pool;
  let database: ReturnType<typeof openReadModelDatabase>;
  let admin: string;
  let slack: Awaited<ReturnType<typeof startSlack>>;
  let lines: string[];

  const signInAs = (userId: string) => {
    session.current = { user: { id: userId } };
  };
  const stored = async (): Promise<string[]> => (await pool.query(`SELECT to_jsonb(destination)::text AS columns FROM notification_destinations AS destination
    UNION ALL SELECT to_jsonb(chosen)::text FROM notification_destination_repos AS chosen ORDER BY columns`)).rows.map(({ columns }) => columns);
  /** The heading of each message Slack got, which tells the examples apart. */
  const headings = () => slack.requests.map(({ message }) => message.blocks[1]?.text?.text);

  /** Adds #design-system as the signed-in person and returns its id. */
  async function addDesignSystem(): Promise<string> {
    const added = await addDestination({ ...SLACK, url: WEBHOOK, name: "#design-system", ...SETTINGS });
    if (!added.ok) throw new Error(`The channel wasn't added: ${JSON.stringify(added)}`);
    return added.id;
  }

  /** A page of the destination's history, read as the signed-in person. */
  async function history(id: string, before: Delivery | null = null) {
    const shown = await showHistory(id, before);
    if (!shown.ok) throw new Error(shown.error);
    return shown;
  }
  /** The result of each test in the destination's history, newest first, with why one failed. */
  const testResults = async (id: string) => (await history(id)).deliveries.map(({ message, repoId, result, reason }) => {
    expect([message, repoId]).toEqual([null, null]);
    return reason ?? result;
  });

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

  it("adds a channel without posting to it, and the worker then posts a scan's new deprecated uses there", async () => {
    const added = await addDestination({ ...SLACK, url: ` ${WEBHOOK} `, name: " #design-system ", ...SETTINGS });
    expect(slack.requests).toEqual([]);
    expect(revalidatePath).toHaveBeenCalledExactlyOnceWith("/settings");
    const listed = await listDestinations();
    expect(listed).toEqual([{ id: expect.any(String), name: "#design-system", ...SETTINGS, ...UNSENT }]);
    expect(added).toEqual({ ok: true, id: listed[0]?.id });

    await publishNewDeprecatedUses();
    await runWorker();
    expect(slack.requests.map(({ path, message }) => [path, message.text])).toEqual([[PATH, "New deprecated uses in acme/web: LegacyButton +2"]]);
    expect(await listDestinations()).toEqual([{ ...listed[0], lastSentAt: expect.any(String) }]);
    expect(JSON.stringify([added, listed, await stored()])).not.toContain("/services/");
  });

  it("sends a test to a channel from its row or Edit and says when Slack doesn't take it, changing only its history", async () => {
    const id = await addDesignSystem();
    const before = await stored();
    slack.answers.push(answer(200), answer(404), answer(500), answer(429), answer(400, {}, "invalid_blocks"), answer(404));

    expect(await sendTest(id)).toEqual({ ok: true });
    expect(await sendTest(id)).toEqual({ ok: false, error: "Slack refused the test message. Edit the channel and replace the webhook." });
    expect(await sendTest(id)).toEqual({ ok: false, error: UNREACHABLE });
    expect(await sendTest(id)).toEqual({ ok: false, error: UNREACHABLE });
    expect(await sendTest(id)).toEqual({ ok: false, error: "Slack couldn't read the test message. The problem is in Scout, not your webhook." });
    expect(await testDestination({ ...SLACK, url: null, messages: [...BOTH], id }))
      .toEqual({ ok: false, urlError: "Slack refused the test message. Replace the webhook with a new one." });
    expect(slack.requests.map(({ path, message }) => [path, message.text])).toEqual(Array.from({ length: 6 }, () => [PATH, TEST_TEXT]));
    expect(await stored()).toEqual(before);
    expect(await testDestination({ ...SLACK, url: `${WEBHOOK}-new`, messages: [...BOTH], id })).toEqual({ ok: true });
    expect(await testResults(id)).toEqual(["HTTP 404", "HTTP 400", "HTTP 429", "HTTP 500", "HTTP 404", "sent"]);
    expect(revalidatePath).toHaveBeenCalledOnce();
  });

  it("can't send to a channel added before AUTH_SECRET changed, and sends again once its webhook is replaced", async () => {
    const id = await addDesignSystem();
    vi.stubEnv("AUTH_SECRET", "another-auth-secret");
    expect(await sendTest(id)).toEqual({ ok: false, error: "Couldn't read the webhook URL. Edit the channel and replace it." });
    expect(await testDestination({ ...SLACK, url: null, messages: [...BOTH], id })).toEqual({ ok: false, urlError: "Couldn't read the saved webhook. Replace it." });
    expect(slack.requests).toEqual([]);
    expect(await editDestination({ ...SLACK, id, url: WEBHOOK, name: "#design-system", ...SETTINGS })).toEqual({ ok: true });
    expect(await sendTest(id)).toEqual({ ok: true });
    expect(slack.requests.map(({ path }) => path)).toEqual([PATH]);
  });

  it("posts nothing and stores nothing without AUTH_SECRET", async () => {
    vi.stubEnv("AUTH_SECRET", undefined);
    await expect(addDestination({ ...SLACK, url: WEBHOOK, name: "#design-system", ...SETTINGS })).rejects.toThrow("AUTH_SECRET is not set");
    expect(slack.requests).toEqual([]);
    expect(await stored()).toEqual([]);
  });

  const errors = (url: string | null, name: string | null, messages: string | null = null, repos: string | null = null) =>
    ({ ok: false, fieldErrors: { url, name, messages, repos } });
  it.each<[string, { url?: string; name?: string; messages?: ("new-deprecated-uses" | "finished-migrations")[]; repoIds?: string[]; result: object }]>([
    ["no URL", { url: " ", result: errors("Enter a webhook URL.", null) }],
    ["an address that isn't a Slack webhook", {
      url: "https://hooks.slack.com/workflows/T000/B000/token", result: errors("Enter a URL that starts with https://hooks.slack.com/services/", null),
    }],
    ["no name", { name: "", result: errors(null, "Enter a name.") }],
    ["a name another channel has", { name: "#taken", result: errors(null, NAME_TAKEN) }],
    ["neither a URL nor a name", { url: "", name: " ", result: errors("Enter a webhook URL.", "Enter a name.") }],
    ["no message", { messages: [], result: errors(null, null, "Tick at least one message.") }],
    ["only selected repos, with none of them", { repoIds: [], result: errors(null, null, null, "Tick at least one repo.") }],
    ["only selected repos that have been deleted", { repoIds: ["acme/deleted"], result: errors(null, null, null, "Tick at least one repo.") }],
  ])("doesn't add a channel given %s", async (_name, { url = WEBHOOK, name = "#design-system", messages = [...BOTH], repoIds, result }) => {
    await pool.query("INSERT INTO notification_destinations (id, type, name, url_encrypted) VALUES ('taken', 'slack', '#taken', 'unreadable')");
    const before = await stored();
    expect(await addDestination({ ...SLACK, url, name, messages, allRepos: repoIds === undefined, repoIds: repoIds ?? [] })).toEqual(result);
    expect(await stored()).toEqual(before);
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("doesn't add a webhook another channel has, and adds a different one", async () => {
    await addDesignSystem();
    const before = await stored();
    expect(await addDestination({ ...SLACK, url: WEBHOOK, name: "#foo", ...SETTINGS })).toEqual(errors(TAKEN, null));
    expect(await stored()).toEqual(before);
    expect(await addDestination({ ...SLACK, url: `${WEBHOOK}-other`, name: "#foo", ...SETTINGS })).toMatchObject({ ok: true });
    expect((await listDestinations()).map(({ name }) => name)).toEqual(["#design-system", "#foo"]);
  });

  it("edits a channel's name, messages and repos, keeps its webhook unless it's replaced, and counts only other channels' names and webhooks as taken", async () => {
    await pool.query("INSERT INTO repos (repo_id) VALUES ('acme/web'), ('acme/api')");
    const id = await addDesignSystem();
    await addDestination({ ...SLACK, url: `${WEBHOOK}-other`, name: "#web-team", ...SETTINGS });
    const edit = (change: Partial<Parameters<typeof editDestination>[0]>) => editDestination({ ...SLACK, id, url: null, name: "#design-system", ...SETTINGS, ...change });
    const before = await stored();

    const refused = [
      await edit({ name: "#web-team" }),
      await edit({ url: `${WEBHOOK}-other` }),
    ];
    expect(refused).toEqual([errors(null, NAME_TAKEN), errors("This webhook is already added as #web-team. Edit that channel instead.", null)]);
    expect(await stored()).toEqual(before);
    const saved = [
      await edit({ url: WEBHOOK }),
      await edit({ url: `${WEBHOOK}-new` }),
      await edit({ name: " #platform ", messages: ["finished-migrations", "finished-migrations"], allRepos: false, repoIds: ["acme/web", "acme/api", "acme/deleted"] }),
    ];
    expect(saved).toEqual([{ ok: true }, { ok: true }, { ok: true }]);
    expect(revalidatePath).toHaveBeenCalledTimes(5);
    const listed = await listDestinations();
    expect(listed[0]).toEqual({ id, name: "#platform", messages: ["finished-migrations"], allRepos: false, repoIds: ["acme/api", "acme/web"], ...UNSENT });
    expect(await sendTest(id)).toEqual({ ok: true });
    expect(slack.requests.map(({ path }) => path)).toEqual([`${PATH}-new`]);

    await pool.query("DELETE FROM repos");
    expect((await listDestinations())[0]).toMatchObject({ allRepos: false, repoIds: [] });
    expect(await removeDestination(id)).toEqual({ ok: true });
    expect(await edit({})).toEqual({ ok: false, error: "This channel has been removed." });
    expect(await testDestination({ ...SLACK, url: null, messages: [...BOTH], id })).toEqual({ ok: false, error: "This channel has been removed." });
    expect(await sendTest(id)).toEqual({ ok: false, error: "This has been removed. Refresh the page." });
    expect(JSON.stringify([refused, saved, listed])).not.toContain("/services/");
  });

  it.each<[string, Partial<Parameters<typeof editDestination>[0]>]>([
    ["stops getting the message", { messages: ["finished-migrations"] }],
    ["stops getting the scan's repo", { allRepos: false, repoIds: ["acme/api"] }],
  ])("sends nothing waiting to be sent to a channel that %s after the scan arrives", async (_name, change) => {
    await pool.query("INSERT INTO repos (repo_id) VALUES ('acme/api')");
    const id = await addDesignSystem();
    await publishNewDeprecatedUses();
    expect(await editDestination({ ...SLACK, id, url: null, name: "#design-system", ...SETTINGS, ...change })).toEqual({ ok: true });
    expect((await pool.query("SELECT message FROM notifications ORDER BY message")).rows).toEqual([{ message: "finished-migrations" }, { message: "new-deprecated-uses" }]);
    await runWorker();
    expect(slack.requests).toEqual([]);
    expect((await pool.query("SELECT 1 FROM notifications")).rows).toEqual([]);
    expect((await listDestinations())[0]?.failedAt).toBeNull();
  });

  it("sends the example of the first message a channel gets: from its row, those it gets, and from the dialog, those ticked", async () => {
    const id = await addDesignSystem();
    await editDestination({ ...SLACK, id, url: null, name: "#design-system", ...SETTINGS, messages: ["finished-migrations"] });

    await sendTest(id);
    await testDestination({ ...SLACK, url: null, messages: [...BOTH], id });
    await testDestination({ ...SLACK, url: null, messages: [], id });
    await testDestination({ ...SLACK, url: `${WEBHOOK}-other`, messages: ["finished-migrations"], id: null });
    const [finished, newUses] = ["*Finished migrations in acme/web*", "*New deprecated uses in acme/web*"];
    expect(headings()).toEqual([finished, newUses, newUses, finished]);
    expect(slack.requests[0]?.message.blocks[2]).toMatchObject({
      type: "table",
      rows: [
        expect.anything(),
        [expect.anything(), { text: "4" }, { text: "Button (@acme/ui)" }],
        [expect.anything(), { text: "1" }, { text: "Retired: Show the text instead" }],
      ],
    });
    expect(JSON.stringify(slack.requests[0]?.message.blocks)).not.toContain("http");
  });

  it("tests a webhook that isn't added without storing anything, says when Slack doesn't take it, and refuses one that's taken or isn't a webhook without posting", async () => {
    await addDesignSystem();
    const before = await stored();
    slack.answers.push(answer(200), answer(404), answer(500), answer(429, { "retry-after": "30" }));

    const test = (url: string) => testDestination({ ...SLACK, url, messages: [...BOTH], id: null });
    expect(await test(` ${WEBHOOK}-other `)).toEqual({ ok: true });
    const example = slack.requests[0]?.message;
    expect(example?.text).toBe(TEST_TEXT);
    expect(example?.blocks.map(({ type }) => type)).toEqual(["context", "section", "table", "container"]);
    expect(example?.blocks[0]?.elements?.[0]?.text).toBe("Test message with example data");
    expect(JSON.stringify(example?.blocks)).not.toContain("http");
    expect(await test(`${WEBHOOK}-other`)).toEqual({ ok: false, urlError: REFUSED });
    expect(await test(`${WEBHOOK}-other`)).toEqual({ ok: false, urlError: UNREACHABLE });
    expect(await test(`${WEBHOOK}-other`)).toEqual({ ok: false, urlError: UNREACHABLE });
    expect(await test(WEBHOOK)).toEqual({ ok: false, urlError: TAKEN });
    expect(await test("https://hooks.slack.com/workflows/T000/B000/token"))
      .toEqual({ ok: false, urlError: "Enter a URL that starts with https://hooks.slack.com/services/" });
    expect(slack.requests.map(({ path, message }) => [path, message.text])).toEqual(Array.from({ length: 4 }, () => [`${PATH}-other`, TEST_TEXT]));
    expect(await stored()).toEqual(before);
    expect(revalidatePath).toHaveBeenCalledOnce();
  });

  it.each<[string, () => Promise<() => Promise<unknown>>]>([
    ["added", async () => () => addDestination({ ...SLACK, url: WEBHOOK, name: "#web-platform", ...SETTINGS })],
    ["renamed", async () => {
      const id = await addDesignSystem();
      return () => editDestination({ ...SLACK, id, url: null, name: "#web-platform", ...SETTINGS });
    }],
  ])("doesn't save a channel whose name another Admin takes while it's being %s", async (_name, prepare) => {
    const save = await prepare();
    const names = (await listDestinations()).map(({ name }) => name);
    const other = await pool.connect();
    try {
      await other.query("BEGIN");
      await other.query("INSERT INTO notification_destinations (id, type, name, url_encrypted) VALUES ('meanwhile', 'slack', '#web-platform', 'theirs')");
      const saving = save();
      await vi.waitFor(async () => {
        const waiting = await pool.query("SELECT 1 FROM pg_stat_activity WHERE datname = current_database() AND wait_event_type = 'Lock'");
        expect(waiting.rowCount).toBe(1);
      }, { timeout: 10_000, interval: 10 });
      await other.query("COMMIT");
      expect(await saving).toEqual(errors(null, NAME_TAKEN));
    } finally {
      other.release(true);
    }
    expect((await listDestinations()).map(({ name }) => name)).toEqual([...names, "#web-platform"]);
  });

  it("shows the last 30 days of a channel's history in pages, keeps it when the repo is deleted, and removes what's older once a message is sent", async () => {
    const id = await addDesignSystem();
    const other = await addDestination({ ...SLACK, url: `${WEBHOOK}-other`, name: "#web-platform", ...SETTINGS });
    if (!other.ok) throw new Error("The other channel wasn't added");
    await sendTest(other.id);
    const older = (days: number, count: number) => pool.query(`INSERT INTO notification_deliveries (id, destination_id, message, repo_id, finished_at, sent, tries)
      SELECT $2 || '-' || n, $1, 'finished-migrations', 'acme/shop', now() - interval '1 day' * $2::int, true, 1 FROM generate_series(1, $3) AS n`, [id, String(days), count]);
    await older(31, 2);
    await older(29, 60);
    await publishNewDeprecatedUses();
    slack.answers.push(answer(500), answer(500));
    await runWorker();
    expect((await history(other.id)).deliveries.map(({ message, result }) => [message, result])).toEqual([["new-deprecated-uses", "trying-again"], [null, "sent"]]);

    const first = await history(id);
    expect(first.deliveries).toHaveLength(50);
    expect(first.more).toBe(true);
    expect(first.deliveries[0]).toEqual({
      id: expect.any(String), at: expect.any(String), message: "new-deprecated-uses", repoId: "acme/web", result: "trying-again", reason: "HTTP 500", tries: 1,
    });
    const second = await history(id, first.deliveries.at(-1));
    expect(second.more).toBe(false);
    const shown = [...first.deliveries, ...second.deliveries];
    expect(new Set(shown.map((delivery) => delivery.id)).size).toBe(61);
    expect(shown.filter(({ repoId }) => repoId === "acme/shop")).toHaveLength(60);

    await pool.query("UPDATE notifications SET available_at = now()");
    await runWorker();
    await pool.query("DELETE FROM scans");
    await pool.query("DELETE FROM repos");
    expect((await history(id)).deliveries[0]).toMatchObject({ repoId: "acme/web", result: "sent", reason: null, tries: 2 });
    expect((await pool.query("SELECT count(*)::int AS count FROM notification_deliveries WHERE destination_id = $1", [id])).rows).toEqual([{ count: 61 }]);
  });

  it("lists the channels whose last message couldn't be sent first", async () => {
    await addDesignSystem();
    const other = await addDestination({ ...SLACK, url: `${WEBHOOK}-other`, name: "#web-platform", ...SETTINGS });
    expect((await listDestinations()).map(({ name }) => name)).toEqual(["#design-system", "#web-platform"]);
    await pool.query("UPDATE notification_destinations SET failed_at = now() WHERE id = $1", [other.ok ? other.id : null]);
    expect((await listDestinations()).map(({ name }) => name)).toEqual(["#web-platform", "#design-system"]);
  });

  it("refuses an Editor all six actions, without posting or changing anything", async () => {
    const id = await addDesignSystem();
    const before = await stored();
    signInAs(await insertPerson(pool, { email: "bo@example.com", role: "editor" }));
    const refused = { ok: false, error: NOTIFICATIONS_REFUSAL };

    expect(await addDestination({ ...SLACK, url: WEBHOOK, name: "#web-platform", ...SETTINGS })).toEqual(refused);
    expect(await editDestination({ ...SLACK, id, url: `${WEBHOOK}-other`, name: "#web-platform", ...SETTINGS })).toEqual(refused);
    expect(await testDestination({ ...SLACK, url: `${WEBHOOK}-other`, messages: [...BOTH], id: null })).toEqual(refused);
    expect(await sendTest(id)).toEqual(refused);
    expect(await removeDestination(id)).toEqual(refused);
    expect(await showHistory(id, null)).toEqual(refused);
    expect(slack.requests).toEqual([]);
    expect(await stored()).toEqual(before);
  });

  describe("a Discord channel", () => {
    const url = "https://discord.com/api/webhooks/123/discord-token";
    const connection = { type: "discord", secret: null } as const;
    const refused = "Discord refused the test message.";
    let discord: Awaited<ReturnType<typeof startDiscord>>;
    beforeEach(async () => { discord = await startDiscord(); });
    afterEach(() => {
      discord.close();
      expect(lines.join("\n")).not.toContain("discord-token");
    });

    it("is added without posting to it, then gets the example message marked as a test", async () => {
      const added = await addDestination({ ...connection, url: ` ${url} `, name: "#web-platform", ...SETTINGS });
      if (!added.ok) expect.unreachable(`The channel wasn't added: ${JSON.stringify(added)}`);
      expect(await listDestinations()).toEqual([{ id: added.id, name: "#web-platform", ...SETTINGS, ...UNSENT, type: "discord" }]);
      expect((await stored()).join()).not.toContain("discord-token");
      expect(discord.requests).toEqual([]);

      expect(await sendTest(added.id)).toEqual({ ok: true });
      expect(discord.requests).toEqual([{
        path: "/api/webhooks/123/discord-token?wait=true",
        message: {
          content: "Test message with example data",
          embeds: [{
            title: "New deprecated uses in acme/web", color: 0xfc993b,
            description: "**LegacyButton** → Button (\\@acme/ui)\n18 uses (+2)\nPay.tsx, Edit.tsx\n\n"
              + "**LegacyTooltip**: Retired\\: Show the text instead\n1 use (+1)\nRow.tsx",
          }],
          allowed_mentions: { parse: [] },
        },
      }]);
    });

    it.each([
      ["the webhook has gone", 404, 10015, `${refused} Create a new webhook and paste its URL.`],
      ["Discord can't read the message", 400, 50035, "Discord couldn't read the test message. The problem is in Scout, not your webhook."],
      ["the webhook is for a forum channel", 400, 220001, "This webhook posts to a forum channel. Use one from a text channel."],
      ["the URL's thread has gone", 400, 10003, "Discord couldn't find the thread. Check the thread_id in the URL."],
      ["Discord asks to slow down", 429, 0, "Couldn't reach Discord. Try again."],
    ])("shows why a test failed when %s", async (_name, status, code, error) => {
      discord.answers.push(answer(status, {}, JSON.stringify({ message: "No", code })));
      expect(await testDestination({ ...connection, url, messages: [...BOTH], id: null })).toEqual({ ok: false, urlError: error });
    });

    it("can't have another app's webhook", async () => {
      expect(await testDestination({ ...connection, url: WEBHOOK, messages: [...BOTH], id: null }))
        .toEqual({ ok: false, urlError: "Enter a URL that starts with https://discord.com/api/webhooks/" });
      expect(slack.requests).toEqual([]);
    });
  });

  describe("a webhook", () => {
    const secret = newSigningSecret();
    let webhook: Awaited<ReturnType<typeof startWebhook>>;
    let url: string;
    beforeEach(async () => {
      webhook = await startWebhook();
      url = `${webhook.origin}/hooks/scout?token=hidden`;
    });
    afterEach(() => {
      webhook.close();
      expect(lines.join("\n")).not.toMatch(/whsec_|token=/);
    });

    async function addTracker(): Promise<string> {
      const added = await addDestination({ type: "webhook", url: ` ${url} `, secret, name: "Release tracker", ...SETTINGS });
      if (!added.ok) throw new Error(`The webhook wasn't added: ${JSON.stringify(added)}`);
      return added.id;
    }

    it("is listed with only the start of its URL, and keeps its URL and secret encrypted", async () => {
      const id = await addTracker();
      const listed = await listDestinations();
      expect(listed).toEqual([{ id, name: "Release tracker", ...SETTINGS, ...UNSENT, type: "webhook", origin: webhook.origin }]);
      expect(webhook.requests).toEqual([]);
      expect(JSON.stringify([listed, await stored()])).not.toMatch(/whsec_|token=/);

      vi.stubEnv("AUTH_SECRET", "another-auth-secret");
      expect(await listDestinations()).toEqual([{ ...listed[0], origin: null }]);
      expect(await sendTest(id)).toEqual({ ok: false, error: "Couldn't read the URL and signing secret. Edit the webhook and replace both." });
      const test = (change: object) => testDestination({ type: "webhook", url: null, secret: null, messages: [...BOTH], id, ...change });
      expect(await test({ url })).toEqual({ ok: false, urlError: "Couldn't read the saved URL and signing secret. Replace both." });
      expect(await test({ url, secret })).toEqual({ ok: true });
      expect(await test({ ...SLACK, url: WEBHOOK })).toEqual({ ok: false, error: "This channel has been removed." });
      expect(await editDestination({ ...SLACK, id, url: WEBHOOK, name: "Release tracker", ...SETTINGS })).toEqual({ ok: false, error: "This channel has been removed." });
    });

    it("gets a test signed with the new secret before it's saved, and signs everything else with the saved one until then", async () => {
      const next = newSigningSecret();
      const test = { type: "webhook" as const, messages: [...BOTH] };
      expect(await testDestination({ ...test, url, secret, id: null })).toEqual({ ok: true });
      const id = await addTracker();
      expect(await sendTest(id)).toEqual({ ok: true });
      expect(webhook.verified(secret)).toEqual(Array.from({ length: 2 }, () => expect.objectContaining({ type: "deprecated_uses.increased", test: true })));

      webhook.requests.length = 0;
      expect(await testDestination({ ...test, url: null, secret: next, id })).toEqual({ ok: true });
      expect(webhook.verified(next)).toHaveLength(1);

      webhook.requests.length = 0;
      const edit = { type: "webhook" as const, id, url: null, name: "Release tracker", ...SETTINGS };
      expect(await editDestination({ ...edit, secret: null })).toEqual({ ok: true });
      await sendTest(id);
      expect(webhook.verified(secret)).toHaveLength(1);

      webhook.requests.length = 0;
      expect(await editDestination({ ...edit, secret: next })).toEqual({ ok: true });
      await sendTest(id);
      expect(webhook.verified(next)).toHaveLength(1);
      expect(await testResults(id)).toEqual(["sent", "sent", "sent"]);
    });

    it.each<[string, (origin: string) => { url: string; status?: number; error: string }]>([
      ["it answers with an error", (origin) => ({ url: `${origin}/hooks`, status: 500, error: "The webhook answered HTTP 500 instead of 2xx." })],
      ["nothing answers", () => ({ url: "http://127.0.0.1:1/hooks", error: "Couldn't reach the webhook. Check the URL and try again." })],
      ["its address isn't allowed", () => ({ url: "http://169.254.169.254/", error: "Scout can't send to this address. Use a different URL." })],
      ["its URL is missing", () => ({ url: " ", error: "Enter a URL." })],
      ["its URL isn't a web address", () => ({ url: "ftp://tracker.acme.example/hooks", error: "Enter a URL that starts with https:// or http://" })],
      ["another webhook has its URL", (origin) => ({ url: `${origin}/hooks/scout?token=hidden`, error: "This URL is already added as Release tracker. Edit that webhook instead." })],
    ])("shows why a test failed when %s", async (_name, given) => {
      await addTracker();
      const { url: tested, status, error } = given(webhook.origin);
      if (status) webhook.answers.push(answer(status));
      expect(await testDestination({ type: "webhook", url: tested, secret, messages: [...BOTH], id: null })).toEqual({ ok: false, urlError: error });
    });
  });
});
