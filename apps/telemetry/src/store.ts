import type { Ping } from "./ping.js";

const RETENTION_DAYS = 90;
const DAY_MS = 24 * 60 * 60 * 1000;

const COUNTS = ["repos", "scans", "saved_charts", "tags", "governance_records", "people_signed_in_30d"] as const;

/** The UTC date of `time`, as `YYYY-MM-DD`. */
export function utcDay(time: number): string {
  return new Date(time).toISOString().slice(0, 10);
}

/** Stores a ping for `day`. A dashboard's later pings on the same day are ignored. */
export async function storePing(db: D1Database, ping: Ping, day: string): Promise<void> {
  await db
    .prepare(
      `INSERT INTO pings (day, install_id, version, scout_chart, ${COUNTS.join(", ")})
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT (day, install_id) DO NOTHING`,
    )
    .bind(day, ping.install_id, ping.version, ping.scout_chart ? 1 : 0, ...COUNTS.map((name) => ping[name]))
    .run();
}

/**
 * Adds up the pings of each day more than 90 days before `now` into one row of
 * `daily_totals`, then deletes those pings. Both happen in one transaction.
 */
export async function rollUpOldPings(db: D1Database, now: number): Promise<void> {
  const cutoff = utcDay(now - RETENTION_DAYS * DAY_MS);
  await db.batch([
    db
      .prepare(
        `INSERT INTO daily_totals (day, installs, scout_chart_installs, ${COUNTS.join(", ")})
         SELECT day, COUNT(*), SUM(scout_chart), ${COUNTS.map((name) => `SUM(${name})`).join(", ")}
         FROM pings WHERE day < ? GROUP BY day`,
      )
      .bind(cutoff),
    db.prepare("DELETE FROM pings WHERE day < ?").bind(cutoff),
  ]);
}
