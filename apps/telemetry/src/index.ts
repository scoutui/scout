import { pingSchema } from "./ping.js";
import { rollUpOldPings, storePing, utcDay } from "./store.js";

const MAX_BODY_LENGTH = 4096;

export default {
  async fetch(request, env) {
    if (new URL(request.url).pathname !== "/v1/ping") {
      return new Response("Not found", { status: 404 });
    }
    if (request.method !== "POST") {
      return new Response("Method not allowed", { status: 405, headers: { Allow: "POST" } });
    }

    const body = await request.text();
    if (body.length > MAX_BODY_LENGTH) {
      return new Response("Ping too large", { status: 413 });
    }
    let json: unknown;
    try {
      json = JSON.parse(body);
    } catch {
      return new Response("Ping is not JSON", { status: 400 });
    }
    const ping = pingSchema.safeParse(json);
    if (!ping.success) {
      return new Response("Ping doesn't match the expected fields", { status: 400 });
    }

    await storePing(env.DB, ping.data, utcDay(Date.now()));
    return new Response(null, { status: 204 });
  },

  async scheduled(controller, env) {
    await rollUpOldPings(env.DB, controller.scheduledTime);
  },
} satisfies ExportedHandler<Cloudflare.Env>;
