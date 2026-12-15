import { errorClass } from "./scan-jobs.ts";

const SEND_TIMEOUT_MS = 5000;
const SLACK_WEBHOOKS = "https://hooks.slack.com/services/";

/** `status` is null when the URL isn't a Slack webhook's, so nothing was sent. `reason` is safe to log. */
export type SlackResult =
  | { result: "sent" }
  | { result: "refused"; status: number | null }
  | { result: "rate-limited"; retryAfterSeconds: number | null }
  | { result: "unreachable"; reason: string };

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

function retryAfterSeconds(response: Response): number | null {
  const value = response.headers.get("retry-after") ?? "";
  return /^\d+$/.test(value) ? Number(value) : null;
}

/** Posts `message` to a Slack webhook and says how it went. Gives up after 5 seconds and never follows a redirect. */
export async function postToSlack(url: string, message: object): Promise<SlackResult> {
  const webhook = slackWebhookUrl(url);
  if (webhook === null) return { result: "refused", status: null };
  let response: Response;
  try {
    response = await fetch(webhook, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(message),
      redirect: "manual",
      signal: AbortSignal.timeout(SEND_TIMEOUT_MS),
    });
  } catch (error) {
    return { result: "unreachable", reason: errorClass(error) };
  }
  response.body?.cancel().catch(() => {});
  const { status } = response;
  if (response.ok) return { result: "sent" };
  if (status === 429) return { result: "rate-limited", retryAfterSeconds: retryAfterSeconds(response) };
  if (status === 408 || status >= 500) return { result: "unreachable", reason: `HTTP ${status}` };
  return { result: "refused", status };
}
