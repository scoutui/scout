import type { DestinationType } from "@/lib/notification-kinds";
import type { PostResult } from "@/lib/post-result";
import { isWebhookUrl } from "@/lib/signed-webhook";
import { isSlackWebhookUrl } from "@/lib/slack-webhook";

type Failure = Exclude<PostResult, { result: "sent" }>;

/** Where a test was sent from: the dialog with a new URL, the dialog with the saved one, or the destination's row. */
export type TestedFrom = "new-url" | "saved-url" | "row";

/** What differs between the types when one is added, edited or tested: which URLs it takes, and what its errors say. */
type TypeRules = {
  isUrl: (text: string) => boolean;
  noUrl: string;
  wrongUrl: string;
  removed: string;
  /** The error for a URL `name` already has. */
  urlTaken: (name: string) => string;
  /** The error for a saved URL or signing secret that can't be decrypted. */
  unreadable: Record<"dialog" | "row", string>;
  testFailed: (failure: Failure, from: TestedFrom) => string;
};

const SLACK_REFUSED: Record<TestedFrom, string> = {
  "new-url": "Slack refused the test message. Create a new webhook and paste its URL.",
  "saved-url": "Slack refused the test message. Replace the webhook with a new one.",
  row: "Slack refused the test message. Edit the channel and replace the webhook.",
};

export const DESTINATION_RULES: Record<DestinationType, TypeRules> = {
  slack: {
    isUrl: isSlackWebhookUrl,
    noUrl: "Enter a webhook URL.",
    wrongUrl: "Enter a URL that starts with https://hooks.slack.com/services/",
    removed: "This channel has been removed.",
    urlTaken: (name) => `This webhook is already added as ${name}. Edit that channel instead.`,
    unreadable: {
      dialog: "Couldn't read the saved webhook. Replace it.",
      row: "Couldn't read the webhook URL. Edit the channel and replace it.",
    },
    testFailed: (failure, from) => {
      if (failure.result === "no-answer" || (failure.result === "answered" && failure.retry)) return "Couldn't reach Slack. Try again.";
      if (failure.result === "answered" && failure.status === 400) return "Slack couldn't read the test message. The problem is in Scout, not your webhook.";
      return SLACK_REFUSED[from];
    },
  },
  webhook: {
    isUrl: isWebhookUrl,
    noUrl: "Enter a URL.",
    wrongUrl: "Enter a URL that starts with https:// or http://",
    removed: "This webhook has been removed.",
    urlTaken: (name) => `This URL is already added as ${name}. Edit that webhook instead.`,
    unreadable: {
      dialog: "Couldn't read the saved URL and signing secret. Replace both.",
      row: "Couldn't read the URL and signing secret. Edit the webhook and replace both.",
    },
    testFailed: (failure) => {
      switch (failure.result) {
        case "answered":
          return `The webhook answered HTTP ${failure.status} instead of 2xx.`;
        case "no-answer":
          return "Couldn't reach the webhook. Check the URL and try again.";
        case "not-allowed":
          return "Scout can't send to this address. Use a different URL.";
      }
    },
  },
};
