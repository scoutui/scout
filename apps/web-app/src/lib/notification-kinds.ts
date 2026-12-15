/** The messages a notification destination can get. */
export const NOTIFICATION_MESSAGES = ["new-deprecated-uses", "finished-migrations"] as const;

export type NotificationMessage = (typeof NOTIFICATION_MESSAGES)[number];

/** Each message's name, as people read it. */
export const NOTIFICATION_MESSAGE_NAMES: Record<NotificationMessage, string> = {
  "new-deprecated-uses": "New deprecated uses",
  "finished-migrations": "Finished migrations",
};

/** The kinds of place a notification destination posts to. */
export const DESTINATION_TYPES = ["slack"] as const;

export type DestinationType = (typeof DESTINATION_TYPES)[number];
