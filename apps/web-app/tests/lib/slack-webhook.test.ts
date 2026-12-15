import { describe, expect, it } from "vitest";
import { isSlackWebhookUrl } from "@/lib/slack-webhook";

describe("isSlackWebhookUrl", () => {
  it.each([
    ["https://hooks.slack.com/services/T000/B000/token", true],
    ["http://hooks.slack.com/services/T000/B000/token", false],
    ["https://hooks.slack.com.acme.example/services/T000/B000/token", false],
    ["https://hooks.slack.com:8443/services/T000/B000/token", false],
    ["https://user@hooks.slack.com/services/T000/B000/token", false],
    ["https://:password@hooks.slack.com/services/T000/B000/token", false],
    ["https://hooks.slack.com/services/", false],
    ["https://hooks.slack.com/workflows/T000/B000/token", false],
    ["https://hooks.slack.com/services/../workflows/T000", false],
    ["hooks.slack.com/services/T000/B000/token", false],
  ])("%s is %s", (url, expected) => {
    expect(isSlackWebhookUrl(url)).toBe(expected);
  });
});
