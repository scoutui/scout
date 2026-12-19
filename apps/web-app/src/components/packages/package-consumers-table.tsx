"use client";
import { useMemo } from "react";
import type { PackageRepoVersionCell } from "@scoutui/web-shared";
import { plural } from "@scoutui/web-shared/client";
import {
  Table,
  TableBody,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { CellLink } from "@/components/ui/cell-link";
import { SlashBreaks } from "@/components/dashboards/cohort-label";
import { SortButton, ariaSort, sortRows, useSort } from "@/components/ui/sortable";
import { sortByVersion } from "@/lib/version-order";
import { packageFilterHref } from "@/lib/component-facets";
import { formatAbsoluteUtc } from "@/lib/format-absolute";
import { relativeTime } from "@/lib/relative-time";
import { SeparatorDot } from "@/components/ui/separator-dot";

type SortKey = "repoId" | "version" | "occurrenceCount" | "committedAt";
const DESC_KEYS: ReadonlySet<SortKey> = new Set(["occurrenceCount", "committedAt"]);

/** Who consumes this package: one row per (repo, version) cell, the same shape
 *  at one consumer or fifty. */
export function PackageConsumersTable({
  cells,
  packageName,
}: {
  cells: PackageRepoVersionCell[];
  packageName: string;
}) {
  const { sortKey, sortDir, toggleSort } = useSort<SortKey>("occurrenceCount", "desc", DESC_KEYS);
  const sorted = useMemo(
    () => (sortKey === "version" ? sortByVersion(cells, sortDir) : sortRows(cells, sortKey, sortDir, (c, k) => c[k])),
    [cells, sortKey, sortDir],
  );

  if (cells.length === 0) {
    return <p className="text-sm text-muted-foreground">No repos use this package yet.</p>;
  }

  return (
    <div className="panel overflow-hidden">
      <Table containerClassName="max-h-[70vh] overflow-y-auto">
        <TableHeader className="sticky top-0 z-10 hidden sm:table-header-group">
          <TableRow>
            <TableHead className="w-full" aria-sort={ariaSort("repoId", sortKey, sortDir)}>
              <SortButton label="Repo" sortKey="repoId" current={sortKey} dir={sortDir} onClick={toggleSort} />
            </TableHead>
            <TableHead className="whitespace-nowrap" aria-sort={ariaSort("version", sortKey, sortDir)}>
              <SortButton label="Version" sortKey="version" current={sortKey} dir={sortDir} onClick={toggleSort} />
            </TableHead>
            <TableHead className="whitespace-nowrap text-right" aria-sort={ariaSort("occurrenceCount", sortKey, sortDir)}>
              <SortButton label="Uses" sortKey="occurrenceCount" current={sortKey} dir={sortDir} onClick={toggleSort} align="right" />
            </TableHead>
            <TableHead className="whitespace-nowrap text-right pr-3" aria-sort={ariaSort("committedAt", sortKey, sortDir)}>
              <SortButton label="Committed" sortKey="committedAt" current={sortKey} dir={sortDir} onClick={toggleSort} align="right" />
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody className="max-sm:divide-y">
          {sorted.map(c => {
            const href = packageFilterHref(c.repoId, packageName);
            return (
              <TableRow key={`${c.repoId}\0${c.version ?? ""}`} className="cursor-pointer hover:bg-muted/50">
                <CellLink href={href} cellClassName="w-full max-w-0" title={c.repoId}>
                  <span className="block text-code max-sm:whitespace-normal max-sm:wrap-anywhere sm:truncate"><SlashBreaks text={c.repoId} /></span>
                  <span className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 whitespace-normal text-xs tabular-nums text-muted-foreground sm:hidden">
                    <span className="font-mono">{c.version ?? "unversioned"}</span>
                    <SeparatorDot />
                    <span>{plural(c.occurrenceCount, "use")}</span>
                    <SeparatorDot />
                    <span>{relativeTime(c.committedAt)}</span>
                  </span>
                </CellLink>
                <CellLink href={href} tabIndex={-1} cellClassName="hidden sm:table-cell" className="font-mono text-xs tabular-nums text-muted-foreground">
                  {c.version ?? "—"}
                </CellLink>
                <CellLink href={href} tabIndex={-1} cellClassName="hidden sm:table-cell" className="text-right tabular-nums">
                  {c.occurrenceCount.toLocaleString()}
                </CellLink>
                <CellLink
                  href={href}
                  tabIndex={-1}
                  cellClassName="hidden pr-1 sm:table-cell"
                  className="text-right text-xs text-muted-foreground"
                  title={formatAbsoluteUtc(c.committedAt)}
                >
                  {relativeTime(c.committedAt)}
                </CellLink>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}
