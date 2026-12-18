import { type PostResult, retryAfterSeconds } from "./post-result.ts";
import { errorClass } from "./scan-jobs.ts";

const SEND_TIMEOUT_MS = 5000;

/**
 * Posts `message` to the chat app's webhook at `url` and says how it went, with the code `errorCode` finds in a refusal
 * as its detail. Gives up after 5 seconds and never follows a redirect. Only HTTP 408, 429 and server errors can be
 * tried again.
 */
export async function postToChat(
  url: string, message: object, { headers, errorCode }: { headers?: Record<string, string>; errorCode: (body: string) => string | null },
): Promise<PostResult> {
  let response: Response;
  try {
    response = await fetch(url, {
      method: "POST",
      headers: { ...headers, "content-type": "application/json" },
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
    detail: errorCode(await response.text().catch(() => "")),
  };
}
