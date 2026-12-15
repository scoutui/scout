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

/** The first of `messages` in their order, which a test message is an example of; New deprecated uses when there's none. */
export function testedMessage(messages: readonly NotificationMessage[]): NotificationMessage {
  return NOTIFICATION_MESSAGES.find((message) => messages.includes(message)) ?? "new-deprecated-uses";
}

const exampleScans = { repoId: "acme/web", gitRemote: null, scanId: "after", commit: "b", baselineScanId: "before", baselineCommit: "a" };

/** A report of each message about a made-up scan of acme/web, with no remote to link to. */
export const EXAMPLE_REPORTS: Record<NotificationMessage, NotificationReport> = {
  "new-deprecated-uses": {
    message: "new-deprecated-uses",
    uses: {
      ...exampleScans,
      migrations: [
        {
          recordId: "legacy-button", displayName: "LegacyButton", packageName: "@acme/ui-legacy", uses: 18, rise: 2, topComponentId: "legacy-button",
          status: { status: "superseded", by: { packageName: "@acme/ui", exportName: "Button" } },
        },
        {
          recordId: "legacy-tooltip", displayName: "LegacyTooltip", packageName: "@acme/ui-legacy", uses: 1, rise: 1, topComponentId: "legacy-tooltip",
          status: { status: "retired", reason: "Show the text instead" },
        },
      ],
    },
    files: new Map([["legacy-button", ["src/checkout/Pay.tsx", "src/settings/Edit.tsx"]], ["legacy-tooltip", ["src/table/Row.tsx"]]]),
  },
  "finished-migrations": {
    message: "finished-migrations",
    migrations: {
      ...exampleScans,
      migrations: [
        {
          recordId: "legacy-button", displayName: "LegacyButton", packageName: "@acme/ui-legacy", usesBefore: 4,
          status: { status: "superseded", by: { packageName: "@acme/ui", exportName: "Button" } },
        },
        {
          recordId: "legacy-tooltip", displayName: "LegacyTooltip", packageName: "@acme/ui-legacy", usesBefore: 1,
          status: { status: "retired", reason: "Show the text instead" },
        },
      ],
    },
  },
};
