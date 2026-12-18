import { createServer, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { vi } from "vitest";

export type Answer = (response: ServerResponse) => void;
type SlackMessage = { text: string; blocks: { type: string; text?: { text: string }; elements?: { text: string }[] }[] };

export const answer = (status: number, headers: Record<string, string> = {}, body = ""): Answer => response => { response.writeHead(status, headers).end(body); };
export const neverAnswer: Answer = () => {};

/** A local server standing in for the chat app at `appOrigin`. It gives `answers` in turn, then accepts everything. */
async function startChatApp<Message>(appOrigin: string) {
  const requests: { path: string | undefined; message: Message }[] = [];
  const userAgents: (string | undefined)[] = [];
  const answers: Answer[] = [];
  const server = createServer(async (request, response) => {
    let body = "";
    for await (const chunk of request) body += chunk;
    requests.push({ path: request.url, message: body ? JSON.parse(body) : null });
    userAgents.push(request.headers["user-agent"]);
    (answers.shift() ?? answer(200))(response);
  });
  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const realFetch = globalThis.fetch;
  vi.stubGlobal("fetch", (url: string, init?: RequestInit) => realFetch(url.replace(appOrigin, origin), init));
  return { requests, userAgents, answers, close: () => { server.closeAllConnections(); server.close(); } };
}

export const startSlack = () => startChatApp<SlackMessage>("https://hooks.slack.com");
export const startDiscord = () => startChatApp<object>("https://discord.com");
