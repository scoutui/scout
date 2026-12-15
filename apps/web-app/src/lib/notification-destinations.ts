import { and, asc, eq, inArray, ne, notInArray, or, sql } from "drizzle-orm";
import { getDb, schema } from "@/db/client";
import { NOTIFICATION_MESSAGES, type NotificationMessage } from "@/lib/notification-messages";
import type { DestinationType } from "@/lib/notifications";

const { notificationDestinations, notificationDestinationRepos, notifications, repos, scans } = schema;

export const NAME_TAKEN = "Another channel has this name. Enter a different one.";

/** What a destination of any type gets: the messages, about every repo or, with `allRepos` false, only `repoIds`. */
export type DestinationSettings = { name: string; messages: NotificationMessage[]; allRepos: boolean; repoIds: string[] };

/**
 * A destination as Settings lists it, with its messages in the order `NOTIFICATION_MESSAGES` gives and its chosen repos
 * sorted. `failedAt` is when a message was given up, and null again once a later one is sent.
 */
export type Destination = DestinationSettings & { id: string; lastSentAt: string | null; failedAt: string | null };

/** The error to show under each field of a destination that wasn't saved, or null for a field without one. */
export type DestinationFieldErrors = { name: string | null; url: string | null; messages: string | null; repos: string | null };

type Transaction = Parameters<Parameters<ReturnType<typeof getDb>["transaction"]>[0]>[0];

/** Every destination, in the order they were added. */
export async function listDestinations(): Promise<Destination[]> {
  const { id, name, messages, allRepos, lastSentAt, failedAt, createdAt } = notificationDestinations;
  const repoIds = sql<string[]>`ARRAY(SELECT ${notificationDestinationRepos.repoId} FROM ${notificationDestinationRepos}
    WHERE ${notificationDestinationRepos.destinationId} = ${id} ORDER BY ${notificationDestinationRepos.repoId})`;
  const rows = await getDb()
    .select({ id, name, messages, allRepos, repoIds, lastSentAt, failedAt })
    .from(notificationDestinations)
    .orderBy(asc(createdAt), asc(id));
  return rows.map((row) => ({ ...row, lastSentAt: row.lastSentAt?.toISOString() ?? null, failedAt: row.failedAt?.toISOString() ?? null }));
}

async function nameError(name: string, editing: string | null): Promise<string | null> {
  if (name === "") return "Enter a name.";
  const sameName = eq(notificationDestinations.name, name);
  const taken = await getDb().$count(notificationDestinations, editing === null ? sameName : and(sameName, ne(notificationDestinations.id, editing)));
  return taken > 0 ? NAME_TAKEN : null;
}

/**
 * `input` as it's stored, with the error for each of its fields or null: the name trimmed, the messages in their order,
 * and with only selected repos, those of them that still exist. The destination `editing` doesn't take its own name.
 */
export async function checkSettings(
  input: DestinationSettings, editing: string | null,
): Promise<{ settings: DestinationSettings; errors: Omit<DestinationFieldErrors, "url"> }> {
  const name = input.name.trim();
  const messages = NOTIFICATION_MESSAGES.filter((message) => input.messages.includes(message));
  const repoIds = input.allRepos || input.repoIds.length === 0 ? [] : (await getDb()
    .select({ repoId: repos.repoId })
    .from(repos)
    .where(inArray(repos.repoId, input.repoIds))
    .orderBy(asc(repos.repoId))).map(({ repoId }) => repoId);
  return {
    settings: { name, messages, allRepos: input.allRepos, repoIds },
    errors: {
      name: await nameError(name, editing),
      messages: messages.length === 0 ? "Tick at least one message." : null,
      repos: !input.allRepos && repoIds.length === 0 ? "Tick at least one repo." : null,
    },
  };
}

/** Stores the destination `id`'s chosen repos in place of those it had, leaving out any repo deleted since they were checked. */
async function replaceRepos(tx: Transaction, id: string, repoIds: string[]): Promise<void> {
  await tx.delete(notificationDestinationRepos).where(eq(notificationDestinationRepos.destinationId, id));
  if (repoIds.length === 0) return;
  await tx.insert(notificationDestinationRepos).select(
    tx.select({ destinationId: sql<string>`${id}`.as("destination_id"), repoId: repos.repoId }).from(repos).where(inArray(repos.repoId, repoIds)),
  );
}

/**
 * Removes the destination `id`'s queued messages that it no longer gets: those of a message not in `messages`, and
 * unless `allRepos`, those about a scan of a repo not among its stored repos.
 */
async function dropQueued(tx: Transaction, id: string, { messages, allRepos }: Pick<DestinationSettings, "messages" | "allRepos">): Promise<void> {
  const chosen = tx.select({ repoId: notificationDestinationRepos.repoId }).from(notificationDestinationRepos)
    .where(eq(notificationDestinationRepos.destinationId, id));
  const elsewhere = tx.select({ scanId: scans.scanId }).from(scans).where(notInArray(scans.repoId, chosen));
  await tx.delete(notifications).where(and(
    eq(notifications.destinationId, id),
    or(notInArray(notifications.message, messages), allRepos ? undefined : inArray(notifications.scanId, elsewhere)),
  ));
}

/** Stores a new destination and its repos. False, storing nothing, when another destination has its name. */
export async function insertDestination(
  values: { id: string; type: DestinationType; urlEncrypted: string }, { name, messages, allRepos, repoIds }: DestinationSettings,
): Promise<boolean> {
  return getDb().transaction(async (tx) => {
    const { rowCount } = await tx
      .insert(notificationDestinations)
      .values({ ...values, name, messages, allRepos })
      .onConflictDoNothing({ target: notificationDestinations.name });
    if (rowCount !== 1) return false;
    await replaceRepos(tx, values.id, repoIds);
    return true;
  });
}

function isNameTaken(error: unknown): boolean {
  return (error as { cause?: { constraint?: string } }).cause?.constraint === "notification_destinations_name_unique";
}

/**
 * Saves `settings`, and `urlEncrypted` unless it's null, to the destination `id`, with its repos, and removes its queued
 * messages that the settings no longer give it. "gone" when the destination has been removed and "name-taken" when
 * another destination has the name; either stores nothing.
 */
export async function updateDestination(
  id: string, urlEncrypted: string | null, { name, messages, allRepos, repoIds }: DestinationSettings,
): Promise<"saved" | "gone" | "name-taken"> {
  try {
    return await getDb().transaction(async (tx) => {
      const updated = await tx
        .update(notificationDestinations)
        .set({ name, messages, allRepos, ...(urlEncrypted === null ? {} : { urlEncrypted }) })
        .where(eq(notificationDestinations.id, id))
        .returning({ id: notificationDestinations.id });
      if (updated.length === 0) return "gone";
      await replaceRepos(tx, id, repoIds);
      await dropQueued(tx, id, { messages, allRepos });
      return "saved";
    });
  } catch (error) {
    if (isNameTaken(error)) return "name-taken";
    throw error;
  }
}
