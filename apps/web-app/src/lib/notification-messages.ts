import type { FinishedMigrations } from "@/lib/finished-migrations";
import type { NewDeprecatedUses } from "@/lib/new-deprecated-uses";

/** The messages a notification destination can get. */
export const NOTIFICATION_MESSAGES = ["new-deprecated-uses", "finished-migrations"] as const;

export type NotificationMessage = (typeof NOTIFICATION_MESSAGES)[number];

/** Each message's name, as people read it. */
export const NOTIFICATION_MESSAGE_NAMES: Record<NotificationMessage, string> = {
  "new-deprecated-uses": "New deprecated uses",
  "finished-migrations": "Finished migrations",
};

/** What a message says about a scan, which each destination type writes in its own form. */
export type NotificationReport =
  | { message: "new-deprecated-uses"; uses: NewDeprecatedUses; files: ReadonlyMap<string, string[]> }
  | { message: "finished-migrations"; migrations: FinishedMigrations };
