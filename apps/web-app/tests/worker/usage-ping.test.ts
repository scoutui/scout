import { readFile } from "node:fs/promises";
import type { Pool } from "pg";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Component } from "@scoutui/scan-format";
import { pingSchema } from "@scoutui/telemetry/ping";
import { publishScan } from "@/lib/scan-projection";
import { readUsagePingConfig, sendUsagePing, USAGE_PING_URL } from "@/worker/usage-ping";
import { artifact, component, packageExport, repoDeclaration, tag } from "../../../../packages/web-shared/tests/helpers/builders.js";
import { version } from "../../package.json";
import { insertPerson } from "../helpers/people";
import { withReadModelDatabase } from "../helpers/read-model-db";

const { DATABASE_URL: databaseUrl } = process.env;
const image = { SCOUTUI_PUBLISHED_IMAGE: "true" };
const config = { scoutChart: true };
const running = new AbortController().signal;

describe("usage ping settings", () => {
  it.each([
    ["the published image", image, { scoutChart: false }],
    ["the published image under Scout's chart", { ...image, SCOUTUI_CHART: "true" }, { scoutChart: true }],
    ["SCOUTUI_TELEMETRY=true", { ...image, SCOUTUI_TELEMETRY: "true" }, { scoutChart: false }],
    ["DO_NOT_TRACK=0", { ...image, DO_NOT_TRACK: "0" }, { scoutChart: false }],
    ["a build from a clone", {}, null],
    ["SCOUTUI_TELEMETRY=false", { ...image, SCOUTUI_TELEMETRY: "false" }, null],
    ["SCOUTUI_TELEMETRY=FALSE", { ...image, SCOUTUI_TELEMETRY: "FALSE" }, null],
    ["DO_NOT_TRACK=1", { ...image, DO_NOT_TRACK: "1" }, null],
  ])("with %s", (_name, env, expected) => {
    expect(readUsagePingConfig(env)).toEqual(expected);
  });
});

describe("telemetry docs page", () => {
  it("lists every field the ping sends", async () => {
    const page = await readFile(new URL("../../../docs/docs/reference/telemetry.md", import.meta.url), "utf8");
    const section = page.split(/^## /m).find(part => part.startsWith("What it sends")) ?? "";
    const fields = [...section.matchAll(/^\| `([a-z0-9_]+)` \|/gm)].map(match => match[1]);
    expect(fields.sort()).toEqual(Object.keys(pingSchema.shape).sort());
  });
});

/** Stubs `fetch` with a receiver that answers `respond`, and returns the bodies it received. */
function stubReceiver(respond: (signal: AbortSignal) => Promise<Response> = async () => new Response(null, { status: 204 })) {
  const sent: unknown[] = [];
  const requests: { url: string; method: string | undefined; headers: HeadersInit | undefined }[] = [];
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    requests.push({ url, method: init.method, headers: init.headers });
    sent.push(JSON.parse(String(init.body)));
    return respond(init.signal as AbortSignal);
  });
  return { sent, requests };
}

async function installId(pool: Pool): Promise<string | null> {
  return (await pool.query<{ install_id: string | null }>("SELECT install_id FROM usage_ping")).rows[0]?.install_id ?? null;
}

function scan(repoId: string, scanId: string, scannedAt: string, components: Component[]) {
  const built = artifact({ repoId, scanId, scannedAt, components, occurrences: [] });
  built.meta.repo.commit = `commit-${scanId}`;
  return built;
}

const customElement = component(tag("acme-chip"), {
  attribution: {
    status: "resolved", target: { kind: "package", packageName: "@example/elements" }, confidence: "declared",
    evidence: [{ source: "cem", strength: "declared", locator: { packageName: "@example/elements", version: null }, disposition: "supports" }],
  },
});

