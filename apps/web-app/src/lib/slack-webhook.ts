import { errorClass } from "./scan-jobs.ts";

const SEND_TIMEOUT_MS = 5000;

/** `status` is null when the URL isn't a Slack webhook's, so nothing was sent. `reason` is safe to log. */
export type SlackResult =
  | { result: "sent" }
  | { result: "refused"; status: number | null }
  | { result: "rate-limited"; retryAfterSeconds: number | null }
  | { result: "unreachable"; reason: string };

/** Whether `text` is the URL of a Slack incoming webhook. */
export function isSlackWebhookUrl(text: string): boolean {
  const url = URL.parse(text);
  return url !== null && url.protocol === "https:" && url.host === "hooks.slack.com" && url.username === "" && url.password === ""
    && /^\/services\/./.test(url.pathname);
}

function retryAfterSeconds(response: Response): number | null {
  const value = response.headers.get("retry-after") ?? "";
  return /^\d+$/.test(value) ? Number(value) : null;
}

/** Posts `message` to a Slack webhook and says how it went. Gives up after 5 seconds and never follows a redirect. */
export async function postToSlack(url: string, message: object): Promise<SlackResult> {
  if (!isSlackWebhookUrl(url)) return { result: "refused", status: null };
  let response: Response;
  try {
    response = await fetch(url, {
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
