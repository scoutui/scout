import type { Pool } from "pg";
import { ulid } from "ulid";
import { HISTORY_DAYS, type NotificationMessage } from "./notification-kinds.ts";

const PAGE_LENGTH = 50;

/**
 * A message in a destination's history, with when it was sent or last tried. `message` and `repoId` are null for a test,
 * and `reason` for one that was sent or failed for a reason that isn't known.
 */
export type Delivery = {
  id: string; at: string; message: NotificationMessage | null; repoId: string | null;
  result: "sent" | "failed" | "trying-again"; reason: string | null; tries: number;
};
/** Some of a destination's history, newest first, and whether there are older deliveries after the last of them. */
export type HistoryPage = { deliveries: Delivery[]; more: boolean };

/** The latest messages sent to the destination `destinationId`, given up or waiting to be tried again, or the latest before the delivery `before`. */
export async function readHistory(pool: Pool, destinationId: string, before: Pick<Delivery, "id" | "at"> | null): Promise<HistoryPage> {
  const { rows } = await pool.query<Omit<Delivery, "at"> & { at: Date }>(`SELECT * FROM (
      SELECT id, finished_at AS at, message, repo_id AS "repoId", CASE WHEN sent THEN 'sent' ELSE 'failed' END AS result, failure_reason AS reason, tries
      FROM notification_deliveries WHERE destination_id = $1 AND finished_at > now() - interval '1 day' * $2
      UNION ALL
      SELECT scan_id || ' ' || message, failed_at, message, scans.repo_id, 'trying-again', failure_reason, attempts
      FROM notifications JOIN scans USING (scan_id) WHERE destination_id = $1 AND failed_at IS NOT NULL
    ) AS delivery
    WHERE $3::timestamptz IS NULL OR (at, id) < ($3, $4)
    ORDER BY at DESC, id DESC LIMIT $5`, [destinationId, HISTORY_DAYS, before?.at ?? null, before?.id ?? null, PAGE_LENGTH + 1]);
  return { deliveries: rows.slice(0, PAGE_LENGTH).map((row) => ({ ...row, at: row.at.toISOString() })), more: rows.length > PAGE_LENGTH };
}

/** Records a test posted to the destination `destinationId` in its history: sent, or failed with `failureReason`. */
export async function recordTest(pool: Pool, destinationId: string, failureReason: string | null): Promise<void> {
  await pool.query(`INSERT INTO notification_deliveries (id, destination_id, sent, failure_reason, tries)
    SELECT $2, id, $3::text IS NULL, $3, 1 FROM notification_destinations WHERE id = $1 FOR KEY SHARE`, [destinationId, ulid(), failureReason]);
}
