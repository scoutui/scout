import { env, exports } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { utcDay } from "../src/store.js";

const PING = {
  install_id: "3f1c6a52-8d0e-4b7a-9c21-5e4f0a6b7d18",
  version: "0.14.2",
  scout_chart: true,
  repos: 12,
  scans: 340,
  saved_charts: 5,
  tags: 3,
  governance_records: 9,
  people_signed_in_30d: 4,
  repos_by_framework: { react: 9, vue: 2, angular: 1, web_components: 3, other: 0 },
};

const STORED = {
  install_id: PING.install_id,
  version: "0.14.2",
  scout_chart: 1,
  repos: 12,
  scans: 340,
  saved_charts: 5,
  tags: 3,
  governance_records: 9,
  people_signed_in_30d: 4,
  repos_react: 9,
  repos_vue: 2,
  repos_angular: 1,
  repos_web_components: 3,
  repos_other: 0,
};

function send(body: unknown, init: RequestInit = {}) {
  return exports.default.fetch("https://telemetry.scoutui.dev/v1/ping", {
    method: "POST",
    body: typeof body === "string" ? body : JSON.stringify(body),
    ...init,
  });
}

async function storedPings() {
  const { results } = await env.DB.prepare("SELECT * FROM pings ORDER BY install_id").all<{ install_id: string; repos: number }>();
  return results;
}

describe("POST /v1/ping", () => {
  it("stores every field under today's UTC date", async () => {
    const response = await send(PING);

    expect(response.status).toBe(204);
    expect(await storedPings()).toEqual([{ ...STORED, day: utcDay(Date.now()) }]);
  });

  it("drops fields and frameworks it doesn't know", async () => {
    const response = await send({
      ...PING,
      hostname: "scout.example.com",
      repos_by_framework: { ...PING.repos_by_framework, svelte: 4 },
    });

    expect(response.status).toBe(204);
    expect(await storedPings()).toEqual([{ ...STORED, day: utcDay(Date.now()) }]);
  });

  it("accepts a prerelease version", async () => {
    const response = await send({ ...PING, version: "0.0.0-snapshot-20261211120000" });

    expect(response.status).toBe(204);
    expect(await storedPings()).toMatchObject([{ version: "0.0.0-snapshot-20261211120000" }]);
  });

  it("keeps one row per dashboard per day, the first one sent", async () => {
    await send(PING);
    const second = await send({ ...PING, repos: 99 });
    await send({ ...PING, install_id: "a2b4c6d8-1e3f-4a5b-8c7d-9e0f1a2b3c4d" });

    expect(second.status).toBe(204);
    expect((await storedPings()).map((row) => [row.install_id, row.repos])).toEqual([
      [PING.install_id, 12],
      ["a2b4c6d8-1e3f-4a5b-8c7d-9e0f1a2b3c4d", 12],
    ]);
  });

  it.each([
    ["an install_id that isn't a UUID", { ...PING, install_id: "my-company" }],
    ["a version that isn't semver", { ...PING, version: "1.2" }],
    ["a version with a leading v", { ...PING, version: "v1.2.3" }],
    ["a scout_chart that isn't a boolean", { ...PING, scout_chart: "true" }],
    ["a negative count", { ...PING, repos: -1 }],
    ["a fractional count", { ...PING, scans: 1.5 }],
    ["a count above 2,147,483,647", { ...PING, tags: 2_147_483_648 }],
    ["a ping with a missing field", (({ people_signed_in_30d: _, ...rest }) => rest)(PING)],
    ["a negative framework count", { ...PING, repos_by_framework: { ...PING.repos_by_framework, vue: -1 } }],
    ["a framework count that's missing", { ...PING, repos_by_framework: { react: 9 } }],
  ])("rejects %s and stores nothing", async (_, body) => {
    const response = await send(body);

    expect(response.status).toBe(400);
    expect(await storedPings()).toEqual([]);
  });

  it("rejects a body that isn't JSON and stores nothing", async () => {
    const response = await send("repos=12");

    expect(response.status).toBe(400);
    expect(await storedPings()).toEqual([]);
  });

  it("rejects a body over 4,096 characters and stores nothing", async () => {
    const response = await send({ ...PING, padding: "x".repeat(4096) });

    expect(response.status).toBe(413);
    expect(await storedPings()).toEqual([]);
  });
});

describe("other requests", () => {
  it("answers 405 to a GET on the ping path", async () => {
    const response = await exports.default.fetch("https://telemetry.scoutui.dev/v1/ping");

    expect(response.status).toBe(405);
    expect(response.headers.get("Allow")).toBe("POST");
  });

  it("answers 404 to a ping sent to any other path", async () => {
    const response = await exports.default.fetch("https://telemetry.scoutui.dev/ping", {
      method: "POST",
      body: JSON.stringify(PING),
    });

    expect(response.status).toBe(404);
    expect(await storedPings()).toEqual([]);
  });
});
