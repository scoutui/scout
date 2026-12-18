import webApp from "../../package.json";
import { postToChat } from "./chat-webhook.ts";
import type { PostResult } from "./post-result.ts";

export const DISCORD_WEBHOOKS = "https://discord.com/api/webhooks/";

/** The details of Discord's refusals that a new webhook wouldn't fix: a message it can't read, a forum channel without a thread, and a thread it can't find. */
export const DISCORD_INVALID_MESSAGE = "error 50035";
export const DISCORD_NEEDS_THREAD = "error 220001";
export const DISCORD_UNKNOWN_THREAD = "error 10003";

/** A webhook's URL as any Discord app copies it, with its id, its token and any query. */
const WEBHOOK_URL = /^https:\/\/(?:(?:canary|ptb)\.)?discord(?:app)?\.com\/api\/(?:v\d+\/)?webhooks\/(\d+\/[\w-]+)\/?(\?.*)?$/;

/**
 * The URL to post a message to the Discord webhook in `text`, rebuilt on `https://discord.com/api/webhooks/`, or null
 * when it isn't one. It keeps the URL's `thread_id`, and `wait` makes Discord say when it doesn't take the message.
 */
function discordWebhookUrl(text: string): string | null {
  const [, webhook, query] = WEBHOOK_URL.exec(text) ?? [];
  if (webhook === undefined) return null;
  const thread = new URLSearchParams(query).get("thread_id");
  return `${DISCORD_WEBHOOKS}${webhook}?${new URLSearchParams({ wait: "true", ...(thread ? { thread_id: thread } : {}) })}`;
}

/** Whether `text` is the URL of a Discord webhook. */
export function isDiscordWebhookUrl(text: string): boolean {
  return discordWebhookUrl(text) !== null;
}

/** The error code in Discord's answer, such as `error 10015` for an unknown webhook, or null when it has none. */
function discordErrorCode(body: string): string | null {
  try {
    const { code } = JSON.parse(body);
    return Number.isInteger(code) && code > 0 ? `error ${code}` : null;
  } catch {
    return null;
  }
}

/** Posts `message` to a Discord webhook and says how it went, as `postToChat` does. */
export async function postToDiscord(url: string, message: object): Promise<PostResult> {
  const webhook = discordWebhookUrl(url);
  if (webhook === null) return { result: "not-allowed", reason: "the stored URL isn't a Discord webhook" };
  return postToChat(webhook, message, { headers: { "user-agent": `DiscordBot (https://scoutui.dev, ${webApp.version})` }, errorCode: discordErrorCode });
}
