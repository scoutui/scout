import { randomUUID } from "node:crypto";
import type { Pool } from "pg";
import { FRAMEWORKS, pingSchema, type Ping } from "@scoutui/telemetry/ping";
import { PostgresDriver } from "@scoutui/web-shared";
import { version } from "../../package.json";
import { errorClass } from "../lib/scan-jobs";

type Env = Record<string, string | undefined>;
type Framework = (typeof FRAMEWORKS)[number];

export type UsagePingConfig = { scoutChart: boolean };

export const USAGE_PING_URL = "https://telemetry.scoutui.dev/v1/ping";

export const USAGE_PING_NOTICE = "[worker] usage ping on: once a day this dashboard sends anonymous counts to Scout, as https://scoutui.dev/privacy describes. To turn it off, set SCOUTUI_TELEMETRY=false, or telemetry.enabled: false in the Scout chart.";

const SEND_TIMEOUT_MS = 5000;

/**
 * The usage ping's settings, or null when it's off. It's on only in Scout's published image, which sets
 * SCOUTUI_PUBLISHED_IMAGE=true, and SCOUTUI_TELEMETRY=false or DO_NOT_TRACK (any value but 0) turns it off there.
 */
export function readUsagePingConfig(env: Env): UsagePingConfig | null {
  // biome-ignore lint/complexity/useLiteralKeys: env access
  if (env["SCOUTUI_PUBLISHED_IMAGE"] !== "true") return null;
  // biome-ignore lint/complexity/useLiteralKeys: env access
  if (env["SCOUTUI_TELEMETRY"]?.toLowerCase() === "false") return null;
  // biome-ignore lint/complexity/useLiteralKeys: env access
  const doNotTrack = env["DO_NOT_TRACK"];
  if (doNotTrack && doNotTrack !== "0") return null;
  // biome-ignore lint/complexity/useLiteralKeys: env access
  return { scoutChart: env["SCOUTUI_CHART"] === "true" };
}

/**
 * Claims today's send for every worker of this dashboard: the first a day after the ping first ran here, then one
 * each UTC day. Returns the install id, created at the first send, or null when there's nothing to send.
 */
async function claimSend(pool: Pool): Promise<string | null> {
  await pool.query("INSERT INTO usage_ping DEFAULT VALUES ON CONFLICT DO NOTHING");
  const { rows } = await pool.query<{ install_id: string }>(`
    UPDATE usage_ping SET last_sent_at = now(), install_id = COALESCE(install_id, $1)
    WHERE created_at <= now() - interval '1 day'
      AND (last_sent_at IS NULL OR last_sent_at < date_trunc('day', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC')
    RETURNING install_id`, [randomUUID()]);
  return rows[0]?.install_id ?? null;
}

type Counts = Pick<Ping, "repos" | "scans" | "saved_charts" | "tags" | "governance_records" | "people_signed_in_30d">;

async function readCounts(pool: Pool): Promise<Counts> {
  const { rows } = await pool.query<Counts>(`
    SELECT
      (SELECT count(*) FROM repos)::int AS repos,
      (SELECT count(*) FROM scans)::int AS scans,
      (SELECT count(*) FROM dashboards)::int AS saved_charts,
      (SELECT count(*) FROM tags)::int AS tags,
      (SELECT count(*) FROM governance)::int AS governance_records,
      (SELECT count(*) FROM "user" WHERE last_signed_in_at > now() - interval '30 days')::int AS people_signed_in_30d`);
  return rows[0] as Counts;
}

/** The `repos_by_framework` key a component kind in a repo's framework breakdown counts under. */
function frameworkOf(kind: string): Framework {
  if (kind === "react-component") return "react";
  if (kind === "vue-component") return "vue";
  if (kind === "angular-component") return "angular";
  if (kind === "custom-element" || kind === "tag") return "web_components";
  return "other";
}

/** How many repos have components of each framework in their latest scan, from the framework breakdown each repo's page shows. */
async function readReposByFramework(pool: Pool): Promise<Ping["repos_by_framework"]> {
  const counts = Object.fromEntries(FRAMEWORKS.map(framework => [framework, 0])) as Ping["repos_by_framework"];
  for (const repo of await new PostgresDriver(pool).listRepos()) {
    for (const framework of new Set(repo.frameworkCounts.map(({ kind }) => frameworkOf(kind)))) counts[framework]++;
  }
  return counts;
}

/**
 * Sends today's usage ping when it's due and no other worker has sent it. Gives up after 5 seconds or when `signal`
 * aborts, and never throws: a failed send logs one line and waits for the next UTC day.
 */
export async function sendUsagePing(pool: Pool, config: UsagePingConfig, signal: AbortSignal): Promise<void> {
  try {
    const installId = await claimSend(pool);
    if (!installId) return;
    const ping = pingSchema.parse({
      install_id: installId,
      version,
      scout_chart: config.scoutChart,
      ...await readCounts(pool),
      repos_by_framework: await readReposByFramework(pool),
    });
    const response = await fetch(USAGE_PING_URL, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(ping),
      signal: AbortSignal.any([signal, AbortSignal.timeout(SEND_TIMEOUT_MS)]),
    });
    if (!response.ok) {
      console.log(`[worker] usage ping not sent (HTTP ${response.status}); trying again tomorrow`);
      return;
    }
    console.log("[worker] usage ping sent");
  } catch (error) {
    console.log(`[worker] usage ping not sent (${errorClass(error)}); trying again tomorrow`);
  }
}
