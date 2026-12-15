"use server";
import { revalidatePath } from "next/cache";
import { can, NOTIFICATIONS_REFUSAL } from "@/lib/access";
import { identify } from "@/lib/identity";
import {
  createSlackChannel, type CreateSlackChannelResult, deleteSlackChannel, type SlackChannelResult, testSlackChannel, testSlackWebhook,
  type TestSlackWebhookResult,
} from "@/lib/slack-channels";

export async function addChannel(input: { url: string; name: string; testedUrl?: string | undefined }): Promise<CreateSlackChannelResult | { ok: false; error: string }> {
  const identity = await identify({ browser: true });
  if (identity?.kind !== "person") return { ok: false, error: "not_authenticated" };
  if (!can(identity, "manage-notifications")) return { ok: false, error: NOTIFICATIONS_REFUSAL };
  const result = await createSlackChannel(input);
  if (result.ok) revalidatePath("/settings");
  return result;
}

export async function testWebhook(url: string): Promise<TestSlackWebhookResult | { ok: false; error: string }> {
  const identity = await identify({ browser: true });
  if (identity?.kind !== "person") return { ok: false, error: "not_authenticated" };
  if (!can(identity, "manage-notifications")) return { ok: false, error: NOTIFICATIONS_REFUSAL };
  return testSlackWebhook(url);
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
