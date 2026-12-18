import { request as httpRequest, type IncomingMessage } from "node:http";
import { request as httpsRequest } from "node:https";
import { BlockList } from "node:net";
import { type RequestFilteringAgentFilter, useAgent as filteringAgent } from "request-filtering-agent";
import { Webhook } from "standardwebhooks";
import { type PostResult, retryAfterSeconds } from "./post-result.ts";
import { errorClass } from "./scan-jobs.ts";

const SEND_TIMEOUT_MS = 15_000;
const GONE = 410;

/** Cloud metadata and platform services outside the link-local ranges: AWS, Google Cloud and Oracle Cloud over IPv6, then Alibaba Cloud and Azure. */
const metadataServices = new BlockList();
for (const address of ["fd00:ec2::254", "fd20:ce::254", "fd00:c1::a9fe:a9fe"]) metadataServices.addAddress(address, "ipv6");
for (const address of ["100.100.100.200", "168.63.129.16"]) metadataServices.addAddress(address, "ipv4");

class AddressNotAllowedError extends Error {}

const allowAddress: RequestFilteringAgentFilter = (address, { family, range }) => {
  if (range === "linkLocal" || range === "unspecified" || metadataServices.check(address, family === 4 ? "ipv4" : "ipv6")) {
    throw new AddressNotAllowedError();
  }
  return true;
};

/** Whether `text` is a URL a webhook can have: any `https:` or `http:` one. */
export function isWebhookUrl(text: string): boolean {
  const url = URL.parse(text);
  return url !== null && (url.protocol === "https:" || url.protocol === "http:");
}

/** What kept a request from getting an answer, as a name that's safe to log: `TimeoutError`, or a code such as `ECONNREFUSED`. */
function noAnswerError(error: unknown): string {
  const { cause, code } = error as { cause?: unknown; code?: unknown };
  if (cause instanceof Error) return cause.name;
  return typeof code === "string" ? code : errorClass(error);
}

function post(url: string, headers: Record<string, string>, body: string): Promise<IncomingMessage> {
  return new Promise((resolve, reject) => {
    const request = url.startsWith("https:") ? httpsRequest : httpRequest;
    request(url, {
      method: "POST",
      headers: { ...headers, "content-length": Buffer.byteLength(body) },
      agent: filteringAgent(url, { allowPrivateIPAddress: true, allowMetaIPAddress: true, filter: allowAddress }),
      signal: AbortSignal.timeout(SEND_TIMEOUT_MS),
    }, resolve).on("error", reject).end(body);
  });
}

/**
 * Posts `payload` to `url`, signed with `secret` as Standard Webhooks describes, and says how it went. `id` is the
 * message's own, the same each time it's tried. Gives up after 15 seconds, never follows a redirect, and posts nothing
 * to a link-local address or a cloud metadata service. Every failure can be tried again except HTTP 410.
 */
export async function postToWebhook({ url, secret }: { url: string; secret: string }, id: string, payload: object): Promise<PostResult> {
  const body = JSON.stringify(payload);
  const sentAt = new Date();
  let response: IncomingMessage;
  try {
    response = await post(new URL(url).href, {
      "content-type": "application/json",
      "user-agent": "Scout",
      "webhook-id": id,
      "webhook-timestamp": String(Math.floor(sentAt.getTime() / 1000)),
      "webhook-signature": new Webhook(secret).sign(id, sentAt, body),
    }, body);
  } catch (error) {
    if (error instanceof AddressNotAllowedError) return { result: "not-allowed", reason: "the address is link-local or a cloud metadata service" };
    return { result: "no-answer", error: noAnswerError(error) };
  }
  response.on("error", () => {}).destroy();
  const status = response.statusCode ?? 0;
  if (status >= 200 && status < 300) return { result: "sent" };
  return { result: "answered", status, retry: status !== GONE, retryAfterSeconds: retryAfterSeconds(response.headers["retry-after"]), detail: null };
}
