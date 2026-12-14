import type { ChartRange, ComponentRow, DashboardScope, GovernanceTracking } from "@scoutui/web-shared";
import { deprecatedInUse } from "@/lib/component-facets";
import { hrefWithQuery } from "@/lib/query-string";

/** Derived, non-editable chart ids: governance-derived detail pages
 *  (`migration:<recordId>` / `retirement:<recordId>`) are projections of a
 *  governance record, managed by deleting that record, never as saved dashboards. */
export function isDerivedId(id: string): boolean {
  return id.startsWith("migration:") || id.startsWith("retirement:");
}

/** A derived chart's page, across every repo or in the one repo `scope` names, opening at `range` when given. */
export function derivedChartHref(id: string, scope: DashboardScope, range?: ChartRange): string {
  return hrefWithQuery(`/charts/${encodeURIComponent(id)}`, [
    ...(scope.kind === "repo" ? [["repo", scope.repoId] as const] : []),
    ...(range ? [["range", range] as const] : []),
  ]);
}

/** A component one repo still uses, with its uses there and the files they're in. */
export type UsedComponent = Pick<ComponentRow, "componentId" | "displayName" | "disambiguator" | "occurrenceCount" | "fileCount">;

/**
 * The components in `rows` that a migration or retirement still has uses of, most uses first, by the `cohortKey` of the
 * line on its chart that counts them: each record's own line, or the one old line when it has no others.
 */
export function componentsByLine(entry: GovernanceTracking, rows: ComponentRow[]): Record<string, UsedComponent[]> {
  const whole = entry.series[0]?.cohortKey;
  const byLine: Record<string, UsedComponent[]> = {};
  for (const row of rows.filter(deprecatedInUse).sort((a, b) => b.occurrenceCount - a.occurrenceCount || a.displayName.localeCompare(b.displayName))) {
    const recordId = row.migration?.recordId;
    if (!recordId || !entry.recordIds.includes(recordId)) continue;
    const key = entry.lines ? `record:${recordId}` : whole;
    if (key === undefined) continue;
    const { componentId, displayName, disambiguator, occurrenceCount, fileCount } = row;
    byLine[key] = [...(byLine[key] ?? []), { componentId, displayName, disambiguator, occurrenceCount, fileCount }];
  }
  return byLine;
}
