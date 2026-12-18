import { type PostResult, retryAfterSeconds } from "./post-result.ts";
import { errorClass } from "./scan-jobs.ts";

const SEND_TIMEOUT_MS = 5000;
const SLACK_WEBHOOKS = "https://hooks.slack.com/services/";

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
async function slackErrorCode(response: Response): Promise<string | null> {
  const text = await response.text().catch(() => "");
  return /^[a-z_]{1,64}$/.test(text) ? text : null;
}

/**
 * Posts `message` to a Slack webhook and says how it went. Gives up after 5 seconds and never follows a redirect. Only
 * HTTP 408, 429 and server errors can be tried again.
 */
export async function postToSlack(url: string, message: object): Promise<PostResult> {
  const webhook = slackWebhookUrl(url);
  if (webhook === null) return { result: "not-allowed", reason: "the stored URL isn't a Slack webhook" };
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
    return { result: "no-answer", error: errorClass(error) };
  }
  const { status } = response;
  if (response.ok) {
    response.body?.cancel().catch(() => {});
    return { result: "sent" };
  }
  return {
    result: "answered",
    status,
    retry: status === 408 || status === 429 || status >= 500,
    retryAfterSeconds: retryAfterSeconds(response.headers.get("retry-after")),
    detail: await slackErrorCode(response),
  };
}
