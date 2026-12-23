import type { GovernanceRecord } from "./dto.js";
import type { DigestScan } from "./digest.js";
import { deriveGovernanceTracking, deriveRecordTracking } from "./governance-tracking.js";
import { successorDeprecated } from "./governance-integrity.js";
import { governedComponentIds } from "./governance.js";
import { latestScanPerRepo } from "./scan-order.js";

/**
 * A record's state on the registry: whether it matches any scan, whether it is
 * still doing work, how much of what it covers is left and where, which
 * components it covers, and where its numbers live. Percentages, deltas and
 * series belong on the tracking page `trackingId` links to.
 */
export type RecordStat = {
  status: "active" | "complete" | "unseen";
  /** Occurrences of what the record covers, summed over each repo's latest scan. */
  left: number;
  /** Repos whose latest scan still has some, by repo id, sorted. */
  leftIn: string[];
  /** Occurrences left in each repo of `leftIn`, by repo id. Absent from results built before it existed. */
  leftByRepo?: Record<string, number>;
  /** Components the record covers in each repo's latest scan, by id, sorted. */
  componentIds: string[];
  /** Id of the tracking entry that charts the record; null when the record never matched a scan. */
  trackingId: string | null;
  /** The successor is itself governed (a chain). */
  successorDeprecated: boolean;
};

export type RegistryStats = {
  stats: Record<string, RecordStat>;
  /** Distinct repos with a scan. */
  repoCount: number;
};

/**
 * Per-record registry state. The estate-scoped per-record tracking gives
 * lifecycle status and the occurrences left, and the merged tracking the entry
 * that charts it; per-repo derivations give the repos still using it and how
 * much each has left; each
 * repo's latest scan gives the components it covers. A record the estate
 * derivation skips has never matched a scan (often a typo). Every record gets an
 * entry, unseen ones included.
 */
export function deriveRecordStats(
  records: GovernanceRecord[],
  scans: DigestScan[],
): RegistryStats {
  const estate = new Map(
    deriveRecordTracking(records, scans, { kind: "all" }).map((e) => [e.record.id, e]),
  );
  const chartedBy = new Map(
    deriveGovernanceTracking(records, scans, { kind: "all" }).flatMap((e) => e.recordIds.map((id) => [id, e.id])),
  );

  const repoIds = [...new Set(scans.map((d) => d.meta.repo.id))];
  const leftByRepo = new Map<string, Record<string, number>>();
  for (const repoId of repoIds) {
    for (const e of deriveRecordTracking(records, scans, { kind: "repo", repoId })) {
      if (e.active) leftByRepo.set(e.record.id, { ...leftByRepo.get(e.record.id), [repoId]: e.remaining });
    }
  }
  const latest = latestScanPerRepo(scans);

  const stats: Record<string, RecordStat> = {};
  for (const r of records) {
    const entry = estate.get(r.id);
    const chained = successorDeprecated(r, records);
    stats[r.id] = entry
      ? {
          status: entry.active ? "active" : "complete",
          left: entry.remaining,
          leftIn: Object.keys(leftByRepo.get(r.id) ?? {}).sort(),
          leftByRepo: leftByRepo.get(r.id) ?? {},
          componentIds: [...new Set(latest.flatMap((scan) => [...governedComponentIds(r, scan, records)]))].sort(),
          trackingId: chartedBy.get(r.id) ?? null,
          successorDeprecated: chained,
        }
      : { status: "unseen", left: 0, leftIn: [], leftByRepo: {}, componentIds: [], trackingId: null, successorDeprecated: chained };
  }

  return { stats, repoCount: repoIds.length };
}
