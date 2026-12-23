import type { Pool } from "pg";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ScanArtifact } from "@scoutui/scan-format";
import { decodedScanGate } from "@/lib/decoded-scan-gate";
import { readHistory } from "@/lib/notification-history";
import type { NotificationMessage } from "@/lib/notification-kinds";
import { claimScanJob, getUploadStatus } from "@/lib/scan-jobs";
import { publishScan, republishScan } from "@/lib/scan-projection";
import { encryptSecret } from "@/lib/secret-encryption";
import { newSigningSecret } from "@/lib/signing-secret";
import { readWorkerConfig, startWorker } from "@/worker/entry";
import { runNotifications, type NotificationConfig } from "@/worker/notifications";
import { processScanJob } from "@/worker/runner";
import { artifact, component, packageExport, resolvedAt } from "../../../../packages/web-shared/tests/helpers/builders.js";
import { withReadModelDatabase } from "../helpers/read-model-db";
import { receiveArtifact } from "../helpers/scan-artifact";
import { answer, neverAnswer, startDiscord, startSlack } from "../helpers/chat-apps";
import { startWebhook } from "../helpers/webhook";

const { DATABASE_URL: databaseUrl } = process.env;
const config = { authSecret: "test-auth-secret", dashboardUrl: "https://scout.acme.example/" };
const DESIGN_SYSTEM = "/services/T000/B000/design-system-token";
const WEB_PLATFORM = "/services/T000/B001/web-platform-token";
const SHOP = "/services/T000/B002/shop-token";
const NOWHERE = "/services/T000/B003/nowhere-token";

/**
 * A scan of acme/web whose `uses` gives each component of @acme/ui its number of uses, in a file named after it or in
 * each file given. A component is at the package's main entry point unless `publicEntries` gives another.
 */
function scan(
  scanId: string, day: number, uses: Record<string, number | Record<string, number>>,
  {
    repoId = "acme/web", commit = `commit-${scanId}`, scannerName = "@scoutui/cli", scannerVersion = "1.0.0", gitRemote = null as string | null,
    publicEntries = {} as Record<string, string>,
  } = {},
): ScanArtifact {
  const used = Object.entries(uses).map(([name, count]) => ({
    item: component(packageExport("@acme/ui", name, publicEntries[name])), files: typeof count === "number" ? { [`src/${name}.tsx`]: count } : count,
  }));
  const built = artifact({
    scanId, repoId, scannedAt: `2026-09-${String(day).padStart(2, "0")}T00:00:00Z`,
    components: used.map(({ item }) => item),
    occurrences: used.flatMap(({ item, files }) => Object.entries(files).flatMap(([path, count]) =>
      Array.from({ length: count }, (_, index) => resolvedAt(item, path, index + 1)))),
  });
  built.meta.repo.commit = commit;
  built.meta.repo.gitRemote = gitRemote;
  return { ...built, meta: { ...built.meta, scannerName, scannerVersion } };
}

const publish = (pool: Pool, value: ScanArtifact, rescan = false) => publishScan(pool, value, { uploadedByUserId: null, rescan });

/** Adds a channel that gets `messages`, or the default ones, about `repos`, or about every repo. */
async function addChannel(
  pool: Pool, name = "#design-system", path = DESIGN_SYSTEM, { messages, repos }: { messages?: NotificationMessage[]; repos?: string[] } = {},
): Promise<void> {
  await pool.query("INSERT INTO notification_destinations (id, type, name, url_encrypted, all_repos) VALUES ($1, 'slack', $1, $2, $3)",
    [name, encryptSecret(`https://hooks.slack.com${path}`, config.authSecret), repos === undefined]);
  if (messages) await pool.query("UPDATE notification_destinations SET messages = $2 WHERE id = $1", [name, messages]);
  for (const repoId of repos ?? []) {
    await pool.query("INSERT INTO repos (repo_id) VALUES ($1) ON CONFLICT DO NOTHING", [repoId]);
    await pool.query("INSERT INTO notification_destination_repos (destination_id, repo_id) VALUES ($1, $2)", [name, repoId]);
  }
}

/** Deprecates the component `name` of @acme/ui, or with grain `package`, the whole package under the record id `name`. */
async function deprecate(pool: Pool, name: string, disposition: object, grain: "component" | "package" = "component"): Promise<void> {
  await pool.query("INSERT INTO governance (id, grain, target_package, target_export, disposition) VALUES ($1, $3, '@acme/ui', $4, $2)",
    [name, disposition, grain, grain === "component" ? name : null]);
}

async function channels(pool: Pool) {
  return (await pool.query(`SELECT name, last_sent_at IS NOT NULL AS sent, failed_at IS NOT NULL AS failed
    FROM notification_destinations ORDER BY name`)).rows;
}

async function failureReasons(pool: Pool) {
  return (await pool.query("SELECT failure_reason AS reason FROM notification_destinations ORDER BY name")).rows.map(({ reason }) => reason);
}

/** What Settings lists in the channel's history, newest first, as its message, repo, result, reason and tries. */
async function history(pool: Pool, destinationId = "#design-system") {
  const { deliveries } = await readHistory(pool, destinationId, null);
  return deliveries.map(({ message, repoId, result, reason, tries }) => [message, repoId, result, reason, tries]);
}

async function queued(pool: Pool) {
  return (await pool.query("SELECT destination_id AS channel, scan_id AS scan, attempts FROM notifications ORDER BY 1, 2")).rows;
}

const makeDue = (pool: Pool) => pool.query("UPDATE notifications SET available_at = now()");

