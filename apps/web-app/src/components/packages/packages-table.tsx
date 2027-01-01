"use client";
import { useMemo } from "react";
import { AlertTriangle } from "lucide-react";
import type { PackageSummary } from "@scoutui/web-shared";
import { plural } from "@scoutui/web-shared/client";
import {
  Table, TableBody, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import { CellLink } from "@/components/ui/cell-link";
import { deprecatedComponentsHref } from "@/lib/package-facets";
import { SortButton, ariaSort, sortRows, useSort } from "@/components/ui/sortable";
import type { SortOption } from "@/components/ui/sort-select";
import { SlashBreaks } from "@/components/dashboards/cohort-label";
import { TagChips } from "@/components/tags/tag-chip";
import { versionRangeLabel } from "@/lib/version-order";

type SortKey = "packageName" | "consumerCount" | "componentCount" | "distinctVersionCount" | "totalOccurrences" | "deprecatedCount";

const NUMERIC_KEYS: ReadonlySet<SortKey> = new Set([
  "consumerCount", "componentCount", "distinctVersionCount", "totalOccurrences", "deprecatedCount",
]);

export const PACKAGE_SORT_OPTIONS: readonly SortOption<SortKey>[] = [
  { key: "totalOccurrences", dir: "desc", label: "Most used" },
  { key: "packageName", dir: "asc", label: "Name" },
  { key: "consumerCount", dir: "desc", label: "Most repos" },
  { key: "componentCount", dir: "desc", label: "Most components" },
  { key: "distinctVersionCount", dir: "desc", label: "Most versions" },
  { key: "deprecatedCount", dir: "desc", label: "Most deprecated" },
];

/** The list's sort state, most used first, which matches the projection's own order. */
export function usePackageSort() {
  return useSort<SortKey>("totalOccurrences", "desc", NUMERIC_KEYS);
}

/**
 * `deprecatedOnly` carries the list's deprecated filter into the package the
 * user clicks. Here it means "this package has deprecated components", there
 * "this component is deprecated", so the Deprecated count clicked matches the
 * rows shown. A `tag:` filter isn't carried: choosing a package already
 * satisfies it. Most facets don't survive the change of grain like this one.
 */
export function PackagesTable({
  rows,
  deprecatedOnly = false,
  sort,
}: {
  rows: PackageSummary[];
  deprecatedOnly?: boolean;
  /** The sort state, when a control outside the table shares it. */
  sort?: ReturnType<typeof usePackageSort> | undefined;
}) {
  const own = usePackageSort();
  const { sortKey, sortDir, toggleSort } = sort ?? own;

  const visible = useMemo(
    () => sortRows(rows, sortKey, sortDir, (r, k) => r[k]),
    [rows, sortKey, sortDir],
  );

  return (
    <Table flush>
      {/* Below md a row keeps its name and uses, and the rest goes under the name. */}
      <TableHeader className="pin-under-top-bar z-20">
        <TableRow>
          <TableHead className="w-full" aria-sort={ariaSort("packageName", sortKey, sortDir)}>
            <SortButton label="Package" sortKey="packageName" current={sortKey} dir={sortDir} onClick={toggleSort} />
          </TableHead>
          <TableHead className="text-right max-md:hidden" aria-sort={ariaSort("consumerCount", sortKey, sortDir)}>
            <SortButton label="Repos" sortKey="consumerCount" current={sortKey} dir={sortDir} onClick={toggleSort} align="right" />
          </TableHead>
          <TableHead className="text-right max-md:hidden" aria-sort={ariaSort("componentCount", sortKey, sortDir)}>
            <SortButton label="Components" sortKey="componentCount" current={sortKey} dir={sortDir} onClick={toggleSort} align="right" />
          </TableHead>
          <TableHead className="text-right max-md:hidden" aria-sort={ariaSort("distinctVersionCount", sortKey, sortDir)}>
            <SortButton label="Version" sortKey="distinctVersionCount" current={sortKey} dir={sortDir} onClick={toggleSort} align="right" />
          </TableHead>
          <TableHead className="text-right max-md:after:end-3!" aria-sort={ariaSort("totalOccurrences", sortKey, sortDir)}>
            <SortButton label="Uses" sortKey="totalOccurrences" current={sortKey} dir={sortDir} onClick={toggleSort} align="right" />
          </TableHead>
          <TableHead className="text-right max-md:hidden" aria-sort={ariaSort("deprecatedCount", sortKey, sortDir)}>
            <SortButton label="Deprecated" sortKey="deprecatedCount" current={sortKey} dir={sortDir} onClick={toggleSort} align="right" />
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {visible.map(p => {
          const href = deprecatedOnly ? deprecatedComponentsHref(p.packageName) : `/packages/${encodeURIComponent(p.packageName)}`;
          return (
            <TableRow key={p.packageName}>
              <CellLink href={href} cellClassName="w-full max-w-0" className="scroll-mt-24 whitespace-normal" title={p.packageName}>
                <span className="flex flex-wrap items-center gap-x-2 gap-y-1 font-medium">
                  <span className="min-w-0 wrap-anywhere"><SlashBreaks text={p.packageName} /></span>
                  {p.tags?.length ? <TagChips tags={p.tags} /> : null}
                </span>
                <span className="flex flex-wrap items-baseline gap-x-4 text-xs/6 tabular-nums text-muted-foreground md:hidden">
                  <span>{plural(p.consumerCount, "repo")}</span>
                  <span>{plural(p.componentCount, "component")}</span>
                  {p.versionRange ? <span className="font-mono">{versionRangeLabel(p.versionRange)}</span> : <span>unversioned</span>}
                  {p.deprecatedCount > 0 ? (
                    <span className="inline-flex items-center gap-1.5 font-medium text-status-warn-text">
                      <AlertTriangle aria-hidden className="size-3.5 shrink-0" />
                      {p.deprecatedCount.toLocaleString()} deprecated in use
                    </span>
                  ) : null}
                </span>
              </CellLink>
              <CellLink href={href} tabIndex={-1} cellClassName="max-md:hidden" className="text-right tabular-nums text-muted-foreground">
                {p.consumerCount.toLocaleString()}
              </CellLink>
              <CellLink href={href} tabIndex={-1} cellClassName="max-md:hidden" className="text-right tabular-nums text-muted-foreground">
                {p.componentCount.toLocaleString()}
              </CellLink>
              <CellLink href={href} tabIndex={-1} cellClassName="max-md:hidden" className="text-right text-muted-foreground">
                <VersionCell pkg={p} />
              </CellLink>
              <CellLink href={href} tabIndex={-1} cellClassName="max-md:align-top" className="text-right font-medium tabular-nums">
                {p.totalOccurrences.toLocaleString()}
              </CellLink>
              <CellLink href={href} tabIndex={-1} cellClassName="max-md:hidden" className={`text-right tabular-nums ${p.deprecatedCount > 0 ? "font-medium text-status-warn-text" : "text-muted-foreground"}`}>
                {p.deprecatedCount.toLocaleString()}
              </CellLink>
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}

/** The oldest to the newest version in use, or a dash when none is recorded. */
function VersionCell({ pkg }: { pkg: PackageSummary }) {
  const label = versionRangeLabel(pkg.versionRange);
  if (label === null) {
    return (
      <span title="No version recorded">—</span>
    );
  }
  return (
    <span className="ms-auto block w-max max-w-40 font-mono text-xs/5 wrap-anywhere whitespace-normal tabular-nums" title={plural(pkg.distinctVersionCount, "version")}>
      {label}
    </span>
  );
}
