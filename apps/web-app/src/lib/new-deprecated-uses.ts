import type { Pool } from "pg";
import { resolvedOccurrences } from "@scoutui/scan-format";
import { readRecordUses, type ComparedScans, type Deprecated, type RecordUses } from "@/lib/compared-scans";
import { decodedScanGate } from "@/lib/decoded-scan-gate";
import { readStoredArtifact } from "@/lib/stored-artifact";

/**
 * A migration, as its governance record names it, whose components have more uses than in the scan before. `rise` is
 * how many more and `uses` how many there are now, summed over its components. `topComponentId` is the one of them
 * whose uses rose most. `displayName` is the component's export or tag name, or the package's name when the record
 * deprecates it whole.
 */
export type DeprecatedRise = {
  recordId: string;
  displayName: string;
  packageName: string;
  uses: number;
  rise: number;
  topComponentId: string;
  status: Deprecated;
};

/** The deprecated uses a scan added since the repo's scan before it, the largest rise first. */
export type NewDeprecatedUses = ComparedScans & { migrations: DeprecatedRise[] };

/** The record ids of the listed migrations each component, in either scan, belongs to, by component id. */
type ComponentRecords = { componentRecords: ReadonlyMap<string, string[]> };

/** The component of `after` whose uses rose most since `before`, the first by id when two rose as much. */
function topComponent(after: RecordUses, before: RecordUses | undefined): string {
  const rise = (componentId: string) => (after.components.get(componentId) ?? 0) - (before?.components.get(componentId) ?? 0);
  return [...after.components.keys()].reduce((top, componentId) => (rise(componentId) - rise(top) || top.localeCompare(componentId)) > 0 ? componentId : top);
}

/**
 * The deprecated uses the scan `scanId` added: the migrations whose components, at any entry point or file, it uses
 * more than the scan before, as today's governance records group them. Null when it added none, when it has gone or
 * is the repo's first scan, and when the scan before it came from another scanner or scanner version. Throws
 * `ReadModelUnavailableError` while either scan is waiting to be rebuilt.
 */
export async function readNewDeprecatedUses(pool: Pool, scanId: string): Promise<(NewDeprecatedUses & ComponentRecords) | null> {
  const compared = await readRecordUses(pool, scanId);
  if (!compared) return null;
  const { scans, before, after, records } = compared;
  const migrations = [...after].flatMap(([recordId, uses]): DeprecatedRise[] => {
    const record = records.find(({ id }) => id === recordId);
    const rise = uses.uses - (before.get(recordId)?.uses ?? 0);
    if (!record || rise <= 0) return [];
    return [{
      recordId, displayName: record.targetExport ?? record.targetPackage, packageName: record.targetPackage, uses: uses.uses, rise,
      topComponentId: topComponent(uses, before.get(recordId)), status: uses.status,
    }];
  });
  if (migrations.length === 0) return null;
  migrations.sort((a, b) => b.rise - a.rise || b.uses - a.uses || a.displayName.localeCompare(b.displayName));
  const componentRecords = new Map<string, string[]>();
  for (const { recordId } of migrations) {
    const componentIds = new Set([after.get(recordId), before.get(recordId)].flatMap(uses => [...(uses?.components.keys() ?? [])]));
    for (const componentId of componentIds) componentRecords.set(componentId, [...(componentRecords.get(componentId) ?? []), recordId]);
  }
  return { ...scans, migrations, componentRecords };
}

/** How many uses of each listed migration's components each file of a stored scan has, by record id. Null when the scan's stored file is missing or unreadable. */
function readUsesByFile(pool: Pool, scanId: string, componentRecords: ReadonlyMap<string, string[]>): Promise<Map<string, Map<string, number>> | null> {
  return decodedScanGate.hold(async () => {
    const client = await pool.connect();
    const stored = await readStoredArtifact(client, scanId).finally(() => client.release());
    if (!stored || "degraded" in stored) return null;
    const uses = new Map<string, Map<string, number>>();
    for (const { filePath, resolution } of resolvedOccurrences(stored.artifact.occurrences)) {
      for (const recordId of componentRecords.get(resolution.componentId) ?? []) {
        const files = uses.get(recordId) ?? new Map<string, number>();
        files.set(filePath, (files.get(filePath) ?? 0) + 1);
        uses.set(recordId, files);
      }
    }
    return uses;
  });
}

/**
 * The files with more uses of each listed migration's components than in the scan before, by record id and in path
 * order. Empty when either scan's stored file can't be read. It reads one scan's stored file at a time.
 */
export async function readFilesWithNewUses(
  pool: Pool, { scanId, baselineScanId, componentRecords }: ComparedScans & ComponentRecords,
): Promise<Map<string, string[]>> {
  const before = await readUsesByFile(pool, baselineScanId, componentRecords);
  if (!before) return new Map();
  const after = await readUsesByFile(pool, scanId, componentRecords);
  if (!after) return new Map();
  return new Map([...after].map(([recordId, files]) => [
    recordId,
    [...files].flatMap(([path, uses]) => uses > (before.get(recordId)?.get(path) ?? 0) ? [path] : []).sort((a, b) => a.localeCompare(b)),
  ]));
}
