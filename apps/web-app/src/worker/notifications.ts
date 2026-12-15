import { setTimeout as sleep } from "node:timers/promises";
import type { Pool } from "pg";
import { ReadModelUnavailableError } from "@scoutui/web-shared";
import { readFilesWithNewUses, readNewDeprecatedUses } from "../lib/new-deprecated-uses";
import {
  claimNotification, completeNotification, delayNotifications, dropNotification, failNotification, NOTIFICATION_MAX_ATTEMPTS, type ClaimedNotification,
} from "../lib/notifications";
import { errorClass } from "../lib/scan-jobs";
import { decryptSecret } from "../lib/secret-encryption";
import { newDeprecatedUsesMessage } from "../lib/slack-message";
import { postToSlack, type SlackResult } from "../lib/slack-webhook";

/** `authSecret` decrypts the stored webhook URLs and `dashboardUrl` starts each message's link. Either is null when it isn't set. */
export type NotificationConfig = { authSecret: string | null; dashboardUrl: string | null };

type Outcome = SlackResult | { result: "nothing-to-send" | "waiting-for-rebuild" | "auth-secret-missing" | "auth-secret-changed" };

function log(notification: ClaimedNotification, event: string): void {
  console.log(`[worker] Slack message to ${notification.destinationName} about scan ${notification.scanId} ${event}`);
}

function inMinutes(seconds: number): string {
  const minutes = Math.ceil(seconds / 60);
  return minutes === 1 ? "1 minute" : `${minutes} minutes`;
}

function decryptUrl(notification: ClaimedNotification, authSecret: string): string | null {
  try {
    return decryptSecret(notification.urlEncrypted, authSecret);
  } catch {
    return null;
  }
}

async function send(pool: Pool, notification: ClaimedNotification, config: NotificationConfig): Promise<Outcome> {
  const uses = await readNewDeprecatedUses(pool, notification.scanId);
  if (!uses) return { result: "nothing-to-send" };
  if (!config.authSecret) return { result: "auth-secret-missing" };
  const url = decryptUrl(notification, config.authSecret);
  if (url === null) return { result: "auth-secret-changed" };
  const files = await readFilesWithNewUses(pool, uses);
  return postToSlack(url, newDeprecatedUsesMessage(uses, files, config.dashboardUrl));
}

async function giveUp(pool: Pool, notification: ClaimedNotification, event: string): Promise<void> {
  await failNotification(pool, notification);
  log(notification, event);
}

async function tryAgain(pool: Pool, notification: ClaimedNotification, reason: string, seconds: number): Promise<void> {
  if (notification.attempt >= NOTIFICATION_MAX_ATTEMPTS) {
    await giveUp(pool, notification, `not sent (${reason}); giving up after ${NOTIFICATION_MAX_ATTEMPTS} tries`);
  } else {
    log(notification, `not sent (${reason}); trying again in ${inMinutes(seconds)}`);
  }
}

/** Sends one claimed notification, then removes it or leaves it for its next try. */
async function processNotification(pool: Pool, notification: ClaimedNotification, config: NotificationConfig): Promise<void> {
  if (notification.attempt > NOTIFICATION_MAX_ATTEMPTS) {
    return giveUp(pool, notification, `not sent; giving up after ${NOTIFICATION_MAX_ATTEMPTS} tries`);
  }
  const outcome = await send(pool, notification, config).catch((error: unknown): Outcome =>
    error instanceof ReadModelUnavailableError ? { result: "waiting-for-rebuild" } : { result: "unreachable", reason: errorClass(error) });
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
    case "refused":
      return giveUp(pool, notification, `not sent (${outcome.status === null ? "the stored URL isn't a Slack webhook" : `HTTP ${outcome.status}`}); Slack won't take it, so it won't be tried again`);
    case "auth-secret-missing":
      return giveUp(pool, notification, "not sent; the worker needs AUTH_SECRET, with the same value as the dashboard's");
    case "auth-secret-changed":
      return giveUp(pool, notification, "not sent; AUTH_SECRET has changed since the channel was added, so an Admin needs to remove the channel and add it again");
    case "rate-limited": {
      const wait = outcome.retryAfterSeconds ?? 0;
      if (wait > 0) await delayNotifications(pool, notification.destinationId, wait);
      return tryAgain(pool, notification, "HTTP 429", Math.max(notification.retryInSeconds, wait));
    }
    case "unreachable":
      return tryAgain(pool, notification, outcome.reason, notification.retryInSeconds);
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
