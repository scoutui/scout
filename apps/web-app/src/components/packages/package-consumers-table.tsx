"use client";
import { useMemo, useState } from "react";
import type { PackageRepoVersionCell } from "@scoutui/web-shared";
import {
  Table,
  TableBody,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { CellLink } from "@/components/ui/cell-link";
import { SlashBreaks } from "@/components/dashboards/cohort-label";
import { SortButton, ariaSort, sortRows, useSort } from "@/components/ui/sortable";
import { sortByVersion } from "@/lib/version-order";
import { packageFilterHref } from "@/lib/component-facets";
import { componentHref } from "@/lib/component-href";
import { formatAbsoluteUtc } from "@/lib/format-absolute";
import { formatShortDay } from "@/lib/dashboard-format";

type SortKey = "repoId" | "version" | "occurrenceCount" | "committedAt";
const DESC_KEYS: ReadonlySet<SortKey> = new Set(["occurrenceCount", "committedAt"]);

/** As many rows as fit beside the chart of uses. */
const FIRST_ROWS = 6;

/** Who uses a package, one row per (repo, version) cell, or one component. Each row opens it in that repo. */
export function PackageConsumersTable({
  cells,
  of,
}: {
  cells: PackageRepoVersionCell[];
  of: { packageName: string } | { componentId: string };
}) {
  const [all, setAll] = useState(false);
  const { sortKey, sortDir, toggleSort } = useSort<SortKey>("occurrenceCount", "desc", DESC_KEYS);
  const sorted = useMemo(
    () => (sortKey === "version" ? sortByVersion(cells, sortDir) : sortRows(cells, sortKey, sortDir, (c, k) => c[k])),
    [cells, sortKey, sortDir],
  );

  if (cells.length === 0) {
    return <p className="mt-2 text-sm text-muted-foreground">No repos use this package yet.</p>;
  }

  return (
    <>
    <Table flush containerClassName="max-sm:mx-0">
      <TableHeader className="pin-under-top-bar z-20 hidden sm:table-header-group">
        <TableRow>
          <TableHead className="w-full" aria-sort={ariaSort("repoId", sortKey, sortDir)}>
            <SortButton label="Repo" sortKey="repoId" current={sortKey} dir={sortDir} onClick={toggleSort} />
          </TableHead>
          <TableHead aria-sort={ariaSort("version", sortKey, sortDir)}>
            <SortButton label="Version" sortKey="version" current={sortKey} dir={sortDir} onClick={toggleSort} />
          </TableHead>
          <TableHead className="text-right" aria-sort={ariaSort("occurrenceCount", sortKey, sortDir)}>
            <SortButton label="Uses" sortKey="occurrenceCount" current={sortKey} dir={sortDir} onClick={toggleSort} align="right" />
          </TableHead>
          <TableHead className="text-right" aria-sort={ariaSort("committedAt", sortKey, sortDir)}>
            <SortButton label="Commit" sortKey="committedAt" current={sortKey} dir={sortDir} onClick={toggleSort} align="right" />
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody className="max-sm:*:border-b">
        {(all ? sorted : sorted.slice(0, FIRST_ROWS)).map(c => {
          const href = "packageName" in of ? packageFilterHref(c.repoId, of.packageName) : componentHref(c.repoId, of.componentId);
          const committed = formatShortDay(c.committedAt);
          return (
            <TableRow key={`${c.repoId}\0${c.version ?? ""}`}>
              <CellLink href={href} cellClassName="w-full max-w-0" title={c.repoId} className="flex scroll-mt-24 flex-wrap items-baseline gap-x-2 max-sm:ps-0 max-sm:whitespace-normal">
                <span className="min-w-0 font-medium max-sm:wrap-anywhere sm:truncate"><SlashBreaks text={c.repoId} /></span>
                <span className="flex flex-wrap items-baseline gap-x-2 text-xs tabular-nums text-muted-foreground sm:hidden">
                  {c.version ? <span className="font-mono">{c.version}</span> : null}
                  <span>{committed}</span>
                </span>
              </CellLink>
              <CellLink href={href} tabIndex={-1} cellClassName="max-sm:hidden" className="font-mono text-xs/5 tabular-nums text-muted-foreground">
                <span className="block w-max max-w-32 wrap-anywhere whitespace-normal">{c.version ?? "—"}</span>
              </CellLink>
              <CellLink href={href} tabIndex={-1} cellClassName="max-sm:align-top" className="text-right font-medium tabular-nums max-sm:pe-0">
                {c.occurrenceCount.toLocaleString()}
                <span className="sr-only sm:hidden"> {c.occurrenceCount === 1 ? "use" : "uses"}</span>
              </CellLink>
              <CellLink href={href} tabIndex={-1} cellClassName="max-sm:hidden" className="text-right tabular-nums text-muted-foreground" title={formatAbsoluteUtc(c.committedAt)}>
                {committed}
              </CellLink>
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
    {sorted.length > FIRST_ROWS ? (
      <Button variant="ghost" size="xs" aria-expanded={all} onClick={() => setAll(!all)} className="-mx-2 mt-1 text-muted-foreground">
        {all ? "Show fewer" : `Show all ${sorted.length.toLocaleString()}`}
      </Button>
    ) : null}
    </>
  );
}
