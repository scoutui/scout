import { and, asc, eq, inArray, ne, sql } from "drizzle-orm";
import { getDb, schema } from "@/db/client";
import { NOTIFICATION_MESSAGES, type DestinationType, type NotificationMessage } from "@/lib/notification-kinds";
import { authSecret, readSecret } from "@/lib/secret-encryption";

const { notificationDestinations, notificationDestinationRepos, repos } = schema;

export const NAME_TAKEN = "This name is taken. Enter a different one.";

/** What a destination of any type gets: the messages, about every repo or, with `allRepos` false, only `repoIds`. */
export type DestinationSettings = { name: string; messages: NotificationMessage[]; allRepos: boolean; repoIds: string[] };

/**
 * A destination as Settings lists it, with its messages in the order `NOTIFICATION_MESSAGES` gives and its chosen repos
 * sorted. `origin` is the start of a webhook's URL, up to its path, and null for a channel or a URL that can't be read.
 * `failedAt` is when a message was given up, and null again once a later one is sent; `failureReason` is why, or
 * null when that isn't known.
 */
export type Destination = DestinationSettings & {
  id: string; type: DestinationType; origin: string | null; lastSentAt: string | null; failedAt: string | null; failureReason: string | null;
};

/** A destination's URL and signing secret, encrypted. Only a webhook has a secret. */
export type StoredConnection = { urlEncrypted: string; secretEncrypted: string | null };

/** The error to show under each field of a destination that wasn't saved, or null for a field without one. */
export type DestinationFieldErrors = { name: string | null; url: string | null; messages: string | null; repos: string | null };

type Transaction = Parameters<Parameters<ReturnType<typeof getDb>["transaction"]>[0]>[0];

/** Every destination, those whose last message couldn't be sent first, each in the order they were added. */
export async function listDestinations(): Promise<Destination[]> {
  const { id, type, name, messages, allRepos, urlEncrypted, lastSentAt, failedAt, failureReason, createdAt } = notificationDestinations;
  const repoIds = sql<string[]>`ARRAY(SELECT ${notificationDestinationRepos.repoId} FROM ${notificationDestinationRepos}
    WHERE ${notificationDestinationRepos.destinationId} = ${id} ORDER BY ${notificationDestinationRepos.repoId})`;
  const rows = await getDb()
    .select({ id, type, name, messages, allRepos, repoIds, urlEncrypted, lastSentAt, failedAt, failureReason })
    .from(notificationDestinations)
    .orderBy(sql`${failedAt} IS NULL`, asc(createdAt), asc(id));
  return rows.map(({ urlEncrypted: url, ...row }) => ({
    ...row,
    origin: row.type === "webhook" ? URL.parse(readSecret(url, authSecret()) ?? "")?.origin ?? null : null,
    lastSentAt: row.lastSentAt?.toISOString() ?? null,
    failedAt: row.failedAt?.toISOString() ?? null,
  }));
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

/** Stores a new destination and its repos. False, storing nothing, when another destination has its name. */
export async function insertDestination(
  values: { id: string; type: DestinationType } & StoredConnection, { name, messages, allRepos, repoIds }: DestinationSettings,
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
 * Saves `settings` and the parts of its connection in `connection` to the destination with that `id` and `type`,
 * with its repos. "gone" when it has been removed and "name-taken" when another destination has the name; either stores nothing.
 */
export async function updateDestination(
  { id, type }: { id: string; type: DestinationType }, connection: Partial<StoredConnection>, { name, messages, allRepos, repoIds }: DestinationSettings,
): Promise<"saved" | "gone" | "name-taken"> {
  try {
    return await getDb().transaction(async (tx) => {
      const updated = await tx
        .update(notificationDestinations)
        .set({ name, messages, allRepos, ...connection })
        .where(and(eq(notificationDestinations.id, id), eq(notificationDestinations.type, type)))
        .returning({ id: notificationDestinations.id });
      if (updated.length === 0) return "gone";
      await replaceRepos(tx, id, repoIds);
      return "saved";
    });
  } catch (error) {
    if (isNameTaken(error)) return "name-taken";
    throw error;
  }
}
