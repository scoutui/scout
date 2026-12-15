import { asc, eq } from "drizzle-orm";
import { ulid } from "ulid";
import { getDb, schema } from "@/db/client";
import { decryptSecret, encryptSecret } from "@/lib/secret-encryption";
import { newDeprecatedUsesMessage } from "@/lib/slack-message";
import { isSlackWebhookUrl, postToSlack } from "@/lib/slack-webhook";

const { notificationDestinations } = schema;

const NAME_TAKEN = "Another channel has this name. Enter a different one.";
const SLACK_UNREACHABLE = "Couldn't reach Slack. Try again.";
const URL_UNREADABLE = "Couldn't read the webhook URL. Remove the channel and add it again.";

/** A Slack channel Scout posts to. `failedAt` is when a message was given up, and null again once a later one is sent. */
export type SlackChannel = { id: string; name: string; lastSentAt: string | null; failedAt: string | null };

/** Every Slack channel, in the order they were added. */
export async function listSlackChannels(): Promise<SlackChannel[]> {
  const { id, name, lastSentAt, failedAt, createdAt } = notificationDestinations;
  const rows = await getDb().select({ id, name, lastSentAt, failedAt }).from(notificationDestinations).orderBy(asc(createdAt), asc(id));
  return rows.map((row) => ({ ...row, lastSentAt: row.lastSentAt?.toISOString() ?? null, failedAt: row.failedAt?.toISOString() ?? null }));
}

/** The error to show under each field of a channel that wasn't added, or null for a field without one. */
export type SlackChannelFieldErrors = { url: string | null; name: string | null };
export type CreateSlackChannelResult = { ok: true; id: string } | { ok: false; fieldErrors: SlackChannelFieldErrors };
export type TestSlackWebhookResult = { ok: true } | { ok: false; urlError: string };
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

/** The error for a webhook URL another channel already has, or null. Channels whose URL can't be read are skipped. */
async function urlTaken(url: string, secret: string): Promise<string | null> {
  const { name, urlEncrypted } = notificationDestinations;
  const rows = await getDb().select({ name, urlEncrypted }).from(notificationDestinations);
  const taken = rows.find((row) => decryptUrl(row.urlEncrypted, secret) === url);
  return taken ? `This webhook is already added as ${taken.name}.` : null;
}

async function nameError(name: string): Promise<string | null> {
  if (name === "") return "Enter a name.";
  const taken = await getDb().$count(notificationDestinations, eq(notificationDestinations.name, name));
  return taken > 0 ? NAME_TAKEN : null;
}

/** The message about new deprecated uses, with made-up data and no links, under a line saying it's a test. */
function testMessage() {
  const { blocks, ...message } = newDeprecatedUsesMessage({
    repoId: "acme/web", gitRemote: null, scanId: "after", commit: "b", baselineScanId: "before", baselineCommit: "a",
    components: [
      {
        componentId: "legacy-button", displayName: "LegacyButton", packageName: "@acme/ui-legacy", uses: 18, rise: 2,
        status: { status: "superseded", by: { packageName: "@acme/ui", exportName: "Button" } },
      },
      {
        componentId: "legacy-tooltip", displayName: "LegacyTooltip", packageName: "@acme/ui-legacy", uses: 1, rise: 1,
        status: { status: "retired", reason: "Show the text instead" },
      },
    ],
  }, new Map([["legacy-button", ["src/checkout/Pay.tsx", "src/settings/Edit.tsx"]], ["legacy-tooltip", ["src/table/Row.tsx"]]]), null);
  const heading = { type: "context", elements: [{ type: "mrkdwn", text: "Test message with example data" }] };
  return { ...message, text: "Test message from Scout", blocks: [heading, ...blocks] };
}

/** Posts the test message to the webhook `url`, and returns the error to show under the URL field if Slack doesn't take it. */
async function postTest(url: string): Promise<string | null> {
  const { result } = await postToSlack(url, testMessage());
  if (result === "sent") return null;
  return result === "refused" ? "Slack refused the test message. Create a new webhook and paste its URL." : SLACK_UNREACHABLE;
}

/** Checks the webhook `url` as adding a channel does, then posts the test message to it. Stores nothing. */
export async function testSlackWebhook(input: string): Promise<TestSlackWebhookResult> {
  const url = input.trim();
  const error = urlError(url) ?? await urlTaken(url, authSecret()) ?? await postTest(url);
  return error === null ? { ok: true } : { ok: false, urlError: error };
}

/**
 * Checks both fields, including that no other channel has the URL, posts the test message to the webhook `url` and
 * stores the channel once Slack has accepted it. When the caller passes the same URL as `testedUrl`, it trusts that its
 * test went through and stores the channel without posting.
 * Nothing is posted when a field has an error, and nothing is stored when Slack doesn't take the message.
 */
export async function createSlackChannel(input: { url: string; name: string; testedUrl?: string | undefined }): Promise<CreateSlackChannelResult> {
  const url = input.url.trim();
  const name = input.name.trim();
  const secret = authSecret();
  const fieldErrors = { url: urlError(url) ?? await urlTaken(url, secret), name: await nameError(name) };
  if (fieldErrors.url !== null || fieldErrors.name !== null) return { ok: false, fieldErrors };
  const urlEncrypted = encryptSecret(url, secret);
  const testError = input.testedUrl?.trim() === url ? null : await postTest(url);
  if (testError !== null) return { ok: false, fieldErrors: { url: testError, name: null } };
  const id = ulid();
  const { rowCount } = await getDb()
    .insert(notificationDestinations)
    .values({ id, type: "slack", name, urlEncrypted })
    .onConflictDoNothing({ target: notificationDestinations.name });
  return rowCount === 1 ? { ok: true, id } : { ok: false, fieldErrors: { url: null, name: NAME_TAKEN } };
}

/** Posts the test message to the channel `id`. Stores nothing about how it went. */
export async function testSlackChannel(id: string): Promise<SlackChannelResult> {
  const secret = authSecret();
  const [channel] = await getDb()
    .select({ urlEncrypted: notificationDestinations.urlEncrypted })
    .from(notificationDestinations)
    .where(eq(notificationDestinations.id, id));
  const url = channel ? decryptUrl(channel.urlEncrypted, secret) : null;
  if (url === null) return { ok: false, error: URL_UNREADABLE };
  const { result } = await postToSlack(url, testMessage());
  if (result === "sent") return { ok: true };
  if (result !== "refused") return { ok: false, error: SLACK_UNREACHABLE };
  return { ok: false, error: "Slack refused the test message. Remove the channel and add it again with a new webhook." };
}

/** Removes the channel `id`, and with it the messages still waiting to be sent there. */
export async function deleteSlackChannel(id: string): Promise<void> {
  await getDb().delete(notificationDestinations).where(eq(notificationDestinations.id, id));
}
