import { eq } from "drizzle-orm";
import { ulid } from "ulid";
import { getDb, schema } from "@/db/client";
import {
  checkSettings, type DestinationFieldErrors, type DestinationSettings, insertDestination, NAME_TAKEN, updateDestination,
} from "@/lib/notification-destinations";
import type { NotificationMessage } from "@/lib/notification-kinds";
import { EXAMPLE_REPORTS, testedMessage } from "@/lib/notification-messages";
import { decryptSecret, encryptSecret } from "@/lib/secret-encryption";
import { slackMessage } from "@/lib/slack-message";
import { isSlackWebhookUrl, postToSlack } from "@/lib/slack-webhook";

const { notificationDestinations } = schema;

const SLACK_UNREACHABLE = "Couldn't reach Slack. Try again.";
const URL_UNREADABLE = "Couldn't read the webhook URL. Edit the channel and replace it.";
const CHANNEL_REMOVED = "This channel has been removed.";

/** A channel to add: its webhook URL and its settings. */
export type NewSlackChannel = DestinationSettings & { url: string };
/** A channel's new settings, and its new webhook URL, or null to keep the saved one. */
export type SlackChannelChange = DestinationSettings & { id: string; url: string | null };

export type CreateSlackChannelResult = { ok: true; id: string } | { ok: false; fieldErrors: DestinationFieldErrors };
export type UpdateSlackChannelResult = { ok: true } | { ok: false; fieldErrors: DestinationFieldErrors } | { ok: false; error: string };
export type TestSlackWebhookResult = { ok: true } | { ok: false; urlError: string } | { ok: false; error: string };
export type SlackChannelResult = { ok: true } | { ok: false; error: string };

function authSecret(): string {
  const { AUTH_SECRET: secret } = process.env;
  if (!secret) throw new Error("AUTH_SECRET is not set");
  return secret;
}

function urlError(url: string): string | null {
  if (url === "") return "Enter a webhook URL.";
  return isSlackWebhookUrl(url) ? null : "Enter a URL that starts with https://hooks.slack.com/services/";
}

function decryptUrl(urlEncrypted: string, secret: string): string | null {
  try {
    return decryptSecret(urlEncrypted, secret);
  } catch {
    return null;
  }
}

/**
 * The error for a webhook URL a channel other than `editing` already has, or null. Channels whose URL can't be read
 * are skipped.
 */
async function urlTaken(url: string, secret: string, editing: string | null): Promise<string | null> {
  const { id, name, urlEncrypted } = notificationDestinations;
  const rows = await getDb().select({ id, name, urlEncrypted }).from(notificationDestinations);
  const taken = rows.find((row) => row.id !== editing && decryptUrl(row.urlEncrypted, secret) === url);
  return taken ? `This webhook is already added as ${taken.name}. Edit that channel instead.` : null;
}

/** The example of `message`, with made-up data and no links, under a line saying it's a test. */
function testMessage(message: NotificationMessage) {
  const { blocks, ...example } = slackMessage(EXAMPLE_REPORTS[message], null);
  const heading = { type: "context", elements: [{ type: "mrkdwn", text: "Test message with example data" }] };
  return { ...example, text: "Test message from Scout", blocks: [heading, ...blocks] };
}

/** The webhook URL and messages of the channel `id`, with a null URL when it can't be read; null when there's no such channel. */
async function savedChannel(id: string, secret: string): Promise<{ url: string | null; messages: NotificationMessage[] } | null> {
  const { urlEncrypted, messages } = notificationDestinations;
  const [channel] = await getDb().select({ urlEncrypted, messages }).from(notificationDestinations).where(eq(notificationDestinations.id, id));
  return channel ? { url: decryptUrl(channel.urlEncrypted, secret), messages: channel.messages } : null;
}

/**
 * Posts the example of the first of `messages` to the webhook `url`, and returns the error to show under a URL field if
 * Slack doesn't take it: `refused` when Slack refuses it.
 */
