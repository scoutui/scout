import type { Pool, PoolClient } from "pg";
import { ulid } from "ulid";
import { type DestinationType, HISTORY_DAYS, type NotificationMessage } from "./notification-kinds.ts";

export const NOTIFICATION_MAX_ATTEMPTS = 5;

/** SQL that's true when `destination` gets messages about the repo `repoId` names. */
const getsRepo = (repoId: string) => `(destination.all_repos OR EXISTS (SELECT 1 FROM notification_destination_repos AS chosen
  WHERE chosen.destination_id = destination.id AND chosen.repo_id = ${repoId}))`;

/**
 * A notification claimed for one try. `uploadedAt` is when its scan was uploaded, and `retryInSeconds` is when it can be
 * claimed again unless it's settled first. `wanted` is false when its destination no longer gets its message, or no longer gets messages about its scan's repo.
 */
export type ClaimedNotification = {
  destinationId: string; destinationType: DestinationType; destinationName: string; urlEncrypted: string; secretEncrypted: string | null;
  scanId: string; repoId: string; uploadedAt: Date; message: NotificationMessage; attempt: number; retryInSeconds: number; wanted: boolean;
};

/**
 * Queues each of its messages about the scan for every destination that gets messages about the scan's repo, inside
 * the caller's publication transaction, unless it's the repo's only ready scan. A destination being removed at the same
 * moment is left out.
 */
export async function queueNotifications(client: PoolClient, scan: { repoId: string; scanId: string }): Promise<void> {
  await client.query(`INSERT INTO notifications (destination_id, scan_id, message)
    SELECT destination.id, $2, message FROM notification_destinations AS destination, unnest(destination.messages) AS message
    WHERE ${getsRepo("$1")}
      AND EXISTS (SELECT 1 FROM scans JOIN scan_read_models AS model USING (scan_id)
        WHERE scans.repo_id = $1 AND scans.scan_id <> $2 AND model.state = 'ready')
    FOR KEY SHARE OF destination
    ON CONFLICT DO NOTHING`, [scan.repoId, scan.scanId]);
}

/** Claims the notification that has waited longest, and moves its next try 1, 2, 4, 8, then 16 minutes ahead. Null when none is due. */
export async function claimNotification(pool: Pool): Promise<ClaimedNotification | null> {
  const { rows: [claimed] } = await pool.query<ClaimedNotification>(`WITH due AS (
      SELECT destination_id, scan_id, message FROM notifications WHERE available_at <= now()
      ORDER BY available_at LIMIT 1 FOR UPDATE SKIP LOCKED
    )
    UPDATE notifications AS notification
    SET attempts = notification.attempts + 1, available_at = now() + interval '1 minute' * 2 ^ notification.attempts
    FROM due JOIN notification_destinations AS destination ON destination.id = due.destination_id JOIN scans ON scans.scan_id = due.scan_id
    WHERE notification.destination_id = due.destination_id AND notification.scan_id = due.scan_id AND notification.message = due.message
    RETURNING destination.id AS "destinationId", destination.type AS "destinationType", destination.name AS "destinationName",
      destination.url_encrypted AS "urlEncrypted", destination.secret_encrypted AS "secretEncrypted",
      notification.scan_id AS "scanId", scans.repo_id AS "repoId", scans.created_at AS "uploadedAt", notification.message, notification.attempts AS attempt,
      EXTRACT(EPOCH FROM notification.available_at - now())::int AS "retryInSeconds",
      notification.message = ANY(destination.messages)
        AND ${getsRepo("scans.repo_id")} AS wanted`);
  return claimed ?? null;
}

type Queued = Pick<ClaimedNotification, "destinationId" | "scanId" | "message">;
type Tried = Queued & Pick<ClaimedNotification, "repoId" | "attempt">;

/** Removes a notification without changing what its destination shows. */
export async function dropNotification(pool: Pool, { destinationId, scanId, message }: Queued): Promise<void> {
  await pool.query("DELETE FROM notifications WHERE destination_id = $1 AND scan_id = $2 AND message = $3", [destinationId, scanId, message]);
}

/** Records when and why a notification's try failed, with null for a reason that isn't known, and leaves it for its next try. */
export async function recordFailedTry(pool: Pool, { destinationId, scanId, message }: Queued, reason: string | null): Promise<void> {
  await pool.query("UPDATE notifications SET failed_at = now(), failure_reason = $4 WHERE destination_id = $1 AND scan_id = $2 AND message = $3",
    [destinationId, scanId, message, reason]);
}

/** Moves a notification from the queue to its destination's history, and removes deliveries older than the history goes back. */
async function settleNotification(
  pool: Pool, { destinationId, scanId, message, repoId, attempt }: Tried, sent: boolean, failureReason: string | null,
): Promise<void> {
  const destinationChange = sent ? "last_sent_at = now(), failed_at = NULL" : "failed_at = now()";
  await pool.query(`WITH settled AS (DELETE FROM notifications WHERE destination_id = $1 AND scan_id = $2 AND message = $3),
      expired AS (DELETE FROM notification_deliveries WHERE finished_at <= now() - interval '1 day' * $9),
      destination AS (UPDATE notification_destinations SET ${destinationChange}, failure_reason = $4 WHERE id = $1 RETURNING id)
    INSERT INTO notification_deliveries (id, destination_id, message, repo_id, sent, failure_reason, tries)
    SELECT $5, id, $3, $6, $7, $4, $8 FROM destination`,
  [destinationId, scanId, message, failureReason, ulid(), repoId, sent, Math.min(attempt, NOTIFICATION_MAX_ATTEMPTS), HISTORY_DAYS]);
}

/** Removes a sent notification from the queue, and records it in its destination's history and when its destination last got one. */
export function completeNotification(pool: Pool, notification: Tried): Promise<void> {
  return settleNotification(pool, notification, true, null);
}

/**
 * Removes a notification that won't be sent from the queue, records it in its destination's history and marks its
 * destination as failing, with the `reason` to show, or null for none.
 */
export function failNotification(pool: Pool, notification: Tried, reason: string | null): Promise<void> {
  return settleNotification(pool, notification, false, reason);
}

/** Holds back every notification of a destination for at least `seconds`. */
export async function delayNotifications(pool: Pool, destinationId: string, seconds: number): Promise<void> {
  await pool.query(`UPDATE notifications SET available_at = GREATEST(available_at, now() + make_interval(secs => $2::double precision))
    WHERE destination_id = $1`, [destinationId, seconds]);
}
