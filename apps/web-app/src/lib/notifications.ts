import type { Pool, PoolClient } from "pg";
import type { notificationDestinations } from "@/db/schema";
import type { NotificationMessage } from "@/lib/notification-messages";

export const NOTIFICATION_MAX_ATTEMPTS = 5;

export type DestinationType = (typeof notificationDestinations.$inferSelect)["type"];

/**
 * A notification claimed for one try. `retryInSeconds` is when it can be claimed again unless it's settled first.
 * `wanted` is false when its destination no longer gets its message, or no longer gets messages about its scan's repo.
 */
export type ClaimedNotification = {
  destinationId: string; destinationType: DestinationType; destinationName: string; urlEncrypted: string;
  scanId: string; message: NotificationMessage; attempt: number; retryInSeconds: number; wanted: boolean;
};

/**
 * Queues each of its messages about the scan for every destination that gets messages about the scan's repo, inside
 * the caller's publication transaction, unless it's the repo's only ready scan. A destination being removed at the same
 * moment is left out.
 */
export async function queueNotifications(client: PoolClient, scan: { repoId: string; scanId: string }): Promise<void> {
  await client.query(`INSERT INTO notifications (destination_id, scan_id, message)
    SELECT destination.id, $2, message FROM notification_destinations AS destination, unnest(destination.messages) AS message
    WHERE (destination.all_repos OR EXISTS (SELECT 1 FROM notification_destination_repos AS chosen
        WHERE chosen.destination_id = destination.id AND chosen.repo_id = $1))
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
    FROM due JOIN notification_destinations AS destination ON destination.id = due.destination_id
    WHERE notification.destination_id = due.destination_id AND notification.scan_id = due.scan_id AND notification.message = due.message
    RETURNING destination.id AS "destinationId", destination.type AS "destinationType", destination.name AS "destinationName",
      destination.url_encrypted AS "urlEncrypted", notification.scan_id AS "scanId", notification.message, notification.attempts AS attempt,
      EXTRACT(EPOCH FROM notification.available_at - now())::int AS "retryInSeconds",
      notification.message = ANY(destination.messages) AND (destination.all_repos OR EXISTS (
        SELECT 1 FROM notification_destination_repos AS chosen JOIN scans USING (repo_id)
        WHERE chosen.destination_id = destination.id AND scans.scan_id = notification.scan_id)) AS wanted`);
  return claimed ?? null;
}

type Settled = Pick<ClaimedNotification, "destinationId" | "scanId" | "message">;

/** Removes a notification without changing what its destination shows. */
export async function dropNotification(pool: Pool, { destinationId, scanId, message }: Settled): Promise<void> {
  await pool.query("DELETE FROM notifications WHERE destination_id = $1 AND scan_id = $2 AND message = $3", [destinationId, scanId, message]);
}

async function settleNotification(pool: Pool, { destinationId, scanId, message }: Settled, destinationChange: string): Promise<void> {
  await pool.query(`WITH settled AS (DELETE FROM notifications WHERE destination_id = $1 AND scan_id = $2 AND message = $3)
    UPDATE notification_destinations SET ${destinationChange} WHERE id = $1`, [destinationId, scanId, message]);
}

/** Removes a sent notification and records when its destination last got one. */
export function completeNotification(pool: Pool, notification: Settled): Promise<void> {
  return settleNotification(pool, notification, "last_sent_at = now(), failed_at = NULL");
}

/** Removes a notification that won't be sent and marks its destination as failing. */
export function failNotification(pool: Pool, notification: Settled): Promise<void> {
  return settleNotification(pool, notification, "failed_at = now()");
}

/** Holds back every notification of a destination for at least `seconds`. */
export async function delayNotifications(pool: Pool, destinationId: string, seconds: number): Promise<void> {
  await pool.query(`UPDATE notifications SET available_at = GREATEST(available_at, now() + make_interval(secs => $2::double precision))
    WHERE destination_id = $1`, [destinationId, seconds]);
}
