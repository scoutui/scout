import type { Pool } from "pg";
import { resolvedOccurrences } from "@scoutui/scan-format";
import { PostgresDriver, ReadModelUnavailableError, type MigrationStatus } from "@scoutui/web-shared";
import { decodedScanGate } from "@/lib/decoded-scan-gate";
import { deltaOf } from "@/lib/scan-diff-view";
import { readStoredArtifact } from "@/lib/stored-artifact";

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

/** How many uses each of `componentIds` has in each file of a stored scan. Null when the scan's stored file is missing or unreadable. */
function readUsesByFile(pool: Pool, scanId: string, componentIds: ReadonlySet<string>): Promise<Map<string, Map<string, number>> | null> {
  return decodedScanGate.hold(async () => {
    const client = await pool.connect();
    const stored = await readStoredArtifact(client, scanId).finally(() => client.release());
    if (!stored || "degraded" in stored) return null;
    const uses = new Map([...componentIds].map(id => [id, new Map<string, number>()]));
    for (const { filePath, resolution } of resolvedOccurrences(stored.artifact.occurrences)) {
      const files = uses.get(resolution.componentId);
      files?.set(filePath, (files.get(filePath) ?? 0) + 1);
    }
    return uses;
  });
}

/**
 * The files with more uses of each component than in the scan before, by component id and in path order. Empty when
 * either scan's stored file can't be read. It reads one scan's stored file at a time.
 */
export async function readFilesWithNewUses(
  pool: Pool, { scanId, baselineScanId, components }: NewDeprecatedUses,
): Promise<Map<string, string[]>> {
  const componentIds = new Set(components.map(({ componentId }) => componentId));
  const before = await readUsesByFile(pool, baselineScanId, componentIds);
  if (!before) return new Map();
  const after = await readUsesByFile(pool, scanId, componentIds);
  if (!after) return new Map();
  return new Map([...after].map(([componentId, files]) => [
    componentId,
    [...files].flatMap(([path, uses]) => uses > (before.get(componentId)?.get(path) ?? 0) ? [path] : []).sort((a, b) => a.localeCompare(b)),
  ]));
}
