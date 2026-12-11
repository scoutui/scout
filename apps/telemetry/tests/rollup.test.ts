import { createScheduledController } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import worker from "../src/index.js";
import { storePing } from "../src/store.js";

const NOW = Date.parse("2026-12-11T03:30:00Z");

function ping(installId: string, repos: number, scoutChart: boolean) {
  return {
    install_id: installId,
    version: "0.14.2",
    scout_chart: scoutChart,
    repos,
    scans: repos * 10,
    saved_charts: 1,
    tags: 2,
    governance_records: 3,
    people_signed_in_30d: 4,
    repos_by_framework: { react: repos, vue: 1, angular: 0, web_components: 2, other: 0 },
  };
}

async function runRollup() {
  await worker.scheduled(createScheduledController({ scheduledTime: NOW, cron: "30 3 * * *" }), env);
}

async function rows(table: "pings" | "daily_totals") {
  const { results } = await env.DB.prepare(`SELECT * FROM ${table} ORDER BY day`).all<{ day: string }>();
  return results;
}

describe("daily rollup", () => {
  it("adds up each day 90 or more days ago into one row and deletes its pings", async () => {
    await storePing(env.DB, ping("11111111-1111-4111-8111-111111111111", 5, true), "2026-09-12");
    await storePing(env.DB, ping("22222222-2222-4222-8222-222222222222", 7, false), "2026-09-12");
    await storePing(env.DB, ping("11111111-1111-4111-8111-111111111111", 6, true), "2026-09-13");
    await storePing(env.DB, ping("11111111-1111-4111-8111-111111111111", 8, true), "2026-12-11");

    await runRollup();

    expect(await rows("daily_totals")).toEqual([
      {
        day: "2026-09-12",
        installs: 2,
        scout_chart_installs: 1,
        repos: 12,
        scans: 120,
        saved_charts: 2,
        tags: 4,
        governance_records: 6,
        people_signed_in_30d: 8,
        repos_react: 12,
        repos_vue: 2,
        repos_angular: 0,
        repos_web_components: 4,
        repos_other: 0,
      },
    ]);
    expect((await rows("pings")).map((row) => row.day)).toEqual(["2026-09-13", "2026-12-11"]);
  });

  it("changes nothing when it runs again", async () => {
    await storePing(env.DB, ping("11111111-1111-4111-8111-111111111111", 5, true), "2026-09-12");
    await storePing(env.DB, ping("11111111-1111-4111-8111-111111111111", 6, true), "2026-09-13");
    await runRollup();
    const totals = await rows("daily_totals");
    const pings = await rows("pings");

    await runRollup();

    expect(await rows("daily_totals")).toEqual(totals);
    expect(await rows("pings")).toEqual(pings);
  });
});