describe.skipIf(!databaseUrl)("usage ping", { timeout: 30_000 }, () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("waits a day after it first runs, then sends once each UTC day across workers", async () => {
    await withReadModelDatabase(async pool => {
      vi.spyOn(console, "log").mockImplementation(() => {});
      const { sent } = stubReceiver();
      await sendUsagePing(pool, config, running);
      expect(sent).toEqual([]);
      expect(await installId(pool)).toBeNull();

      await pool.query("UPDATE usage_ping SET created_at = now() - interval '1 day'");
      await Promise.all([sendUsagePing(pool, config, running), sendUsagePing(pool, config, running)]);
      const id = await installId(pool);
      expect(id).toMatch(/^[0-9a-f-]{36}$/);
      expect(sent).toEqual([expect.objectContaining({ install_id: id })]);

      await sendUsagePing(pool, config, running);
      expect(sent).toHaveLength(1);

      await pool.query("UPDATE usage_ping SET last_sent_at = date_trunc('day', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC' - interval '1 second'");
      await sendUsagePing(pool, config, running);
      expect(sent).toEqual([expect.objectContaining({ install_id: id }), expect.objectContaining({ install_id: id })]);
    });
  });

  it("sends the dashboard's counts, its version and how many repos use each framework in their latest scan", async () => {
    await withReadModelDatabase(async pool => {
      vi.spyOn(console, "log").mockImplementation(() => {});
      const react = component(packageExport("@example/ui", "Button"));
      const vue = component(packageExport("@example/vue", "Card"), { framework: "vue" });
      const angular = component(packageExport("@example/ng", "Table"), { framework: "angular" });
      const options = { uploadedByUserId: null };
      await publishScan(pool, scan("repo-a", "a-old", "2026-09-01T00:00:00Z", [react, angular]), options);
      await publishScan(pool, scan("repo-a", "a-new", "2026-09-10T00:00:00Z", [react, vue, component(tag("plain-chip"))]), options);
      await publishScan(pool, scan("repo-b", "b-new", "2026-09-10T00:00:00Z", [
        customElement,
        component(tag("plain-chip")),
        component(repoDeclaration("repo-b", "src/widget.svelte", "Widget"), { framework: "svelte" }),
        component(packageExport("@example/solid", "Menu"), { framework: "solid" }),
        angular,
      ]), options);
      const signedIn = await insertPerson(pool, { email: "recent@example.com" });
      const away = await insertPerson(pool, { email: "away@example.com" });
      await insertPerson(pool, { email: "never@example.com" });
      await pool.query(`UPDATE "user" SET last_signed_in_at = now() - interval '29 days' WHERE id = $1`, [signedIn]);
      await pool.query(`UPDATE "user" SET last_signed_in_at = now() - interval '31 days' WHERE id = $1`, [away]);
      await pool.query(`INSERT INTO tags (id, value, category, color, rule) VALUES ('ui', 'ui', 'library', 'teal', '{"glob":[],"exact":["@example/ui"]}')`);
      await pool.query(`INSERT INTO dashboards (id, name, config) VALUES ('one', 'One', '{}'), ('two', 'Two', '{}')`);
      await pool.query(`INSERT INTO governance (id, grain, target_package, target_export, disposition) VALUES ('old', 'package', '@example/vue', NULL, '{"kind":"retired","reason":"Retired"}')`);
      await pool.query("INSERT INTO usage_ping (created_at) VALUES (now() - interval '2 days')");
      const { sent, requests } = stubReceiver();

      await sendUsagePing(pool, config, running);

      expect(requests).toEqual([{ url: USAGE_PING_URL, method: "POST", headers: { "content-type": "application/json" } }]);
      expect(sent).toEqual([{
        install_id: await installId(pool),
        version,
        scout_chart: true,
        repos: 2,
        scans: 3,
        saved_charts: 2,
        tags: 1,
        governance_records: 1,
        people_signed_in_30d: 1,
        repos_by_framework: { react: 1, vue: 1, angular: 1, web_components: 2, other: 1 },
      }]);
    });
  });

  it.each([
    ["the receiver can't be reached", async () => { throw new TypeError("fetch failed"); }, "TypeError"],
    ["the receiver refuses the ping", async () => new Response("Bad ping", { status: 400 }), "HTTP 400"],
  ])("logs one line and waits for the next UTC day when %s", async (_name, respond, reason) => {
    await withReadModelDatabase(async pool => {
      const logs = vi.spyOn(console, "log").mockImplementation(() => {});
      await pool.query("INSERT INTO usage_ping (created_at) VALUES (now() - interval '2 days')");
      const { sent } = stubReceiver(respond);
      await sendUsagePing(pool, config, running);
      await sendUsagePing(pool, config, running);
      expect(sent).toHaveLength(1);
      expect(logs.mock.calls).toEqual([[`[worker] usage ping not sent (${reason}); trying again tomorrow`]]);
    });
  });

  it("gives up after 5 seconds", async () => {
    await withReadModelDatabase(async pool => {
      const logs = vi.spyOn(console, "log").mockImplementation(() => {});
      await pool.query("INSERT INTO usage_ping (created_at) VALUES (now() - interval '2 days')");
      stubReceiver(signal => new Promise((_, reject) => signal.addEventListener("abort", () => reject(signal.reason))));
      const started = performance.now();
      await sendUsagePing(pool, config, running);
      expect(performance.now() - started).toBeGreaterThanOrEqual(4900);
      expect(logs.mock.calls).toEqual([["[worker] usage ping not sent (TimeoutError); trying again tomorrow"]]);
    });
  });
});
