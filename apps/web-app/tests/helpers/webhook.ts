import { createServer, type IncomingHttpHeaders } from "node:http";
import type { AddressInfo } from "node:net";
import { Webhook } from "standardwebhooks";
import { type Answer, answer } from "./chat-apps";

/** A local server for a webhook to post to. It gives `answers` in turn, then accepts everything. */
export async function startWebhook() {
  const requests: { path: string | undefined; headers: IncomingHttpHeaders; body: string }[] = [];
  const answers: Answer[] = [];
  const server = createServer(async (request, response) => {
    let body = "";
    for await (const chunk of request) body += chunk;
    requests.push({ path: request.url, headers: request.headers, body });
    (answers.shift() ?? answer(200))(response);
  });
  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  return {
    origin: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
    requests,
    answers,
    /** The payloads sent so far, each checked against its signature. Throws when one wasn't signed with `secret`. */
    verified: (secret: string) => requests.map(({ headers, body }) => new Webhook(secret).verify(body, headers as Record<string, string>)),
    close: () => { server.closeAllConnections(); server.close(); },
  };
}
