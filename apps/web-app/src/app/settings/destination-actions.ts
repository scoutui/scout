"use server";
import { revalidatePath } from "next/cache";
import { getPool } from "@/db/client";
import { can, NOTIFICATIONS_REFUSAL } from "@/lib/access";
import { identify } from "@/lib/identity";
import {
  createDestination, type CreateDestinationResult, deleteDestination, type DestinationChange, type DestinationResult, type DestinationTest,
  type NewDestination, testConnection, type TestConnectionResult, testSavedDestination, updateSavedDestination, type UpdateDestinationResult,
} from "@/lib/manage-destinations";
import { type Delivery, type HistoryPage, readHistory } from "@/lib/notification-history";

export async function addDestination(input: NewDestination): Promise<CreateDestinationResult | { ok: false; error: string }> {
  const identity = await identify({ browser: true });
  if (identity?.kind !== "person") return { ok: false, error: "not_authenticated" };
  if (!can(identity, "manage-notifications")) return { ok: false, error: NOTIFICATIONS_REFUSAL };
  const result = await createDestination(input);
  if (result.ok) revalidatePath("/settings");
  return result;
}

export async function editDestination(input: DestinationChange): Promise<UpdateDestinationResult> {
  const identity = await identify({ browser: true });
  if (identity?.kind !== "person") return { ok: false, error: "not_authenticated" };
  if (!can(identity, "manage-notifications")) return { ok: false, error: NOTIFICATIONS_REFUSAL };
  const result = await updateSavedDestination(input);
  if (result.ok || "error" in result) revalidatePath("/settings");
  return result;
}

export async function testDestination(input: DestinationTest): Promise<TestConnectionResult> {
  const identity = await identify({ browser: true });
  if (identity?.kind !== "person") return { ok: false, error: "not_authenticated" };
  if (!can(identity, "manage-notifications")) return { ok: false, error: NOTIFICATIONS_REFUSAL };
  return testConnection(input);
}

export async function sendTest(id: string): Promise<DestinationResult> {
  const identity = await identify({ browser: true });
  if (identity?.kind !== "person") return { ok: false, error: "not_authenticated" };
  if (!can(identity, "manage-notifications")) return { ok: false, error: NOTIFICATIONS_REFUSAL };
  return testSavedDestination(id);
}

export async function removeDestination(id: string): Promise<DestinationResult> {
  const identity = await identify({ browser: true });
  if (identity?.kind !== "person") return { ok: false, error: "not_authenticated" };
  if (!can(identity, "manage-notifications")) return { ok: false, error: NOTIFICATIONS_REFUSAL };
  await deleteDestination(id);
  revalidatePath("/settings");
  return { ok: true };
}

export async function showHistory(
  id: string, before: Pick<Delivery, "id" | "at"> | null,
): Promise<({ ok: true } & HistoryPage) | { ok: false; error: string }> {
  const identity = await identify({ browser: true });
  if (identity?.kind !== "person") return { ok: false, error: "not_authenticated" };
  if (!can(identity, "manage-notifications")) return { ok: false, error: NOTIFICATIONS_REFUSAL };
  return { ok: true, ...await readHistory(getPool(), id, before) };
}
