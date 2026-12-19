"use client";
import { useMemo } from "react";
import type { CrossRepoUsage } from "@scoutui/web-shared";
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
import { formatAbsoluteUtc } from "@/lib/format-absolute";
import { relativeTime } from "@/lib/relative-time";

type SortKey = "repoId" | "version" | "occurrenceCount" | "deprecated" | "committedAt";
const DESC_KEYS: ReadonlySet<SortKey> = new Set(["occurrenceCount", "committedAt"]);

export function CrossRepoUsedInTable({
  componentId,
  usages,
}: {
  componentId: string;
  usages: CrossRepoUsage[];
}) {
  const { sortKey, sortDir, toggleSort } = useSort<SortKey>("occurrenceCount", "desc", DESC_KEYS);
  const sorted = useMemo(
    () =>
      sortKey === "version"
        ? sortByVersion(usages, sortDir)
        : sortRows(usages, sortKey, sortDir, (u, k) => (k === "deprecated" ? (u.deprecated ? 1 : 0) : u[k])),
    [usages, sortKey, sortDir],
  );

  return (
      <Table flush containerClassName="max-sm:[&_th:nth-child(3)]:after:end-3">
        <TableHeader className="pin-under-top-bar z-10">
          <TableRow>
            <TableHead className="w-full" aria-sort={ariaSort("repoId", sortKey, sortDir)}>
              <SortButton label="Repo" sortKey="repoId" current={sortKey} dir={sortDir} onClick={toggleSort} />
            </TableHead>
            <TableHead className="max-sm:hidden" aria-sort={ariaSort("version", sortKey, sortDir)}>
              <SortButton label="Version" sortKey="version" current={sortKey} dir={sortDir} onClick={toggleSort} />
            </TableHead>
            <TableHead className="text-right" aria-sort={ariaSort("occurrenceCount", sortKey, sortDir)}>
              <SortButton label="Uses" sortKey="occurrenceCount" current={sortKey} dir={sortDir} onClick={toggleSort} align="right" />
            </TableHead>
            <TableHead className="text-right max-sm:hidden" aria-sort={ariaSort("deprecated", sortKey, sortDir)}>
              <SortButton label="Deprecated" sortKey="deprecated" current={sortKey} dir={sortDir} onClick={toggleSort} align="right" />
            </TableHead>
            <TableHead className="text-right max-sm:hidden" aria-sort={ariaSort("committedAt", sortKey, sortDir)}>
              <SortButton label="Committed" sortKey="committedAt" current={sortKey} dir={sortDir} onClick={toggleSort} align="right" />
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {sorted.map(u => {
            const href = `/repos/${encodeURIComponent(u.repoId)}/components/${encodeURIComponent(componentId)}`;
            return (
              <TableRow key={u.repoId}>
                <CellLink href={href} cellClassName="w-full max-w-0 align-baseline" title={u.repoId}>
                  <span className="block font-medium max-sm:whitespace-normal max-sm:wrap-anywhere sm:truncate"><SlashBreaks text={u.repoId} /></span>
                  <span className="flex flex-wrap items-baseline gap-x-4 whitespace-normal text-xs tabular-nums text-muted-foreground sm:hidden">
                    <span className="font-mono">{u.version ?? "unversioned"}</span>
                    {u.deprecated ? <span className="font-medium text-status-warn-text">deprecated</span> : null}
                    <span>{relativeTime(u.committedAt)}</span>
                  </span>
                </CellLink>
                <CellLink href={href} tabIndex={-1} cellClassName="align-baseline max-sm:hidden" className="font-mono text-xs tabular-nums text-muted-foreground">
                  {u.version ?? "—"}
                </CellLink>
                <CellLink href={href} tabIndex={-1} cellClassName="align-baseline" className="text-right font-medium tabular-nums">
                  {u.occurrenceCount.toLocaleString()}
                </CellLink>
                <CellLink
                  href={href}
                  tabIndex={-1}
                  cellClassName="align-baseline max-sm:hidden"
                  className={`text-right text-xs ${u.deprecated ? "font-medium text-status-warn-text" : "text-muted-foreground"}`}
                >
                  {u.deprecated ? "deprecated" : "—"}
                </CellLink>
                <CellLink
                  href={href}
                  tabIndex={-1}
                  cellClassName="align-baseline max-sm:hidden"
                  className="text-right text-xs text-muted-foreground"
                  title={formatAbsoluteUtc(u.committedAt)}
                >
                  {relativeTime(u.committedAt)}
                </CellLink>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
  );
}
