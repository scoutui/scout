import { getPool } from "@/db/client";
import { listRoleChanges, type RoleChange } from "@/lib/people";
import { listRemovals, type Removal } from "@/lib/scan-removal";

const PAGE_LENGTH = 50;

/** A role change, a person removed, a scan removed or a repo deleted, with when it happened as `at`. */
export type AuditLogEntry = (RoleChange | Removal) & { at: string };
/** The latest entries, newest first, and whether there are older ones. */
export type AuditLogPage = { entries: AuditLogEntry[]; more: boolean };

/** The latest entries of the audit log: a page more of them than the `shown` already on screen. */
export async function readAuditLog(shown: number): Promise<AuditLogPage> {
  const length = shown + PAGE_LENGTH;
  const [changes, removals] = await Promise.all([listRoleChanges(length + 1), listRemovals(getPool(), length + 1)]);
  const entries = [
    ...changes.map((change) => ({ ...change, at: change.changedAt })),
    ...removals.map((removal) => ({ ...removal, at: removal.removedAt })),
  ].sort((a, b) => b.at.localeCompare(a.at));
  return { entries: entries.slice(0, length), more: entries.length > length };
}