const cell = (text: string) => ({ type: "raw_text", text });
const richText = (elements: object[]) => ({ type: "rich_text", elements: [{ type: "rich_text_section", elements }] });
const name = (text: string) => richText([{ type: "text", text, style: { bold: true } }]);

/** Runs the loop until every due notification has been claimed, then stops it. */
async function runUntilIdle(pool: Pool, settings: NotificationConfig = config): Promise<void> {
  const stop = new AbortController();
  const loop = runNotifications(pool, { ...settings, signal: stop.signal, idleMs: 5 });
  await vi.waitFor(async () => {
    expect((await pool.query("SELECT 1 FROM notifications WHERE available_at <= now()")).rowCount).toBe(0);
  }, { timeout: 10_000, interval: 10 });
  stop.abort();
  await loop;
}

describe.skipIf(!databaseUrl)("notifications", { timeout: 30_000 }, () => {
  let slack: Awaited<ReturnType<typeof startSlack>>;
  let lines: string[];

  beforeEach(async () => {
    slack = await startSlack();
    lines = [];
    for (const method of ["log", "error"] as const) {
      vi.spyOn(console, method).mockImplementation((...args) => { lines.push(args.join(" ")); });
    }
  });
  afterEach(() => {
    slack.close();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    expect(lines.join("\n")).not.toContain("/services/");
  });

  const messageLines = () => lines.filter(line => /^\[worker\] .+ message to /.test(line));
  /** The scans the messages Slack got link to, in order. */
  const sentScans = () => slack.requests.map(({ message }) => /[?&]scan=([^&]+)/.exec(message.blocks.at(-1)?.elements?.[0]?.text ?? "")?.[1]);

  /** One channel and a repo whose second scan, `after`, adds two uses of a deprecated component. */
  async function withQueuedMessage(run: (pool: Pool) => Promise<void>): Promise<void> {
    await withReadModelDatabase(async pool => {
      await addChannel(pool);
      await deprecate(pool, "LegacyButton", { kind: "retired", reason: "Unused" });
      await publish(pool, scan("before", 1, { LegacyButton: 1 }));
      await publish(pool, scan("after", 2, { LegacyButton: 3 }));
      await run(pool);
    });
  }

  it("sends one message listing the migrations whose components a scan uses more than the scan before", async () => {
    await withReadModelDatabase(async pool => {
      await addChannel(pool);
      const toButton = { kind: "superseded", by: { packageName: "@acme/next", exportName: "Button" } };
      for (const name of ["LegacyButton", "LegacyMenu", "LegacyCard"]) await deprecate(pool, name, toButton);
      for (const name of ["LegacyTooltip", "LegacyModal"]) await deprecate(pool, name, { kind: "retired", reason: "Use the title attribute" });
      const gitRemote = "git@github.com:acme/web.git";
      await publish(pool, scan("before", 1, {
        Button: 1, LegacyMenu: 3, LegacyButton: { "src/pages/Home.tsx": 1, "src/Header.tsx": 2, "src/Footer.tsx": 1 }, LegacyCard: 2,
      }, { gitRemote }));
      await publish(pool, scan("after", 2, {
        Button: 4, LegacyTooltip: 1, LegacyModal: 1, LegacyMenu: 4,
        LegacyButton: { "src/pages/Home.tsx": 3, "src/Header.tsx": 1, "src/Footer.tsx": 1, "src/checkout/Pay.tsx": 2 }, LegacyCard: 1,
      }, { gitRemote }));

      const worker = await startWorker({
        ...readWorkerConfig({ DATABASE_URL: pool.options.connectionString, MIGRATE_ON_START: "false", AUTH_SECRET: config.authSecret, AUTH_URL: config.dashboardUrl }),
        healthPort: 0,
      });
      try {
        await vi.waitFor(async () => {
          expect(await channels(pool)).toEqual([{ name: "#design-system", sent: true, failed: false }]);
        }, { timeout: 10_000, interval: 50 });
      } finally {
        await worker.close();
      }

      const file = (path: string) => ({ type: "link", url: `https://github.com/acme/web/blob/commit-after/${path}`, text: path.split("/").at(-1) });
      expect(slack.requests).toEqual([{
        path: DESIGN_SYSTEM,
        message: {
          text: "New deprecated uses in acme/web: LegacyButton +3, LegacyMenu +1, LegacyModal +1 and 1 more",
          blocks: [
            { type: "section", text: { type: "mrkdwn", text: "*New deprecated uses in acme/web*", verbatim: true } },
            {
              type: "table",
              column_settings: [{ align: "left" }, { align: "right" }, { align: "left", is_wrapped: true }],
              rows: [
                [cell("Name"), cell("Uses"), cell("Use instead")],
                [name("LegacyButton"), cell("7 (+3)"), cell("Button (@acme/next)")],
                [name("LegacyMenu"), cell("4 (+1)"), cell("Button (@acme/next)")],
                [name("LegacyModal"), cell("1 (+1)"), cell("Retired: Use the title attribute")],
                [name("LegacyTooltip"), cell("1 (+1)"), cell("Retired: Use the title attribute")],
              ],
            },
            {
              type: "container",
              title: { type: "plain_text", text: "5 files with new uses" },
              is_collapsible: true,
              default_collapsed: true,
              width: "standard",
              child_blocks: [{
                type: "table",
                column_settings: [{ align: "left" }, { align: "left", is_wrapped: true }],
                rows: [
                  [cell("Name"), cell("Files")],
                  [name("LegacyButton"), richText([file("src/checkout/Pay.tsx"), { type: "text", text: "\n" }, file("src/pages/Home.tsx")])],
                  [name("LegacyMenu"), richText([file("src/LegacyMenu.tsx")])],
                  [name("LegacyModal"), richText([file("src/LegacyModal.tsx")])],
                  [name("LegacyTooltip"), richText([file("src/LegacyTooltip.tsx")])],
                ],
              }],
            },
            {
              type: "context",
              elements: [{
                type: "mrkdwn",
                text: "<https://scout.acme.example/repos/acme%2Fweb?scan=after&amp;changed=true&amp;deprecated=true|View changes> · <https://github.com/acme/web/compare/commit-before...commit-after|View commits>",
              }],
            },
          ],
          unfurl_links: false,
          unfurl_media: false,
        },
      }]);
      expect(await queued(pool)).toEqual([]);
      expect(messageLines()).toEqual(["[worker] New deprecated uses message to #design-system about scan after sent"]);
      const { rows: [stored] } = await pool.query("SELECT to_jsonb(destination)::text AS columns FROM notification_destinations AS destination");
      expect(stored.columns).toContain("#design-system");
      expect(stored.columns).not.toContain("/services/");
    });
  });

  it("posts the migrations a scan finished and its new deprecated uses to each channel that gets them about the repo", async () => {
    await withReadModelDatabase(async pool => {
      const both: NotificationMessage[] = ["new-deprecated-uses", "finished-migrations"];
      await addChannel(pool, "#design-system", DESIGN_SYSTEM, { messages: both });
      await addChannel(pool, "#web-platform", WEB_PLATFORM, { repos: ["acme/web"] });
      await addChannel(pool, "#shop", SHOP, { messages: both, repos: ["acme/shop"] });
      await addChannel(pool, "#nowhere", NOWHERE, { messages: both, repos: [] });
      await deprecate(pool, "LegacyButton", { kind: "superseded", by: { packageName: "@acme/next", exportName: "Button" } });
      await deprecate(pool, "LegacyTooltip", { kind: "retired", reason: "Use the title attribute" });
      await deprecate(pool, "LegacyMenu", { kind: "superseded", by: { packageName: "@acme/ui", exportName: "Menu" } });
      const gitRemote = "git@github.com:acme/web.git";
      await publish(pool, scan("before", 1, { LegacyButton: 3, LegacyTooltip: 1, LegacyMenu: 1, Menu: 1 }, { gitRemote }));
      await publish(pool, scan("after", 2, { LegacyMenu: 2, Menu: 4 }, { gitRemote }));
      await runUntilIdle(pool);

      expect(slack.requests.map(({ path, message }) => [path, message.text]).sort()).toEqual([
        [DESIGN_SYSTEM, "Finished migrations in acme/web: LegacyButton and LegacyTooltip"],
        [DESIGN_SYSTEM, "New deprecated uses in acme/web: LegacyMenu +1"],
        [WEB_PLATFORM, "New deprecated uses in acme/web: LegacyMenu +1"],
      ]);
      expect(slack.requests.find(({ message }) => message.text.startsWith("Finished"))?.message).toEqual({
        text: "Finished migrations in acme/web: LegacyButton and LegacyTooltip",
        blocks: [
          { type: "section", text: { type: "mrkdwn", text: "*Finished migrations in acme/web*", verbatim: true } },
          {
            type: "table",
            column_settings: [{ align: "left" }, { align: "right" }, { align: "left", is_wrapped: true }],
            rows: [
              [cell("Name"), cell("Uses before"), cell("Use instead")],
              [name("LegacyButton"), cell("3"), cell("Button (@acme/next)")],
              [name("LegacyTooltip"), cell("1"), cell("Retired: Use the title attribute")],
            ],
          },
          {
            type: "context",
            elements: [{
              type: "mrkdwn",
              text: "<https://scout.acme.example/repos/acme%2Fweb?scan=after&amp;changed=true&amp;deprecated=true|View changes> · <https://github.com/acme/web/compare/commit-before...commit-after|View commits>",
            }],
          },
        ],
        unfurl_links: false,
        unfurl_media: false,
      });
      expect(messageLines().sort()).toEqual([
        "[worker] Finished migrations message to #design-system about scan after sent",
        "[worker] New deprecated uses message to #design-system about scan after sent",
        "[worker] New deprecated uses message to #web-platform about scan after sent",
      ]);
      expect(await channels(pool)).toEqual([
        { name: "#design-system", sent: true, failed: false },
        { name: "#nowhere", sent: false, failed: false },
        { name: "#shop", sent: false, failed: false },
        { name: "#web-platform", sent: true, failed: false },
      ]);
    });
  });

  it("counts a migration's uses at every entry point, so moving a component to another one neither finishes it nor adds uses", async () => {
    await withReadModelDatabase(async pool => {
      await addChannel(pool, "#design-system", DESIGN_SYSTEM, { messages: ["finished-migrations"] });
      await addChannel(pool, "#web-platform", WEB_PLATFORM, { messages: ["new-deprecated-uses"] });
      for (const record of ["LegacyButton", "LegacyTooltip", "LegacyMenu"]) await deprecate(pool, record, { kind: "retired", reason: "Unused" });
      await publish(pool, scan("before", 1, { LegacyButton: 2, LegacyTooltip: 1, LegacyMenu: 1 }));
      await publish(pool, scan("after", 2, { LegacyButton: 2, LegacyMenu: { "src/LegacyMenu.tsx": 1, "src/pages/Home.tsx": 1 } }, {
        publicEntries: { LegacyButton: "legacy", LegacyMenu: "legacy" },
      }));
      await runUntilIdle(pool);
      expect(slack.requests.map(({ path, message }) => [path, message.text]).sort()).toEqual([
        [DESIGN_SYSTEM, "Finished migrations in acme/web: LegacyTooltip"],
        [WEB_PLATFORM, "New deprecated uses in acme/web: LegacyMenu +1"],
      ]);
      expect(slack.requests.find(({ path }) => path === WEB_PLATFORM)?.message.blocks).toMatchObject([
        {},
        { rows: [expect.anything(), [name("LegacyMenu"), cell("2 (+1)"), cell("Retired: Unused")]] },
        { child_blocks: [{ rows: [expect.anything(), [name("LegacyMenu"), richText([{ type: "text", text: "Home.tsx" }])]] }] },
        {},
      ]);
    });
  });

  it("counts a component that its own record and its package's record both deprecate under each of them", async () => {
    await withReadModelDatabase(async pool => {
      await addChannel(pool, "#design-system", DESIGN_SYSTEM, { messages: ["new-deprecated-uses", "finished-migrations"] });
      await deprecate(pool, "acme-ui", { kind: "retired", reason: "Use @acme/next" }, "package");
      await deprecate(pool, "LegacyButton", { kind: "superseded", by: { packageName: "@acme/next", exportName: "Button" } });
      await deprecate(pool, "LegacyTooltip", { kind: "retired", reason: "Use the title attribute" });
      await publish(pool, scan("before", 1, { LegacyButton: 3, LegacyCard: 1, LegacyTooltip: 1 }));
      await publish(pool, scan("after", 2, { LegacyButton: 3 }));
      await runUntilIdle(pool);
      expect(slack.requests.map(({ message }) => message.blocks[1])).toEqual([expect.objectContaining({
        rows: [expect.anything(), [name("LegacyTooltip"), cell("1"), cell("Retired: Use the title attribute")]],
      })]);

      slack.requests.length = 0;
      await publish(pool, scan("latest", 3, { LegacyButton: 5 }));
      await runUntilIdle(pool);
      const files = richText([{ type: "text", text: "LegacyButton.tsx" }]);
      expect(slack.requests.map(({ message }) => message.blocks)).toEqual([[
        expect.anything(),
        expect.objectContaining({
          rows: [
            expect.anything(),
            [name("@acme/ui"), cell("5 (+2)"), cell("Retired: Use @acme/next")],
            [name("LegacyButton"), cell("5 (+2)"), cell("Button (@acme/next)")],
          ],
        }),
        expect.objectContaining({ child_blocks: [expect.objectContaining({ rows: [expect.anything(), [name("@acme/ui"), files], [name("LegacyButton"), files]] })] }),
        expect.anything(),
      ]]);
    });
  });

  it("sends the message without its files when the scan before's stored file can't be read", async () => {
    await withQueuedMessage(async pool => {
      await pool.query(`UPDATE scans SET artifact = '{"meta":{}}' WHERE scan_id = 'before'`);
      await runUntilIdle(pool);
      expect(slack.requests.map(({ message }) => message.blocks.map(({ type }) => type))).toEqual([["section", "table", "context"]]);
    });
  });

  const one = { LegacyButton: 1 };
  const three = { LegacyButton: 3 };
  const nine = { LegacyButton: 9 };
  it.each<[string, { history: ScanArtifact[]; upload: (pool: Pool) => Promise<unknown>; isQueued: boolean; next?: ScanArtifact }]>([
    ["a repo's first scan", {
      history: [], upload: pool => publish(pool, scan("first", 2, three)), isQueued: false,
    }],
    ["a rescan of the same commit", {
      history: [scan("before", 1, one), scan("stored", 2, one, { commit: "same" })],
      upload: pool => publish(pool, scan("rescan", 2, three, { commit: "same" }), true), isQueued: false,
    }],
    ["a rebuild of a stored scan", {
      history: [scan("before", 1, one), scan("after", 2, three)],
      upload: pool => republishScan(pool, "after", { force: true }), isQueued: false,
    }],
    ["a commit older than the latest scan's", {
      history: [scan("before", 1, one), scan("latest", 5, three)], upload: pool => publish(pool, scan("older", 3, nine)), isQueued: false,
    }],
    ["the first scan from a new scanner version", {
      history: [scan("before", 1, one)], upload: pool => publish(pool, scan("upgraded", 2, three, { scannerVersion: "1.1.0" })), isQueued: true,
      next: scan("next", 9, nine, { scannerVersion: "1.1.0" }),
    }],
    ["the first scan from another scanner", {
      history: [scan("before", 1, one)], upload: pool => publish(pool, scan("switched", 2, three, { scannerName: "@acme/scanner" })), isQueued: true,
      next: scan("next", 9, nine, { scannerName: "@acme/scanner" }),
    }],
    ["a scan whose only new uses are of a component that isn't deprecated", {
      history: [scan("before", 1, { LegacyButton: 3, Button: 1 })], upload: pool => publish(pool, scan("after", 2, { LegacyButton: 3, Button: 4 })), isQueued: true,
    }],
  ])("sends nothing for %s, then sends the next scan's new uses", async (_name, { history, upload, isQueued, next = scan("next", 9, nine) }) => {
    await withReadModelDatabase(async pool => {
      await addChannel(pool);
      await deprecate(pool, "LegacyButton", { kind: "retired", reason: "Unused" });
      for (const value of history) await publish(pool, value);
      await runUntilIdle(pool);
      slack.requests.length = 0;

      await upload(pool);
      expect(await queued(pool)).toHaveLength(isQueued ? 1 : 0);
      await runUntilIdle(pool);
      expect(await queued(pool)).toEqual([]);

      await publish(pool, next);
      await runUntilIdle(pool);
      expect(sentScans()).toEqual(["next"]);
      expect(await channels(pool)).toEqual([{ name: "#design-system", sent: true, failed: false }]);
    });
  });

  it("publishes a scan while a channel is being removed, and queues it for the others", async () => {
    await withQueuedMessage(async pool => {
      await addChannel(pool, "#web-platform", WEB_PLATFORM);
      const removal = await pool.connect();
      try {
        await removal.query("BEGIN");
        await removal.query("DELETE FROM notification_destinations WHERE name = '#design-system'");
        const publishing = publish(pool, scan("latest", 3, nine));
        await vi.waitFor(async () => {
          expect((await pool.query("SELECT 1 FROM pg_stat_activity WHERE datname = current_database() AND wait_event_type = 'Lock'")).rowCount).toBe(1);
        }, { timeout: 10_000 });
        await removal.query("COMMIT");
        expect(await publishing).toMatchObject({ status: "inserted" });
      } finally {
        removal.release();
      }
      expect(await queued(pool)).toEqual([{ channel: "#web-platform", scan: "latest", attempts: 0 }]);
    });
  });

  it("waits for the scan before to be rebuilt, rather than comparing with an older one or marking the channel failing", async () => {
    await withReadModelDatabase(async pool => {
      await addChannel(pool);
      await deprecate(pool, "LegacyButton", { kind: "retired", reason: "Unused" });
      for (const [scanId, day, uses] of [["oldest", 1, 1], ["before", 2, 5], ["after", 3, 6]] as const) {
        await publish(pool, scan(scanId, day, { LegacyButton: uses }));
      }
      await pool.query("DELETE FROM notifications WHERE scan_id <> 'after'");
      await pool.query("UPDATE scan_read_models SET format_version = 0 WHERE scan_id = 'before'");
      await runUntilIdle(pool);
      expect(slack.requests).toEqual([]);
      expect(await queued(pool)).toEqual([{ channel: "#design-system", scan: "after", attempts: 1 }]);

      await republishScan(pool, "before", {});
      await makeDue(pool);
      await runUntilIdle(pool);
      expect(slack.requests.map(({ message }) => message.text)).toEqual(["New deprecated uses in acme/web: LegacyButton +1"]);

      await publish(pool, scan("latest", 4, nine));
      await pool.query("UPDATE scan_read_models SET format_version = 0 WHERE scan_id = 'after'");
      await pool.query("UPDATE notifications SET attempts = 4");
      await runUntilIdle(pool);
      expect(slack.requests).toHaveLength(1);
      expect(await queued(pool)).toEqual([]);
      expect(await channels(pool)).toEqual([{ name: "#design-system", sent: true, failed: false }]);
    });
  });

  it("tries again after a server error and sends the message once Slack accepts it", async () => {
    await withQueuedMessage(async pool => {
      slack.answers.push(answer(500));
      await runUntilIdle(pool);
      expect(await queued(pool)).toEqual([{ channel: "#design-system", scan: "after", attempts: 1 }]);
      expect(await channels(pool)).toEqual([{ name: "#design-system", sent: false, failed: false }]);
      expect(await history(pool)).toEqual([["new-deprecated-uses", "acme/web", "trying-again", "HTTP 500", 1]]);

      await makeDue(pool);
      await runUntilIdle(pool);
      expect(sentScans()).toEqual(["after", "after"]);
      expect(await history(pool)).toEqual([["new-deprecated-uses", "acme/web", "sent", null, 2]]);
      expect(await queued(pool)).toEqual([]);
      expect(await channels(pool)).toEqual([{ name: "#design-system", sent: true, failed: false }]);
      expect(messageLines()).toEqual([
        "[worker] New deprecated uses message to #design-system about scan after not sent (HTTP 500); trying again in 1 minute",
        "[worker] New deprecated uses message to #design-system about scan after sent",
      ]);
    });
  });

  it("gives up after five tries, each waiting twice as long as the last", async () => {
    await withQueuedMessage(async pool => {
      slack.answers.push(...Array.from({ length: 5 }, () => answer(503)));
      for (let tries = 0; tries < 5; tries++) {
        await makeDue(pool);
        await runUntilIdle(pool);
      }
      expect(messageLines().map(line => line.split("; ")[1])).toEqual([
        "trying again in 1 minute", "trying again in 2 minutes", "trying again in 4 minutes", "trying again in 8 minutes", "giving up after 5 tries",
      ]);
      expect(await queued(pool)).toEqual([]);
      expect(await channels(pool)).toEqual([{ name: "#design-system", sent: false, failed: true }]);
      expect(await failureReasons(pool)).toEqual(["HTTP 503"]);
      expect(await history(pool)).toEqual([["new-deprecated-uses", "acme/web", "failed", "HTTP 503", 5]]);
    });
  });

  it("holds back every message to a rate-limited channel for as long as Slack asks, and only that channel's", async () => {
    await withReadModelDatabase(async pool => {
      await addChannel(pool);
      await addChannel(pool, "#web-platform", WEB_PLATFORM);
      await deprecate(pool, "LegacyButton", { kind: "retired", reason: "Unused" });
      for (const repoId of ["acme/web", "acme/shop"]) {
        await publish(pool, scan(`${repoId}-before`, 1, one, { repoId }));
        await publish(pool, scan(`${repoId}-after`, 2, three, { repoId }));
      }
      slack.answers.push(answer(429, { "retry-after": "600" }));
      await runUntilIdle(pool);
      const paths = slack.requests.map(({ path }) => path);
      expect(paths).toHaveLength(3);
      expect(paths.filter(path => path === paths[0])).toHaveLength(1);
      const limited = paths[0] === DESIGN_SYSTEM ? "#design-system" : "#web-platform";
      expect((await queued(pool)).map(({ channel, attempts }) => [channel, attempts]).sort()).toEqual([[limited, 0], [limited, 1]]);
      const { rows: [wait] } = await pool.query("SELECT EXTRACT(EPOCH FROM min(available_at) - now())::int AS seconds FROM notifications");
      expect(wait.seconds).toBeGreaterThan(580);
      expect(messageLines()[0]).toMatch(/ not sent \(HTTP 429\); trying again in 10 minutes$/);
    });
  });

  it.each([
    ["HTTP 404", "HTTP 404", answer(404)],
    ["HTTP 302", "HTTP 302", answer(302, { location: "/elsewhere" })],
    ["HTTP 400", "HTTP 400, invalid_blocks", answer(400, {}, "invalid_blocks")],
    ["HTTP 403", "HTTP 403", answer(403, {}, "Blocked by proxy.acme.example")],
  ])("marks a channel failing with %s without trying again, until a later message is sent", async (reason, logged, refusal) => {
    await withQueuedMessage(async pool => {
      slack.answers.push(refusal);
      await runUntilIdle(pool);
      expect(slack.requests.map(({ path }) => path)).toEqual([DESIGN_SYSTEM]);
      expect(await queued(pool)).toEqual([]);
      expect(await channels(pool)).toEqual([{ name: "#design-system", sent: false, failed: true }]);
      expect(messageLines()).toEqual([`[worker] New deprecated uses message to #design-system about scan after not sent (${logged}); it won't be tried again`]);
      expect(await failureReasons(pool)).toEqual([reason]);

      await publish(pool, scan("latest", 3, nine));
      await runUntilIdle(pool);
      expect(await channels(pool)).toEqual([{ name: "#design-system", sent: true, failed: false }]);
      expect(await failureReasons(pool)).toEqual([null]);
      expect(await history(pool)).toEqual([
        ["new-deprecated-uses", "acme/web", "sent", null, 1],
        ["new-deprecated-uses", "acme/web", "failed", reason, 1],
      ]);
    });
  });

  it.each<[string, { settings?: NotificationConfig; tries?: number; line: string; reason: string | null }]>([
    ["AUTH_SECRET has changed", {
      settings: { ...config, authSecret: "another-auth-secret" },
      line: "not sent; AUTH_SECRET has changed since this was saved, so an Admin needs to edit it in Settings and replace its URL and any signing secret",
      reason: "AUTH_SECRET has changed",
    }],
    ["the worker has no AUTH_SECRET", {
      settings: { authSecret: null, dashboardUrl: null }, line: "not sent; the worker needs AUTH_SECRET, with the same value as the dashboard's",
      reason: "The worker has no AUTH_SECRET",
    }],
    ["a worker stopped during the fifth try", { tries: 5, line: "not sent; giving up after 5 tries", reason: null }],
  ])("marks the channel failing without contacting Slack when %s", async (_name, { settings = config, tries = 0, line, reason }) => {
    await withQueuedMessage(async pool => {
      await pool.query("UPDATE notifications SET attempts = $1", [tries]);
      await runUntilIdle(pool, settings);
      expect(slack.requests).toEqual([]);
      expect(await queued(pool)).toEqual([]);
      expect(await channels(pool)).toEqual([{ name: "#design-system", sent: false, failed: true }]);
      expect(messageLines()).toEqual([`[worker] New deprecated uses message to #design-system about scan after ${line}`]);
      expect(await failureReasons(pool)).toEqual([reason]);
      expect(await history(pool)).toEqual([["new-deprecated-uses", "acme/web", "failed", reason, Math.max(tries, 1)]]);
    });
  });

  it("reads no stored scan file until the decoded scan gate is free, and holds no connection while it waits", async () => {
    await withQueuedMessage(async pool => {
      let release = () => {};
      const held = decodedScanGate.hold(() => new Promise<void>(resolve => { release = resolve; }));
      const hold = vi.spyOn(decodedScanGate, "hold");
      const stop = new AbortController();
      const loop = runNotifications(pool, { ...config, signal: stop.signal, idleMs: 5 });
      try {
        await vi.waitFor(() => expect(hold).toHaveBeenCalledOnce(), { timeout: 10_000 });
        expect(slack.requests).toEqual([]);
        expect(pool.idleCount).toBe(pool.totalCount);
        release();
        await vi.waitFor(() => expect(sentScans()).toEqual(["after"]), { timeout: 10_000 });
      } finally {
        release();
        stop.abort();
        await Promise.all([held, loop]);
      }
    });
  });

  it("holds no database connection while Slack doesn't answer, so scans still publish, and sends both messages later", async () => {
    await withQueuedMessage(async pool => {
      slack.answers.push(neverAnswer);
      const stop = new AbortController();
      const loop = runNotifications(pool, { ...config, signal: stop.signal, idleMs: 5 });
      try {
        await vi.waitFor(() => expect(slack.requests).toHaveLength(1), { timeout: 4000, interval: 5 });
        expect(pool.totalCount).toBeGreaterThan(0);
        expect(pool.idleCount).toBe(pool.totalCount);
        expect(pool.waitingCount).toBe(0);

        const uploadId = await receiveArtifact(pool, scan("latest", 3, nine));
        const job = await claimScanJob(pool, "worker-test") ?? expect.unreachable();
        await processScanJob(pool, job, new AbortController().signal);
        expect(await getUploadStatus(pool, uploadId)).toMatchObject({ state: "ready", readable: true });
        expect(messageLines()).toEqual([]);

        await vi.waitFor(() => expect(messageLines()).toEqual([
          "[worker] New deprecated uses message to #design-system about scan after not sent (TimeoutError); trying again in 1 minute",
          "[worker] New deprecated uses message to #design-system about scan latest sent",
        ]), { timeout: 10_000 });
      } finally {
        stop.abort();
        await loop;
      }
      await makeDue(pool);
      await runUntilIdle(pool);
      expect(sentScans()).toEqual(["after", "latest", "after"]);
      expect(await queued(pool)).toEqual([]);
    });
  });

  describe("to a Discord channel", () => {
    const token = "discord-token";
    let discord: Awaited<ReturnType<typeof startDiscord>>;
    beforeEach(async () => { discord = await startDiscord(); });
    afterEach(() => {
      discord.close();
      expect(lines.join("\n")).not.toContain(token);
    });

    /** A Discord channel that gets both messages, and a repo whose second scan adds uses of one deprecated component and stops using another. */
    async function withDiscord(run: (pool: Pool) => Promise<void>): Promise<void> {
      await withReadModelDatabase(async pool => {
        await pool.query(`INSERT INTO notification_destinations (id, type, name, url_encrypted, messages)
          VALUES ('web-platform', 'discord', '#web-platform', $1, '{new-deprecated-uses,finished-migrations}')`,
        [encryptSecret(`https://canary.discord.com/api/webhooks/123/${token}?thread_id=456`, config.authSecret)]);
        await deprecate(pool, "LegacyButton", { kind: "superseded", by: { packageName: "@acme/next", exportName: "Button" } });
        await deprecate(pool, "LegacyTooltip", { kind: "retired", reason: "Show the text instead" });
        const gitRemote = "git@github.com:acme/web.git";
        await publish(pool, scan("before", 1, { LegacyButton: 1, LegacyTooltip: 1 }, { gitRemote }));
        await publish(pool, scan("after", 2, { LegacyButton: 3 }, { gitRemote }));
        await run(pool);
      });
    }

    it("posts each message as an embed that pings nobody, and asks Discord to confirm it", async () => {
      await withDiscord(async pool => {
        await runUntilIdle(pool);
        const changes = "https://scout.acme.example/repos/acme%2Fweb?scan=after&changed=true&deprecated=true";
        const links = `[View changes](${changes}) · [View commits](https://github.com/acme/web/compare/commit-before...commit-after)`;
        const path = `/api/webhooks/123/${token}?wait=true&thread_id=456`;
        expect(discord.requests.sort((a, b) => JSON.stringify(b).localeCompare(JSON.stringify(a)))).toEqual([
          {
            path, message: {
              embeds: [{
                title: "New deprecated uses in acme/web", url: changes, color: 0xfc993b,
                description: `**LegacyButton** → Button (\\@acme/next)\n3 uses (+2)\n[LegacyButton.tsx](https://github.com/acme/web/blob/commit-after/src/LegacyButton.tsx)\n\n${links}`,
              }],
              allowed_mentions: { parse: [] },
            },
          },
          {
            path, message: {
              embeds: [{
                title: "Finished migrations in acme/web", url: changes, color: 0x1cc27c,
                description: `**LegacyTooltip**: Retired\\: Show the text instead\n1 use before\n\n${links}`,
              }],
              allowed_mentions: { parse: [] },
            },
          },
        ]);
        expect(discord.userAgents).toEqual(Array.from({ length: 2 }, () => expect.stringMatching(/^DiscordBot \(https:\/\/scoutui\.dev, \d+\.\d+\.\d+\)$/)));
        expect(await channels(pool)).toEqual([{ name: "#web-platform", sent: true, failed: false }]);
      });
    });

    it.each([
      ["gives up on a webhook that has gone", 404, '{"message": "Unknown Webhook", "code": 10015}', "not sent (HTTP 404, error 10015); it won't be tried again", ["HTTP 404"]],
      ["tries again after a rate limit", 429, '{"message": "You are being rate limited.", "retry_after": 119.2, "global": false}', "not sent (HTTP 429); trying again in 2 minutes", [null]],
      ["leaves out an answer that isn't Discord's", 403, "Blocked by proxy.acme.example", "not sent (HTTP 403); it won't be tried again", ["HTTP 403"]],
    ])("%s", async (_name, status, body, line, reasons) => {
      await withDiscord(async pool => {
        await pool.query("DELETE FROM notifications WHERE message = 'finished-migrations'");
        discord.answers.push(answer(status, status === 429 ? { "retry-after": "120" } : {}, body));
        await runUntilIdle(pool);
        expect(messageLines().map(logged => logged.split("about scan after ")[1])).toEqual([line]);
        expect(await failureReasons(pool)).toEqual(reasons);
      });
    });
  });

  describe("to a webhook", () => {
    const secret = newSigningSecret();
    let webhook: Awaited<ReturnType<typeof startWebhook>>;
    beforeEach(async () => { webhook = await startWebhook(); });
    afterEach(() => webhook.close());

    /** A webhook that gets both messages, and a repo whose second scan adds uses of one deprecated component and stops using another. */
    async function withWebhook(run: (pool: Pool) => Promise<void>, url = `${webhook.origin}/hooks/scout`): Promise<void> {
      await withReadModelDatabase(async pool => {
        await pool.query(`INSERT INTO notification_destinations (id, type, name, url_encrypted, secret_encrypted, messages)
          VALUES ('tracker', 'webhook', 'Release tracker', $1, $2, '{new-deprecated-uses,finished-migrations}')`,
        [encryptSecret(url, config.authSecret), encryptSecret(secret, config.authSecret)]);
        await deprecate(pool, "LegacyButton", { kind: "superseded", by: { packageName: "@acme/next", exportName: "Button" } });
        await deprecate(pool, "LegacyTooltip", { kind: "retired", reason: "Use the title attribute" });
        const gitRemote = "git@github.com:acme/web.git";
        await publish(pool, scan("before", 1, { LegacyButton: 1, LegacyTooltip: 2 }, { gitRemote }));
        await publish(pool, scan("after", 2, { LegacyButton: 3 }, { gitRemote }));
        await pool.query("UPDATE scans SET created_at = '2026-12-14T09:12:00Z' WHERE scan_id = 'after'");
        await run(pool);
      });
    }

    it("posts each message signed with the webhook's secret", async () => {
      await withWebhook(async pool => {
        await runUntilIdle(pool);
        const scans = {
          repo: "acme/web", commit: "commit-after", previousCommit: "commit-before",
          changesUrl: "https://scout.acme.example/repos/acme%2Fweb?scan=after&changed=true&deprecated=true",
          commitsUrl: "https://github.com/acme/web/compare/commit-before...commit-after",
        };
        expect(webhook.requests.map(({ path, headers }) => [path, headers["content-type"]])).toEqual(Array.from({ length: 2 }, () => ["/hooks/scout", "application/json"]));
        expect(new Set(webhook.requests.map(({ headers }) => headers["webhook-id"])).size).toBe(2);
        const payloads = webhook.verified(secret) as { type: string }[];
        expect(payloads.sort((a, b) => a.type.localeCompare(b.type))).toEqual([
          {
            type: "deprecated_uses.increased", timestamp: "2026-12-14T09:12:00.000Z",
            data: {
              ...scans,
              migrations: [{
                id: "LegacyButton", package: "@acme/ui", name: "LegacyButton", uses: 3, newUses: 2, files: ["src/LegacyButton.tsx"], fileCount: 1,
                status: "superseded", replacement: { package: "@acme/next", name: "Button" },
              }],
            },
          },
          {
            type: "migrations.finished", timestamp: "2026-12-14T09:12:00.000Z",
            data: {
              ...scans,
              migrations: [{ id: "LegacyTooltip", package: "@acme/ui", name: "LegacyTooltip", usesBefore: 2, status: "retired", reason: "Use the title attribute" }],
            },
          },
        ]);
        expect(await channels(pool)).toEqual([{ name: "Release tracker", sent: true, failed: false }]);
      });
    });

    it("tries again after any answer that isn't 2xx, with the same id and payload, and follows no redirect", async () => {
      await withWebhook(async pool => {
        await pool.query("DELETE FROM notifications WHERE message = 'finished-migrations'");
        webhook.answers.push(answer(404), answer(302, { location: "/elsewhere" }), answer(503, { "retry-after": "600" }));
        for (let tries = 0; tries < 4; tries++) {
          await makeDue(pool);
          await runUntilIdle(pool);
        }
        expect(messageLines().map(line => line.split("about scan after ")[1])).toEqual([
          "not sent (HTTP 404); trying again in 1 minute", "not sent (HTTP 302); trying again in 2 minutes", "not sent (HTTP 503); trying again in 10 minutes", "sent",
        ]);
        expect(webhook.requests.map(({ path }) => path)).toEqual(Array.from({ length: 4 }, () => "/hooks/scout"));
        expect(new Set(webhook.requests.map(({ headers, body }) => `${headers["webhook-id"]} ${body}`)).size).toBe(1);
        expect(webhook.verified(secret)).toHaveLength(4);
      });
    });

    it.each<[string, { url?: string; answers?: number[]; line: string; reason: string }]>([
      ["HTTP 410", { answers: [410, 410], line: "not sent (HTTP 410); it won't be tried again", reason: "HTTP 410" }],
      ["an address Scout doesn't post to", {
        url: "http://169.254.169.254/latest", line: "not sent (the address is link-local or a cloud metadata service); it won't be tried again", reason: "Address not allowed",
      }],
    ])("gives up at once on %s", async (_name, { url, answers = [], line, reason }) => {
      await withWebhook(async pool => {
        webhook.answers.push(...answers.map(status => answer(status)));
        await runUntilIdle(pool);
        expect(await queued(pool)).toEqual([]);
        expect(messageLines().map(logged => logged.split("about scan after ")[1])).toEqual([line, line]);
        expect(await failureReasons(pool)).toEqual([reason]);
      }, url);
    });

    it("says there was no answer when nothing listens at the URL", async () => {
      await withWebhook(async pool => {
        webhook.close();
        await pool.query("UPDATE notifications SET attempts = 4");
        await runUntilIdle(pool);
        expect(messageLines().map(line => line.split("about scan after ")[1])).toEqual(Array.from({ length: 2 }, () => "not sent (ECONNREFUSED); giving up after 5 tries"));
        expect(await failureReasons(pool)).toEqual(["No answer"]);
      });
    });
  });
});
