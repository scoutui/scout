import type { CohortSeries, GovernanceTracking } from "@scoutui/web-shared";

/** A list of migrations and retirements has a search once it's longer than this. */
export const SEARCH_PAST = 10;

/** A row's change in uses left since `since`, or null when it has no single day to count from. */
export type RowChange = { delta: number | null; since: string; reposAdded: number } | null;

/** An entry's change at the range its sparkline draws. */
export function rowChange(entry: GovernanceTracking): RowChange {
  return entry.change[entry.config.range ?? "all"] ?? null;
}

/** The entry's old line: its components together, without their replacement's. */
export function oldLines(entry: GovernanceTracking): CohortSeries[] {
  return entry.series.filter((series) => series.role === "deprecated");
}

/** The rows' changes added up, when every one with a reading counts from the same day; null when two don't. */
export function packageChange(changes: RowChange[]): RowChange {
  const read = changes.flatMap((change) => (change !== null && change.delta !== null ? [{ ...change, delta: change.delta }] : []));
  const [first] = read;
  if (!first) return { delta: null, since: "", reposAdded: 0 };
  if (read.some((change) => change.since.slice(0, 10) !== first.since.slice(0, 10))) return null;
  return { delta: read.reduce((n, change) => n + change.delta, 0), since: first.since, reposAdded: 0 };
}

/** The lines added up at every point any of them has, each holding its last value until its next. */
export function packageTrend(packageName: string, lines: CohortSeries[]): CohortSeries[] {
  const times = [...new Set(lines.flatMap((series) => series.points.map((point) => point.t)))].sort();
  const valueAt = (series: CohortSeries, t: string) => series.points.reduce((value, point) => (point.t <= t ? point.value : value), 0);
  return [
    {
      cohortKey: `package:${packageName}`,
      label: packageName,
      color: "",
      role: "deprecated",
      points: times.map((t) => ({ t, value: lines.reduce((n, series) => n + valueAt(series, t), 0) })),
    },
  ];
}
