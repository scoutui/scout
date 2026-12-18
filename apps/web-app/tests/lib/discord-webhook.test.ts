import { describe, expect, it } from "vitest";
import { isDiscordWebhookUrl } from "@/lib/discord-webhook";

describe("isDiscordWebhookUrl", () => {
  it.each([
    ["https://discord.com/api/webhooks/123/to-ken_1", true],
    ["https://canary.discord.com/api/webhooks/123/token", true],
    ["https://ptb.discord.com/api/webhooks/123/token", true],
    ["https://discordapp.com/api/webhooks/123/token", true],
    ["https://discord.com/api/v10/webhooks/123/token", true],
    ["https://discord.com/api/webhooks/123/token?thread_id=456", true],
    ["http://discord.com/api/webhooks/123/token", false],
    ["https://discord.com.acme.example/api/webhooks/123/token", false],
    ["https://acme.example/https://discord.com/api/webhooks/123/token", false],
    ["https://status.discord.com/api/webhooks/123/token", false],
    ["https://discord.com:8443/api/webhooks/123/token", false],
    ["https://user@discord.com/api/webhooks/123/token", false],
    ["https://discord.com/api/webhooks/123", false],
    ["https://discord.com/api/webhooks/123/token/slack", false],
    ["https://discord.com/api/webhooks/123/token/../../../users", false],
    ["https://discord.com/channels/123/456", false],
  ])("%s is %s", (url, expected) => {
    expect(isDiscordWebhookUrl(url)).toBe(expected);
  });
});
