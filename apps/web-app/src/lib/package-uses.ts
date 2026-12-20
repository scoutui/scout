import { changeIn, chartStart, presentIdentity, renderDashboard, resolveCohort, type CohortSelector, type DashboardConfig, type DashboardView, type DigestScan, type GovernanceRecord } from "@scoutui/web-shared";

export type PackageUses = { config: DashboardConfig; view: DashboardView; now: number; change: number; since: string; reposAdded: number; changeById: Record<string, number | null> };

/** A package's uses over time as Charts draws them, with their change since the first day drawn, and each component's by its id. Null until a repo using it has two scans. */
export function packageUses(packageName: string, scans: DigestScan[], governance: GovernanceRecord[]): PackageUses | null {
  const cohort: CohortSelector = { kind: "package", packageName };
  const config: DashboardConfig = { scope: { kind: "all" }, cohorts: [cohort], chartType: "trend", metric: "count" };
  const view = renderDashboard(config, scans, [], new Date().toISOString(), governance);
  if (view.kind !== "series") return null;
  const start = chartStart(view.series, "all");
  if (start === null) return null;
  const { delta, reposAdded } = changeIn(scans, (scan) => resolveCohort(cohort, scan, []).occurrences, start);
  if (delta === null) return null;
  const usesById = new Map(scans.map((scan) => [scan.meta.scanId, new Map(scan.components.filter((c) => presentIdentity(c).packageName === packageName).map((c) => [c.id, c.stats.occurrenceCount]))]));
  const ids = new Set([...usesById.values()].flatMap((uses) => [...uses.keys()]));
  const changeById = Object.fromEntries([...ids].map((id) => [id, changeIn(scans, (scan) => usesById.get(scan.meta.scanId)?.get(id) ?? 0, start).delta]));
  return { config, view, now: view.series[0]?.points.at(-1)?.value ?? 0, change: delta, since: new Date(start).toISOString(), reposAdded, changeById };
}
