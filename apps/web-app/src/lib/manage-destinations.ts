import { eq } from "drizzle-orm";
import { ulid } from "ulid";
import { getDb, getPool, schema } from "@/db/client";
import { DESTINATION_RULES, type TestedFrom } from "@/lib/destination-types";
import {
  checkSettings, type DestinationFieldErrors, type DestinationSettings, insertDestination, NAME_TAKEN, updateDestination,
} from "@/lib/notification-destinations";
import { recordTest } from "@/lib/notification-history";
import type { DestinationType, NotificationMessage } from "@/lib/notification-kinds";
import { EXAMPLE_REPORTS, testedMessage } from "@/lib/notification-messages";
import { type Endpoint, endpointOf, postNotification } from "@/lib/post-notification";
import { failureReason } from "@/lib/post-result";
import { authSecret, encryptSecret, readSecret } from "@/lib/secret-encryption";
import { isSigningSecret } from "@/lib/signing-secret";

const { notificationDestinations } = schema;

/** A destination's type, its URL and a webhook's signing secret. When editing, null keeps the saved one. */
export type DestinationConnection = { type: DestinationType; url: string | null; secret: string | null };
export type NewDestination = DestinationSettings & DestinationConnection;
export type DestinationChange = NewDestination & { id: string };
/** A test to send. `id` is the destination being edited, or null for one that isn't added yet. */
export type DestinationTest = DestinationConnection & { messages: NotificationMessage[]; id: string | null };

type Refused = { ok: false; fieldErrors: DestinationFieldErrors };
export type CreateDestinationResult = { ok: true; id: string } | Refused;
export type UpdateDestinationResult = { ok: true } | Refused | { ok: false; error: string };
export type TestConnectionResult = { ok: true } | { ok: false; urlError: string } | { ok: false; error: string };
export type DestinationResult = { ok: true } | { ok: false; error: string };

/**
 * The error for a URL that a destination of `type` can't have, or that a destination other than `editing` already has,
 * or null. Destinations whose URL can't be read are skipped.
 */
async function urlError(type: DestinationType, url: string, key: string, editing: string | null): Promise<string | null> {
  const rules = DESTINATION_RULES[type];
  if (url === "") return rules.noUrl;
  if (!rules.isUrl(url)) return rules.wrongUrl;
  const { id, type: rowType, name, urlEncrypted } = notificationDestinations;
  const rows = await getDb().select({ id, type: rowType, name, urlEncrypted }).from(notificationDestinations);
  const taken = rows.find((row) => row.id !== editing && readSecret(row.urlEncrypted, key) === url);
  return taken ? DESTINATION_RULES[taken.type].urlTaken(taken.name) : null;
}

/** `secret` encrypted, or null when it's null. Throws when it isn't one `newSigningSecret` could have made. */
function encryptedSigningSecret(secret: string | null, key: string): string | null {
  if (secret === null) return null;
  if (!isSigningSecret(secret)) throw new Error("not a signing secret");
  return encryptSecret(secret, key);
}

/** The saved URL and signing secret, each null when it can't be read, and messages of the destination `id`; null when there's none. */
async function savedDestination(id: string, key: string) {
  const { type, urlEncrypted, secretEncrypted, messages } = notificationDestinations;
  const [row] = await getDb().select({ type, urlEncrypted, secretEncrypted, messages }).from(notificationDestinations).where(eq(notificationDestinations.id, id));
  return row ? { type: row.type, url: readSecret(row.urlEncrypted, key), secret: readSecret(row.secretEncrypted, key), messages: row.messages } : null;
}

/**
 * Posts the example of the first of `messages` to `endpoint`, and returns the error to show when it isn't taken. The
 * test goes into the history of the destination `recordIn`, unless that's null.
 */
async function postTest(endpoint: Endpoint, messages: NotificationMessage[], from: TestedFrom, recordIn: string | null): Promise<string | null> {
  const report = EXAMPLE_REPORTS[testedMessage(messages)];
  const result = await postNotification(endpoint, { id: `msg_${ulid()}`, at: new Date(), report, test: true, dashboardUrl: null });
  if (recordIn !== null) await recordTest(getPool(), recordIn, result.result === "sent" ? null : failureReason(result));
  return result.result === "sent" ? null : DESTINATION_RULES[endpoint.type].testFailed(result, from);
}

