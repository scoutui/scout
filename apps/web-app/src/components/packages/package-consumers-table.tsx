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
import { type SortOption, SortSelect } from "@/components/ui/sort-select";
import { sortByVersion } from "@/lib/version-order";
import { packageFilterHref } from "@/lib/component-facets";
import { componentHref } from "@/lib/component-href";
import { formatAbsoluteUtc } from "@/lib/format-absolute";
import { formatChange, formatDelta, formatShortDay } from "@/lib/dashboard-format";
import { deltaTone } from "@/lib/scan-diff-view";
import { cn } from "@/lib/utils";

type SortKey = "repoId" | "version" | "occurrenceCount" | "change" | "committedAt";
// `change` is not here: its first click puts the biggest drop on top.
const DESC_KEYS: ReadonlySet<SortKey> = new Set(["occurrenceCount", "committedAt"]);

/** The repos listed before Show all. */
const FIRST_ROWS = 6;

/** The cell that carries its repo's change: the one with the most uses. */
function changeCells(cells: PackageRepoVersionCell[]): Set<PackageRepoVersionCell> {
  const byRepo = new Map<string, PackageRepoVersionCell>();
  for (const c of cells) {
    const held = byRepo.get(c.repoId);
    if (!held || c.occurrenceCount > held.occurrenceCount) byRepo.set(c.repoId, c);
  }
  return new Set(byRepo.values());
}

/**
 * Who uses a package, one row per (repo, version) cell, or one component. Each row opens it in that repo. With
 * `change`, a column shows each repo's change in uses since that day, once per repo, and a line under the table counts
 * the repos that no longer use it, so the column and that line add up to the package's change.
 */
export function PackageConsumersTable({
  cells,
  of,
  change,
}: {
  cells: PackageRepoVersionCell[];
  of: { packageName: string } | { componentId: string };
  change?: { since: string; byRepo: Readonly<Record<string, number | null>> } | undefined;
}) {
  const [all, setAll] = useState(false);
  const { sortKey, sortDir, toggleSort } = useSort<SortKey>("occurrenceCount", "desc", DESC_KEYS);
  const carriers = useMemo(() => changeCells(cells), [cells]);
  const sorted = useMemo(() => {
    if (sortKey === "version") return sortByVersion(cells, sortDir);
    return sortRows(cells, sortKey, sortDir, (c, k) => (k === "change" ? (carriers.has(c) ? change?.byRepo[c.repoId] ?? null : null) : c[k]));
  }, [cells, carriers, change, sortKey, sortDir]);
  const shownRepos = new Set(cells.map((c) => c.repoId));
  const gone = change ? Object.entries(change.byRepo).flatMap(([repoId, delta]) => (!shownRepos.has(repoId) && delta ? [delta] : [])) : [];

  const changeLabel = change ? `Change since ${formatShortDay(change.since)}` : "";
  const sortOptions: SortOption<SortKey>[] = [
    { key: "occurrenceCount", dir: "desc", label: "Most used" },
    { key: "repoId", dir: "asc", label: "Repo" },
    { key: "version", dir: "asc", label: "Version" },
    ...(change ? [{ key: "change" as const, dir: "asc" as const, label: "Biggest drop" }] : []),
    { key: "committedAt", dir: "desc", label: "Latest commit" },
  ];

  if (cells.length === 0) {
    return <p className="mt-2 text-sm text-muted-foreground">No repos use this package yet.</p>;
  }

  return (
    <>
    <SortSelect options={sortOptions} sortKey={sortKey} sortDir={sortDir} onToggle={toggleSort} className="mt-2 sm:hidden" />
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
          {change ? (
            <TableHead className="text-right whitespace-nowrap lg:min-w-36" aria-sort={ariaSort("change", sortKey, sortDir)}>
              <SortButton label={`Since ${formatShortDay(change.since)}`} title={changeLabel} sortKey="change" current={sortKey} dir={sortDir} onClick={toggleSort} align="right" />
            </TableHead>
          ) : null}
          <TableHead className="text-right" aria-sort={ariaSort("committedAt", sortKey, sortDir)}>
            <SortButton label="Commit" sortKey="committedAt" current={sortKey} dir={sortDir} onClick={toggleSort} align="right" />
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody className="max-sm:*:border-b">
        {(all ? sorted : sorted.slice(0, FIRST_ROWS)).map(c => {
          const href = "packageName" in of ? packageFilterHref(c.repoId, of.packageName) : componentHref(c.repoId, of.componentId);
          const committed = formatShortDay(c.committedAt);
          const carries = carriers.has(c);
          const delta = carries ? change?.byRepo[c.repoId] ?? null : null;
          return (
            <TableRow key={`${c.repoId}\0${c.version ?? ""}`}>
              <CellLink href={href} cellClassName="w-full max-w-0" title={c.repoId} className="flex scroll-mt-24 flex-wrap items-baseline gap-x-2 max-sm:ps-0 max-sm:whitespace-normal">
                <span className="min-w-0 font-medium max-sm:wrap-anywhere sm:truncate"><SlashBreaks text={c.repoId} /></span>
                <span className="flex flex-wrap items-baseline gap-x-2 text-xs tabular-nums text-muted-foreground sm:hidden">
                  {c.version ? <span className="font-mono">{c.version}</span> : null}
                  <span>{committed}</span>
                  {change && delta !== null ? <span>{formatChange(delta)} since {formatShortDay(change.since)}</span> : null}
                </span>
              </CellLink>
              <CellLink href={href} tabIndex={-1} cellClassName="max-sm:hidden" className="font-mono text-xs/5 tabular-nums text-muted-foreground">
                <span className="block w-max max-w-32 wrap-anywhere whitespace-normal">{c.version ?? "—"}</span>
              </CellLink>
              <CellLink href={href} tabIndex={-1} cellClassName="max-sm:align-top" className="text-right font-medium tabular-nums max-sm:pe-0">
                {c.occurrenceCount.toLocaleString()}
                <span className="sr-only sm:hidden"> {c.occurrenceCount === 1 ? "use" : "uses"}</span>
              </CellLink>
              {change ? (
                <CellLink
                  href={href}
                  tabIndex={-1}
                  cellClassName="max-sm:hidden"
                  className={cn("text-right tabular-nums", delta ? deltaTone(delta, false) : "text-faint")}
                  {...(carries ? {} : { title: "Counted on this repo's other row" })}
                >
                  <span aria-hidden>{formatDelta(delta, "count")}</span>
                  <span className="sr-only">{!carries ? "counted on this repo's other row" : delta === null ? "unknown" : formatChange(delta)}</span>
                </CellLink>
              ) : null}
              <CellLink href={href} tabIndex={-1} cellClassName="max-sm:hidden" className="text-right tabular-nums text-muted-foreground" title={formatAbsoluteUtc(c.committedAt)}>
                {committed}
              </CellLink>
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
    {change && gone.length > 0 ? (
      <p className="pt-1 text-sm text-muted-foreground tabular-nums">
        {gone.length.toLocaleString()} {gone.length === 1 ? "repo" : "repos"} gone since {formatShortDay(change.since)} · {formatDelta(gone.reduce((sum, delta) => sum + delta, 0), "count")}
      </p>
    ) : null}
    {sorted.length > FIRST_ROWS ? (
      <Button variant="ghost" size="xs" aria-expanded={all} onClick={() => setAll(!all)} className="-mx-2 mt-1 text-muted-foreground">
        {all ? "Show fewer" : `Show all ${sorted.length.toLocaleString()}`}
      </Button>
    ) : null}
    </>
  );
}
