import { changeIn, chartStart, creditedThrough, presentIdentity, renderDashboard, resolveCohort, type CohortSelector, type DashboardConfig, type DashboardView, type DigestScan, type GovernanceRecord } from "@scoutui/web-shared";

export type PackageUses = { config: DashboardConfig; view: DashboardView; now: number; change: number; since: string; reposAdded: number; changeById: Record<string, number | null> };

/**
 * A package's uses over time as Charts draws them, with their change since the first day drawn, and each component's
 * by its id: 0 for one never used, null for one whose repos have one scan each. A component's uses include those of
 * the components based on it. Null until a repo using the package has two scans.
 */
export function packageUses(packageName: string, scans: DigestScan[], governance: GovernanceRecord[]): PackageUses | null {
  const cohort: CohortSelector = { kind: "package", packageName };
  const config: DashboardConfig = { scope: { kind: "all" }, cohorts: [cohort], chartType: "trend", metric: "count" };
  const view = renderDashboard(config, scans, [], new Date().toISOString(), governance);
  if (view.kind !== "series") return null;
  const start = chartStart(view.series, "all");
  if (start === null) return null;
  const { delta, reposAdded } = changeIn(scans, (scan) => resolveCohort(cohort, scan, []).occurrences, start);
  if (delta === null) return null;
  const usesById = new Map(scans.map((scan) => [scan.meta.scanId, usesByComponent(scan, packageName)]));
  const ids = new Set([...usesById.values()].flatMap((uses) => [...uses.keys()]));
  const changeOf = (id: string) => {
    const usesIn = (scan: DigestScan) => usesById.get(scan.meta.scanId)?.get(id) ?? 0;
    return scans.some((scan) => usesIn(scan) > 0) ? changeIn(scans, usesIn, start).delta : 0;
  };
  const changeById = Object.fromEntries([...ids].map((id) => [id, changeOf(id)]));
  return { config, view, now: view.series[0]?.points.at(-1)?.value ?? 0, change: delta, since: new Date(start).toISOString(), reposAdded, changeById };
}

/** One scan's uses of each of the package's components, by id. */
function usesByComponent(scan: DigestScan, packageName: string): Map<string, number> {
  const uses = new Map<string, number>();
  for (const c of scan.components) {
    const credited = creditedThrough(c);
    const id = presentIdentity(c).packageName === packageName ? c.id : credited?.packageName === packageName ? credited.componentId : undefined;
    if (id !== undefined) uses.set(id, (uses.get(id) ?? 0) + c.stats.occurrenceCount);
  }
  return uses;
}
