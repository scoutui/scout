/**
 * How posting a message to a destination went. `retry` says whether trying the same message again could work, and
 * `retryAfterSeconds` how long the destination asked to wait first. `not-allowed` means nothing was posted, because the
 * stored URL isn't one Scout posts to. `detail`, `error` and `reason` are safe to log.
 */
export type PostResult =
  | { result: "sent" }
  | { result: "answered"; status: number; retry: boolean; retryAfterSeconds: number | null; detail: string | null }
  | { result: "no-answer"; error: string }
  | { result: "not-allowed"; reason: string };

/** Why a message wasn't sent, in the words Settings shows. */
export function failureReason(result: Exclude<PostResult, { result: "sent" }>): string {
  switch (result.result) {
    case "answered":
      return `HTTP ${result.status}`;
    case "no-answer":
      return "No answer";
    case "not-allowed":
      return "Address not allowed";
  }
}

const MAX_RETRY_AFTER_SECONDS = 86_400;

/** The seconds a `retry-after` header asks for, up to a day, or null when it gives none. */
export function retryAfterSeconds(header: string | null | undefined): number | null {
  return header && /^\d+$/.test(header) ? Math.min(Number(header), MAX_RETRY_AFTER_SECONDS) : null;
}
