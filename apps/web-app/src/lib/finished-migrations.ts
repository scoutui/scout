import type { Pool } from "pg";
import type { ComponentRow, MigrationStatus } from "@scoutui/web-shared";
import { readComparedScans, type ComparedScans } from "@/lib/compared-scans";

type Deprecated = Exclude<MigrationStatus, { status: "active" }>;

/**
 * A migration, as its governance record names it, whose components the scan before used and the scan doesn't.
 * `displayName` is the component's export or tag name, or the package's name when the record deprecates it whole.
 */
export type FinishedMigration = {
  recordId: string;
  displayName: string;
  packageName: string;
  usesBefore: number;
  status: Deprecated;
};

/** The migrations a scan finished since the repo's scan before it, the most uses before first. */
export type FinishedMigrations = ComparedScans & { migrations: FinishedMigration[] };

/** The uses of the components each governance record deprecates in `rows`, by record id, with the status it gives them. */
function usesByRecord(rows: ComponentRow[]): Map<string, { uses: number; status: Deprecated }> {
  const uses = new Map<string, { uses: number; status: Deprecated }>();
  for (const { occurrenceCount, migration } of rows) {
    if (!migration?.recordId || migration.status.status === "active") continue;
    uses.set(migration.recordId, { uses: (uses.get(migration.recordId)?.uses ?? 0) + occurrenceCount, status: migration.status });
  }
  return uses;
}

/**
 * The migrations the scan `scanId` finished: those whose components, at any entry point or file, the scan before used
 * and it uses no more, as today's governance records group them. Null when it finished none, when it has gone or is
 * the repo's first scan, and when the scan before it came from another scanner or scanner version. Throws
 * `ReadModelUnavailableError` while either scan is waiting to be rebuilt.
 */
export async function readFinishedMigrations(pool: Pool, scanId: string): Promise<FinishedMigrations | null> {
  const compared = await readComparedScans(pool, scanId, async (snapshot, { repoId, diff }) => ({
    before: await snapshot.listComponentsForRepo(repoId, "", diff.baselineScanId),
    after: await snapshot.listComponentsForRepo(repoId, "", scanId),
    records: await snapshot.listGovernance(),
  }));
  if (!compared) return null;
  const { scans, read: { before, after, records } } = compared;
  const usesAfter = usesByRecord(after);
  const migrations = [...usesByRecord(before)].flatMap(([recordId, { uses, status }]): FinishedMigration[] => {
    const record = records.find(({ id }) => id === recordId);
    if (!record || uses === 0 || (usesAfter.get(recordId)?.uses ?? 0) > 0) return [];
    return [{ recordId, displayName: record.targetExport ?? record.targetPackage, packageName: record.targetPackage, usesBefore: uses, status }];
  });
  if (migrations.length === 0) return null;
  migrations.sort((a, b) => b.usesBefore - a.usesBefore || a.displayName.localeCompare(b.displayName));
  return { ...scans, migrations };
}
