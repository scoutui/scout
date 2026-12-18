import { setTimeout as sleep } from "node:timers/promises";
import type { Pool } from "pg";
import { ReadModelUnavailableError } from "@scoutui/web-shared";
import { readFinishedMigrations } from "../lib/finished-migrations";
import { readFilesWithNewUses, readNewDeprecatedUses } from "../lib/new-deprecated-uses";
import { NOTIFICATION_MESSAGE_NAMES } from "../lib/notification-kinds";
import type { NotificationReport } from "../lib/notification-messages";
import {
  claimNotification, completeNotification, delayNotifications, dropNotification, failNotification, NOTIFICATION_MAX_ATTEMPTS,
  recordFailedTry, type ClaimedNotification,
} from "../lib/notifications";
import { deliveryId, endpointOf, postNotification } from "../lib/post-notification";
import { failureReason, type PostResult } from "../lib/post-result";
import { errorClass } from "../lib/scan-jobs";
import { readSecret } from "../lib/secret-encryption";

/** `authSecret` decrypts the stored URLs and signing secrets, and `dashboardUrl` starts each message's link. Either is null when it isn't set. */
export type NotificationConfig = { authSecret: string | null; dashboardUrl: string | null };

type Outcome = PostResult | { result: "nothing-to-send" | "waiting-for-rebuild" | "auth-secret-missing" | "auth-secret-changed" } | { result: "failed"; error: string };

function log({ message, destinationName, scanId }: ClaimedNotification, event: string): void {
  console.log(`[worker] ${NOTIFICATION_MESSAGE_NAMES[message]} message to ${destinationName} about scan ${scanId} ${event}`);
}

function inMinutes(seconds: number): string {
  const minutes = Math.ceil(seconds / 60);
  return minutes === 1 ? "1 minute" : `${minutes} minutes`;
}

/**
 * Whether the notification's message has anything to say about its scan: null when it hasn't, otherwise a function
 * that reads the whole report, such as the files with new uses in the stored scans.
 */
async function findReport(pool: Pool, { message, scanId }: ClaimedNotification): Promise<(() => Promise<NotificationReport>) | null> {
  switch (message) {
    case "new-deprecated-uses": {
      const uses = await readNewDeprecatedUses(pool, scanId);
      return uses && (async () => ({ message, uses, files: await readFilesWithNewUses(pool, uses) }));
    }
    case "finished-migrations": {
      const migrations = await readFinishedMigrations(pool, scanId);
      return migrations && (async () => ({ message, migrations }));
    }
  }
}

async function send(pool: Pool, notification: ClaimedNotification, config: NotificationConfig): Promise<Outcome> {
  const report = await findReport(pool, notification);
  if (!report) return { result: "nothing-to-send" };
  if (!config.authSecret) return { result: "auth-secret-missing" };
  const { destinationType, urlEncrypted, secretEncrypted, uploadedAt } = notification;
  const endpoint = endpointOf(destinationType, readSecret(urlEncrypted, config.authSecret), readSecret(secretEncrypted, config.authSecret));
  if (!endpoint) return { result: "auth-secret-changed" };
  return postNotification(endpoint, {
    id: deliveryId(notification), at: uploadedAt, report: await report(), test: false, dashboardUrl: config.dashboardUrl,
  });
}

/** Gives up on a notification, logging `event` and storing the `reason` its destination's row shows, or null for none. */
async function giveUp(pool: Pool, notification: ClaimedNotification, event: string, reason: string | null): Promise<void> {
  await failNotification(pool, notification, reason);
  log(notification, event);
}

/** Leaves a notification that wasn't sent because of `cause` for its next try, or gives up after the last one. */
async function tryAgain(pool: Pool, notification: ClaimedNotification, cause: string, seconds: number, reason: string | null): Promise<void> {
  if (notification.attempt >= NOTIFICATION_MAX_ATTEMPTS) {
    await giveUp(pool, notification, `not sent (${cause}); giving up after ${NOTIFICATION_MAX_ATTEMPTS} tries`, reason);
  } else {
    await recordFailedTry(pool, notification, reason);
    log(notification, `not sent (${cause}); trying again in ${inMinutes(seconds)}`);
  }
}

/** Sends one claimed notification, then removes it or leaves it for its next try. One its destination no longer gets is removed unsent. */
async function processNotification(pool: Pool, notification: ClaimedNotification, config: NotificationConfig): Promise<void> {
  if (!notification.wanted) return dropNotification(pool, notification);
  if (notification.attempt > NOTIFICATION_MAX_ATTEMPTS) {
    return giveUp(pool, notification, `not sent; giving up after ${NOTIFICATION_MAX_ATTEMPTS} tries`, null);
  }
  const outcome = await send(pool, notification, config).catch((error: unknown): Outcome =>
    error instanceof ReadModelUnavailableError ? { result: "waiting-for-rebuild" } : { result: "failed", error: errorClass(error) });
  switch (outcome.result) {
    case "nothing-to-send":
      return dropNotification(pool, notification);
    case "waiting-for-rebuild":
      if (notification.attempt < NOTIFICATION_MAX_ATTEMPTS) {
        return log(notification, `not sent yet (waiting for a scan to be rebuilt); trying again in ${inMinutes(notification.retryInSeconds)}`);
      }
      await dropNotification(pool, notification);
      return log(notification, `not sent (a scan is still waiting to be rebuilt); giving up after ${NOTIFICATION_MAX_ATTEMPTS} tries`);
    case "sent":
      await completeNotification(pool, notification);
      return log(notification, "sent");
    case "answered": {
      const reason = failureReason(outcome);
      const cause = outcome.detail ? `${reason}, ${outcome.detail}` : reason;
      if (!outcome.retry) return giveUp(pool, notification, `not sent (${cause}); it won't be tried again`, reason);
      const wait = outcome.retryAfterSeconds ?? 0;
      if (wait > 0) await delayNotifications(pool, notification.destinationId, wait);
      return tryAgain(pool, notification, cause, Math.max(notification.retryInSeconds, wait), reason);
    }
    case "no-answer":
      return tryAgain(pool, notification, outcome.error, notification.retryInSeconds, failureReason(outcome));
    case "not-allowed":
      return giveUp(pool, notification, `not sent (${outcome.reason}); it won't be tried again`, failureReason(outcome));
    case "failed":
      return tryAgain(pool, notification, outcome.error, notification.retryInSeconds, null);
    case "auth-secret-missing":
      return giveUp(pool, notification, "not sent; the worker needs AUTH_SECRET, with the same value as the dashboard's", "The worker has no AUTH_SECRET");
    case "auth-secret-changed":
      return giveUp(
        pool, notification, "not sent; AUTH_SECRET has changed since this was saved, so an Admin needs to edit it in Settings and replace its URL and any signing secret",
        "AUTH_SECRET has changed",
      );
  }
}

/** Sends one queued notification at a time until the signal aborts; the one being sent is finished first. */
export async function runNotifications(pool: Pool, options: NotificationConfig & { signal: AbortSignal; idleMs?: number }): Promise<void> {
  const idleMs = options.idleMs ?? 5000;
  while (!options.signal.aborted) {
    let claimed = false;
    try {
      const notification = await claimNotification(pool);
      if (notification) {
        claimed = true;
        await processNotification(pool, notification, options);
      }
    } catch (error) {
      console.error(`[worker] notification loop failed (${errorClass(error)})`);
    }
    if (!claimed) await sleep(idleMs, undefined, { signal: options.signal }).catch(() => {});
  }
}