/**
 * Posts the example of the first of `messages`, as the dialog's Send test does: to `url`, checked as saving the
 * destination `id` (or a new one, when null) checks it, and signed with `secret`, with the saved one in place of either
 * that's null. Fails with `error` when the destination has been removed. Only a test through both the saved URL and
 * secret goes into the destination's history.
 */
export async function testConnection({ type, url, secret, messages, id }: DestinationTest): Promise<TestConnectionResult> {
  const key = authSecret();
  const rules = DESTINATION_RULES[type];
  const newUrl = url?.trim() ?? null;
  const wrongUrl = newUrl === null ? null : await urlError(type, newUrl, key, id);
  if (wrongUrl !== null) return { ok: false, urlError: wrongUrl };
  const saved = id === null ? null : await savedDestination(id, key);
  if (id !== null && saved?.type !== type) return { ok: false, error: rules.removed };
  const endpoint = endpointOf(type, newUrl ?? saved?.url ?? null, secret ?? saved?.secret ?? null);
  const recordIn = newUrl === null && secret === null ? id : null;
  const error = endpoint ? await postTest(endpoint, messages, newUrl === null ? "saved-url" : "new-url", recordIn) : rules.unreadable.dialog;
  return error === null ? { ok: true } : { ok: false, urlError: error };
}

function hasErrors(fieldErrors: DestinationFieldErrors): boolean {
  return Object.values(fieldErrors).some((error) => error !== null);
}

const nameTaken: Refused = { ok: false, fieldErrors: { url: null, name: NAME_TAKEN, messages: null, repos: null } };

/** Checks every field, including that no other destination has the URL, and stores the destination. Posts nothing. */
export async function createDestination(input: NewDestination): Promise<CreateDestinationResult> {
  const { type } = input;
  const url = input.url?.trim() ?? "";
  const key = authSecret();
  const { settings, errors } = await checkSettings(input, null);
  const fieldErrors = { ...errors, url: await urlError(type, url, key, null) };
  if (hasErrors(fieldErrors)) return { ok: false, fieldErrors };
  const id = ulid();
  const added = await insertDestination(
    { id, type, urlEncrypted: encryptSecret(url, key), secretEncrypted: encryptedSigningSecret(input.secret, key) }, settings,
  );
  return added ? { ok: true, id } : nameTaken;
}

/**
 * Checks every field as adding a destination does, without counting its own name or URL as taken, and saves them. A
 * null `url` or `secret` keeps the saved one. Posts nothing.
 */
export async function updateSavedDestination(input: DestinationChange): Promise<UpdateDestinationResult> {
  const { id, type } = input;
  const url = input.url?.trim() ?? null;
  const key = authSecret();
  const { settings, errors } = await checkSettings(input, id);
  const fieldErrors = { ...errors, url: url === null ? null : await urlError(type, url, key, id) };
  if (hasErrors(fieldErrors)) return { ok: false, fieldErrors };
  const secretEncrypted = encryptedSigningSecret(input.secret, key);
  const saved = await updateDestination({ id, type }, {
    ...(url === null ? {} : { urlEncrypted: encryptSecret(url, key) }), ...(secretEncrypted === null ? {} : { secretEncrypted }),
  }, settings);
  if (saved === "gone") return { ok: false, error: DESTINATION_RULES[type].removed };
  return saved === "saved" ? { ok: true } : nameTaken;
}

/** Posts the example of the first message the destination `id` gets to it, and records it in the destination's history. */
export async function testSavedDestination(id: string): Promise<DestinationResult> {
  const saved = await savedDestination(id, authSecret());
  if (!saved) return { ok: false, error: "This has been removed. Refresh the page." };
  const endpoint = endpointOf(saved.type, saved.url, saved.secret);
  const error = endpoint ? await postTest(endpoint, saved.messages, "row", id) : DESTINATION_RULES[saved.type].unreadable.row;
  return error === null ? { ok: true } : { ok: false, error };
}

/** Removes the destination `id`, and with it its history and the messages still waiting to be sent there. */
export async function deleteDestination(id: string): Promise<void> {
  await getDb().delete(notificationDestinations).where(eq(notificationDestinations.id, id));
}
