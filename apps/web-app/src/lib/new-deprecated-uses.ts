import type { Pool } from "pg";
import { PostgresDriver, ReadModelUnavailableError, type MigrationStatus } from "@scoutui/web-shared";
import { deltaOf } from "@/lib/scan-diff-view";

/** A deprecated component with more uses than in the scan before. `rise` is how many more. */
export type DeprecatedRise = {
  componentId: string;
  displayName: string;
  packageName: string | null;
  uses: number;
  rise: number;
  status: Exclude<MigrationStatus, { status: "active" }>;
};

/** The deprecated uses a scan added since the repo's scan before it, the largest rise first. */
export type NewDeprecatedUses = {
  repoId: string;
  gitRemote: string | null;
  scanId: string;
  commit: string;
  baselineScanId: string;
  baselineCommit: string;
  components: DeprecatedRise[];
};

type ScanRow = { scan_id: string; repo_id: string; commit_sha: string; scanner: string | null; scanner_version: string };

/**
 * The deprecated uses the scan `scanId` added, as its repo's page counts them. Null when it added none, when it has
 * gone or is the repo's first scan, and when the scan before it came from another scanner or scanner version. Throws
 * `ReadModelUnavailableError` while either scan is waiting to be rebuilt.
 */
export async function readNewDeprecatedUses(pool: Pool, scanId: string): Promise<NewDeprecatedUses | null> {
  const readScan = async (id: string) =>
    (await pool.query<ScanRow>("SELECT scan_id, repo_id, commit_sha, scanner, scanner_version FROM scans WHERE scan_id = $1", [id])).rows[0];
  const scan = await readScan(scanId);
  if (!scan) return null;
  const { scans, detail, rows } = await new PostgresDriver(pool).withReadSnapshot(async snapshot => ({
    scans: await snapshot.listScans(scan.repo_id),
    detail: await snapshot.getRepo(scan.repo_id, scanId),
    rows: await snapshot.listComponentsForRepo(scan.repo_id, "", scanId),
  }));
  const previous = scans[scans.findIndex(({ scanId: id }) => id === scanId) + 1];
  if (previous && !previous.ready) throw new ReadModelUnavailableError([previous.scanId], "preparing", true);
  const diff = detail?.diff;
  if (!diff) return null;
  const baseline = await readScan(diff.baselineScanId);
  if (!baseline || baseline.scanner !== scan.scanner || baseline.scanner_version !== scan.scanner_version) return null;

  const components = rows.flatMap(({ componentId, displayName, packageName, occurrenceCount, migration }): DeprecatedRise[] => {
    const rise = deltaOf(diff.marks[componentId], occurrenceCount);
    if (!migration || migration.status.status === "active" || rise <= 0) return [];
    return [{ componentId, displayName, packageName, uses: occurrenceCount, rise, status: migration.status }];
  });
  if (components.length === 0) return null;
  components.sort((a, b) => b.rise - a.rise || b.uses - a.uses || a.displayName.localeCompare(b.displayName));
  return {
    repoId: scan.repo_id, gitRemote: detail.gitRemote, scanId, commit: scan.commit_sha,
    baselineScanId: baseline.scan_id, baselineCommit: baseline.commit_sha, components,
  };
}
