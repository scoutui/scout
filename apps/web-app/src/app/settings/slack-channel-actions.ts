"use server";
import { revalidatePath } from "next/cache";
import { can, NOTIFICATIONS_REFUSAL } from "@/lib/access";
import { identify } from "@/lib/identity";
import type { NotificationMessage } from "@/lib/notification-messages";
import {
  createSlackChannel, type CreateSlackChannelResult, deleteSlackChannel, type NewSlackChannel, type SlackChannelChange,
  type SlackChannelResult, testSlackChannel, testSlackWebhook, type TestSlackWebhookResult, updateSlackChannel,
  type UpdateSlackChannelResult,
} from "@/lib/slack-channels";

export async function addChannel(input: NewSlackChannel): Promise<CreateSlackChannelResult | { ok: false; error: string }> {
  const identity = await identify({ browser: true });
  if (identity?.kind !== "person") return { ok: false, error: "not_authenticated" };
  if (!can(identity, "manage-notifications")) return { ok: false, error: NOTIFICATIONS_REFUSAL };
  const result = await createSlackChannel(input);
  if (result.ok) revalidatePath("/settings");
  return result;
}

export async function editChannel(input: SlackChannelChange): Promise<UpdateSlackChannelResult> {
  const identity = await identify({ browser: true });
  if (identity?.kind !== "person") return { ok: false, error: "not_authenticated" };
  if (!can(identity, "manage-notifications")) return { ok: false, error: NOTIFICATIONS_REFUSAL };
  const result = await updateSlackChannel(input);
  if (result.ok || "error" in result) revalidatePath("/settings");
  return result;
}

export async function testWebhook(input: {
  url: string | null; messages: NotificationMessage[]; channelId: string | null;
}): Promise<TestSlackWebhookResult | { ok: false; error: string }> {
  const identity = await identify({ browser: true });
  if (identity?.kind !== "person") return { ok: false, error: "not_authenticated" };
  if (!can(identity, "manage-notifications")) return { ok: false, error: NOTIFICATIONS_REFUSAL };
  return testSlackWebhook(input);
}

export async function sendTest(channelId: string): Promise<SlackChannelResult> {
  const identity = await identify({ browser: true });
  if (identity?.kind !== "person") return { ok: false, error: "not_authenticated" };
  if (!can(identity, "manage-notifications")) return { ok: false, error: NOTIFICATIONS_REFUSAL };
  return testSlackChannel(channelId);
}

export async function removeChannel(channelId: string): Promise<SlackChannelResult> {
  const identity = await identify({ browser: true });
  if (identity?.kind !== "person") return { ok: false, error: "not_authenticated" };
  if (!can(identity, "manage-notifications")) return { ok: false, error: NOTIFICATIONS_REFUSAL };
  await deleteSlackChannel(channelId);
  revalidatePath("/settings");
  return { ok: true };
}
