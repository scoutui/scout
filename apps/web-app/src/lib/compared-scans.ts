import type { Pool } from "pg";
import {
  type DigestScan, type GovernanceRecord, governedComponentIds, type MigrationStatus, PostgresDriver, ReadModelUnavailableError,
  type ScanDiff, statusFrom, type StorageDriver,
} from "@scoutui/web-shared";

/** A scan and the scan of its repo before it, which notifications compare it with. */
export type ComparedScans = {
  repoId: string;
  gitRemote: string | null;
  scanId: string;
  commit: string;
  baselineScanId: string;
  baselineCommit: string;
};

type ScanRow = { scan_id: string; repo_id: string; commit_sha: string; scanner: string | null; scanner_version: string };

async function readScan(pool: Pool, scanId: string): Promise<ScanRow | undefined> {
  return (await pool.query<ScanRow>("SELECT scan_id, repo_id, commit_sha, scanner, scanner_version FROM scans WHERE scan_id = $1", [scanId])).rows[0];
}

/**
 * The scan `scanId` and the scan before it, as its repo's page compares them, with what `read` reads of them in the
 * same read snapshot. Null when the scan has gone or is the repo's first, and when the scan before it came from another
 * scanner or scanner version. Throws `ReadModelUnavailableError` while either scan is waiting to be rebuilt.
 */
export async function readComparedScans<T>(
  pool: Pool, scanId: string, read: (snapshot: StorageDriver, scans: { repoId: string; diff: ScanDiff }) => Promise<T>,
): Promise<{ scans: ComparedScans; read: T } | null> {
  const scan = await readScan(pool, scanId);
  if (!scan) return null;
  const repoId = scan.repo_id;
  const found = await new PostgresDriver(pool).withReadSnapshot(async snapshot => {
    const scans = await snapshot.listScans(repoId);
    const previous = scans[scans.findIndex(({ scanId: id }) => id === scanId) + 1];
    if (previous && !previous.ready) throw new ReadModelUnavailableError([previous.scanId], "preparing", true);
    const detail = await snapshot.getRepo(repoId, scanId);
    const diff = detail?.diff;
    return diff ? { gitRemote: detail.gitRemote, diff, read: await read(snapshot, { repoId, diff }) } : null;
  });
  if (!found) return null;
  const baseline = await readScan(pool, found.diff.baselineScanId);
  if (!baseline || baseline.scanner !== scan.scanner || baseline.scanner_version !== scan.scanner_version) return null;
  return {
    scans: { repoId, gitRemote: found.gitRemote, scanId, commit: scan.commit_sha, baselineScanId: baseline.scan_id, baselineCommit: baseline.commit_sha },
    read: found.read,
  };
}

/** The status a governance record gives the components it deprecates. */
export type Deprecated = Exclude<MigrationStatus, { status: "active" }>;

/** The uses in one scan of the components a governance record deprecates: in all and by component id, with the status it gives them. */
export type RecordUses = { uses: number; components: Map<string, number>; status: Deprecated };

/**
 * The uses in `scan` of the components each governance record deprecates, as `governedComponentIds` takes them, by
 * record id. A record that deprecates none of the scan's components is left out.
 */
function usesByRecord(scan: DigestScan | undefined, records: GovernanceRecord[]): Map<string, RecordUses> {
  const uses = new Map<string, RecordUses>();
  if (!scan) return uses;
  for (const record of records) {
    const ids = governedComponentIds(record, scan, records);
    const components = new Map(scan.components.flatMap(({ id, stats }) => (ids.has(id) ? [[id, stats.occurrenceCount] as const] : [])));
    if (components.size === 0) continue;
    uses.set(record.id, { uses: [...components.values()].reduce((sum, count) => sum + count, 0), components, status: statusFrom(record) });
  }
  return uses;
}

/**
 * The scan `scanId` and the scan before it, as `readComparedScans` gives them, with the uses in each of the components
 * each of today's governance records deprecates, at any entry point or file, by record id, and the records.
 */
export async function readRecordUses(pool: Pool, scanId: string): Promise<{
  scans: ComparedScans; before: Map<string, RecordUses>; after: Map<string, RecordUses>; records: GovernanceRecord[];
} | null> {
  const compared = await readComparedScans(pool, scanId, async (snapshot, { repoId, diff }) => {
    const records = await snapshot.listGovernance();
    const [before] = await snapshot.listScanDigests(repoId, { scanId: diff.baselineScanId });
    const [after] = await snapshot.listScanDigests(repoId, { scanId });
    return { before: usesByRecord(before, records), after: usesByRecord(after, records), records };
  });
  return compared && { scans: compared.scans, ...compared.read };
}
