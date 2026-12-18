import dns from "node:dns";
import { syncBuiltinESMExports } from "node:module";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { postToWebhook } from "@/lib/signed-webhook";
import { newSigningSecret } from "@/lib/signing-secret";
import { startWebhook } from "../helpers/webhook";

describe("postToWebhook", () => {
  let webhook: Awaited<ReturnType<typeof startWebhook>>;
  beforeEach(async () => { webhook = await startWebhook(); });
  afterEach(() => webhook.close());
  const post = (host: string) => {
    const url = new URL("/hooks/scout", webhook.origin);
    url.hostname = host;
    return postToWebhook({ url: url.href, secret: newSigningSecret() }, "msg_1", {});
  };

  it.each([
    ["a private address", "127.0.0.1"],
    ["a hostname for one", "localhost"],
  ])("posts to %s", async (_name, host) => {
    expect(await post(host)).toEqual({ result: "sent" });
    expect(webhook.requests.map(({ path }) => path)).toEqual(["/hooks/scout"]);
  });

  it.each([
    ["a link-local address", "169.254.169.254"],
    ["one written as IPv6", "[::ffff:169.254.169.254]"],
    ["an IPv6 link-local address", "[fe80::1]"],
    ["the unspecified address", "0.0.0.0"],
    ["AWS's metadata service over IPv6", "[fd00:ec2::254]"],
    ["Google Cloud's metadata service over IPv6", "[fd20:ce::254]"],
    ["Oracle Cloud's metadata service over IPv6", "[fd00:c1::a9fe:a9fe]"],
    ["Alibaba Cloud's metadata service", "100.100.100.200"],
    ["Alibaba Cloud's metadata service written as IPv6", "[::ffff:100.100.100.200]"],
    ["Azure's platform services", "168.63.129.16"],
    ["Azure's platform services written as IPv6", "[::ffff:168.63.129.16]"],
  ])("posts nothing to %s", async (_name, host) => {
    expect(await post(host)).toMatchObject({ result: "not-allowed" });
    expect(webhook.requests).toEqual([]);
  });

  it("posts nothing to a hostname that resolves to one of them", async () => {
    vi.spyOn(dns, "lookup").mockImplementation(((_host: string, _options: object, done: (error: null, addresses: object[]) => void) => {
      done(null, [{ address: "169.254.169.254", family: 4 }]);
    }) as typeof dns.lookup);
    syncBuiltinESMExports();
    try {
      expect(await post("tracker.acme.example")).toMatchObject({ result: "not-allowed" });
      expect(dns.lookup).toHaveBeenCalledOnce();
    } finally {
      vi.restoreAllMocks();
      syncBuiltinESMExports();
    }
  });
});
