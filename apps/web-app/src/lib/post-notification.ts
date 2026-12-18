import { createHash } from "node:crypto";
import { discordMessage, discordTestMessage } from "@/lib/discord-message";
import { postToDiscord } from "@/lib/discord-webhook";
import type { DestinationType } from "@/lib/notification-kinds";
import type { NotificationReport } from "@/lib/notification-messages";
import type { PostResult } from "@/lib/post-result";
import { postToWebhook } from "@/lib/signed-webhook";
import { slackMessage, slackTestMessage } from "@/lib/slack-message";
import { postToSlack } from "@/lib/slack-webhook";
import { webhookPayload } from "@/lib/webhook-payload";

/** Where a destination's messages are posted, and what they're signed with. */
export type Endpoint = { type: "slack" | "discord"; url: string } | { type: "webhook"; url: string; secret: string };

/** A message to post. `id` is the same each time it's tried, and `at` is when what it reports happened. */
export type Delivery = { id: string; at: Date; report: NotificationReport; test: boolean; dashboardUrl: string | null };

/** The endpoint of a destination of `type`, or null when its URL or the signing secret it needs is missing. */
export function endpointOf(type: DestinationType, url: string | null, secret: string | null): Endpoint | null {
  if (url === null) return null;
  if (type !== "webhook") return { type, url };
  return secret === null ? null : { type, url, secret };
}

/** The id of the message about a scan to one destination. */
export function deliveryId({ destinationId, scanId, message }: { destinationId: string; scanId: string; message: string }): string {
  return `msg_${createHash("sha256").update(JSON.stringify([destinationId, scanId, message])).digest("hex").slice(0, 32)}`;
}

/** Writes a message in its destination type's own form, posts it and says how it went. */
export function postNotification(endpoint: Endpoint, { id, report, ...delivery }: Delivery): Promise<PostResult> {
  switch (endpoint.type) {
    case "slack":
      return postToSlack(endpoint.url, delivery.test ? slackTestMessage(report) : slackMessage(report, delivery.dashboardUrl));
    case "discord":
      return postToDiscord(endpoint.url, delivery.test ? discordTestMessage(report) : discordMessage(report, delivery.dashboardUrl));
    case "webhook":
      return postToWebhook(endpoint, id, webhookPayload(report, delivery));
  }
}