async function postTest(url: string, messages: NotificationMessage[], refused: string): Promise<string | null> {
  const { result } = await postToSlack(url, testMessage(testedMessage(messages)));
  if (result === "sent") return null;
  return result === "refused" ? refused : SLACK_UNREACHABLE;
}

/**
 * Posts the example of the first of `messages`, as the channel dialog's Send test does: to `url`, checked as saving the
 * channel `channelId` (or a new one, when null) checks it, or with a null `url` to the channel's saved webhook, failing
 * with `error` when the channel has been removed. Stores nothing.
 */
export async function testSlackWebhook(input: { url: string | null; messages: NotificationMessage[]; channelId: string | null }): Promise<TestSlackWebhookResult> {
  const secret = authSecret();
  let error: string | null;
  if (input.url === null) {
    const channel = input.channelId === null ? null : await savedChannel(input.channelId, secret);
    if (channel === null) return { ok: false, error: CHANNEL_REMOVED };
    error = channel.url === null
      ? "Couldn't read the saved webhook. Replace it."
      : await postTest(channel.url, input.messages, "Slack refused the test message. Replace the webhook with a new one.");
  } else {
    const url = input.url.trim();
    error = urlError(url) ?? await urlTaken(url, secret, input.channelId)
      ?? await postTest(url, input.messages, "Slack refused the test message. Create a new webhook and paste its URL.");
  }
  return error === null ? { ok: true } : { ok: false, urlError: error };
}

function hasErrors(fieldErrors: DestinationFieldErrors): boolean {
  return Object.values(fieldErrors).some((error) => error !== null);
}

/** Checks every field, including that no other channel has the URL, and stores the channel. Posts nothing to Slack. */
export async function createSlackChannel(input: NewSlackChannel): Promise<CreateSlackChannelResult> {
  const url = input.url.trim();
  const secret = authSecret();
  const { settings, errors } = await checkSettings(input, null);
  const fieldErrors = { ...errors, url: urlError(url) ?? await urlTaken(url, secret, null) };
  if (hasErrors(fieldErrors)) return { ok: false, fieldErrors };
  const id = ulid();
  const added = await insertDestination({ id, type: "slack", urlEncrypted: encryptSecret(url, secret) }, settings);
  return added ? { ok: true, id } : { ok: false, fieldErrors: { url: null, name: NAME_TAKEN, messages: null, repos: null } };
}

/**
 * Checks every field as adding a channel does, without counting the channel's own name or URL as taken, and saves them
 * to the channel. A null `url` keeps the saved webhook. Posts nothing to Slack.
 */
export async function updateSlackChannel(input: SlackChannelChange): Promise<UpdateSlackChannelResult> {
  const url = input.url?.trim() ?? null;
  const secret = authSecret();
  const { settings, errors } = await checkSettings(input, input.id);
  const fieldErrors = { ...errors, url: url === null ? null : urlError(url) ?? await urlTaken(url, secret, input.id) };
  if (hasErrors(fieldErrors)) return { ok: false, fieldErrors };
  const saved = await updateDestination(input.id, url === null ? null : encryptSecret(url, secret), settings);
  if (saved === "gone") return { ok: false, error: CHANNEL_REMOVED };
  return saved === "saved" ? { ok: true } : { ok: false, fieldErrors: { url: null, name: NAME_TAKEN, messages: null, repos: null } };
}

/** Posts the example of the first message the channel `id` gets to it. Stores nothing about how it went. */
export async function testSlackChannel(id: string): Promise<SlackChannelResult> {
  const channel = await savedChannel(id, authSecret());
  if (channel?.url == null) return { ok: false, error: URL_UNREADABLE };
  const { result } = await postToSlack(channel.url, testMessage(testedMessage(channel.messages)));
  if (result === "sent") return { ok: true };
  if (result !== "refused") return { ok: false, error: SLACK_UNREACHABLE };
  return { ok: false, error: "Slack refused the test message. Edit the channel and replace the webhook." };
}

/** Removes the channel `id`, and with it the messages still waiting to be sent there. */
export async function deleteSlackChannel(id: string): Promise<void> {
  await getDb().delete(notificationDestinations).where(eq(notificationDestinations.id, id));
}
