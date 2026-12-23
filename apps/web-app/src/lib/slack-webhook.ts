import { postToChat } from "./chat-webhook.ts";
import type { PostResult } from "./post-result.ts";

export const SLACK_WEBHOOKS = "https://hooks.slack.com/services/";

/** The Slack incoming webhook URL in `text`, rebuilt on `https://hooks.slack.com/services/`, or null when it isn't one. */
function slackWebhookUrl(text: string): string | null {
  const url = URL.parse(text);
  const valid = url !== null && url.protocol === "https:" && url.host === "hooks.slack.com" && url.username === "" && url.password === ""
    && /^\/services\/./.test(url.pathname);
  return valid ? SLACK_WEBHOOKS + url.pathname.slice("/services/".length) : null;
}

/** Whether `text` is the URL of a Slack incoming webhook. */
export function isSlackWebhookUrl(text: string): boolean {
  return slackWebhookUrl(text) !== null;
}

/** The error code in Slack's answer, such as `invalid_blocks`, or null when it isn't one. */
function slackErrorCode(body: string): string | null {
  return /^[a-z_]{1,64}$/.test(body) ? body : null;
}

/** Posts `message` to a Slack webhook and says how it went, as `postToChat` does. */
export async function postToSlack(url: string, message: object): Promise<PostResult> {
  const webhook = slackWebhookUrl(url);
  if (webhook === null) return { result: "not-allowed", reason: "the stored URL isn't a Slack webhook" };
  return postToChat(webhook, message, { errorCode: slackErrorCode });
}
