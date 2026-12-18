"use server";
import { can, SETTINGS_REFUSAL } from "@/lib/access";
import { type AuditLogPage, readAuditLog } from "@/lib/audit-log";
import { identify } from "@/lib/identity";

export async function showMoreAuditLog(shown: number): Promise<({ ok: true } & AuditLogPage) | { ok: false; error: string }> {
  const identity = await identify({ browser: true });
  if (identity?.kind !== "person") return { ok: false, error: "not_authenticated" };
  if (!can(identity, "manage-people")) return { ok: false, error: SETTINGS_REFUSAL };
  return { ok: true, ...await readAuditLog(shown) };
}
