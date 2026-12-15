"use client";
import { Fragment, type ReactNode, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight, ChevronDown, } from "lucide-react";
import type { CohortSeries } from "@scoutui/web-shared";
import { buttonVariants } from "@/components/ui/button";
import { SearchInput } from "@/components/ui/search-input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { SortButton, ariaSort, sortRows, useSort } from "@/components/ui/sortable";
import { searchedSeries } from "@/lib/dashboard-chart-data";
import { dayTickFormatter, distinctPaths, formatDelta, formatMetric, seriesChangeDirection, splitCohortLabel } from "@/lib/dashboard-format";
import type { UsedComponent } from "@/lib/derived-dashboards";
import { componentHref } from "@/lib/component-href";
import { cn } from "@/lib/utils";
import { CohortLabelText, SlashBreaks } from "@/components/dashboards/cohort-label";
import { CohortSwatch } from "@/components/dashboards/cohort-swatch";

type SortKey = "label" | "value" | "delta";
const NUMERIC: ReadonlySet<SortKey> = new Set(["value", "delta"]);

// Past this many series the table shows its first rows, with Show all and a search.
const FIRST_ROWS = 10;
// How far the pointer moves between press and release, in px, before a click on a row counts as the end of a drag.
const DRAG = 4;
// The Change heading wraps in a table narrower than 42rem.
const CHANGE_HEAD = "text-right @max-2xl:h-auto @max-2xl:py-1.5 @max-2xl:whitespace-normal @max-2xl:[&_span]:whitespace-normal";

/** Each series' change by `cohortKey`, since `since` in epoch ms. With `byRole`, each is coloured by the way its series' role should move. */
export type SeriesChange = { since: number; byKey: Readonly<Record<string, number | null>>; byRole?: boolean | undefined };

/** The components `repoId` still uses behind each series, by `cohortKey`. */
export type SeriesComponents = { repoId: string; byKey: Readonly<Record<string, UsedComponent[]>> };

/**
 * The chart builder's part of each row, by `cohortKey`: whether its name reads muted, a `note` under its name and the
 * `actions` in its last cell.
 */
export type AddedRows = (cohortKey: string) => { muted: boolean; note: ReactNode; actions: ReactNode };

/** The chart builder's series table scrolls past about ten rows, its headings held at the top. */
export const ADDED_SCROLL = "max-h-104 overflow-y-auto scroll-pt-9";

/**
 * A trend chart's legend as a table: each series with its latest value, sortable by
 * either column, most first to start. Hovering a row, or focusing anything in it, highlights its line; clicking
 * anywhere in its row shows only that line, and clicking it again shows every line; a click that ends a drag of more
 * than DRAG px that selected text does neither. With `change`, a Change column shows each
 * series' change since the day it names, and in a narrow table each change sits under its series' latest value, with
 * its heading under that column's; with `change.byRole`, green where an old component went down or its replacement
 * went up and red the other way. With `paths`, a row whose name another row shares shows the part of its
 * component's path that tells the rows apart. With `onQueryChange`, past FIRST_ROWS series the table
 * lists the first FIRST_ROWS rows in its sort, with a Show all button and a search, `query`, by component or package
 * name that lists every match. The row of a line shown on its own stays in the table whatever the search or Show all.
 * Without `onToggle`, rows show nothing on a click. While the page scrolls, the column headings stay under the top bar.
 * With `added`, the rows start in the order given with no column sorted, a row with no points shows nothing on a click,
 * each row ends with the actions `added` gives it, and the table scrolls on its own as ADDED_SCROLL says.
 * With `used`, a Files column counts the files a series' component is used in, and its row ends with Open usage. A
 * series of several components, or of one its name doesn't say, lists each in a row under its own, in the same sort.
 */
export function TrendLegendTable({
  series,
  colors,
  deprecatedOnly,
  metric,
  change,
  paths = {},
  query = "",
  onQueryChange,
  shown,
  onToggle,
  onHover,
  added,
  used,
}: {
  series: CohortSeries[];
  colors: ReadonlyMap<string, string>;
  deprecatedOnly: ReadonlySet<string>;
  metric: "count" | "share";
  change?: SeriesChange | undefined;
  paths?: Readonly<Record<string, string>> | undefined;
  query?: string | undefined;
  onQueryChange?: ((query: string) => void) | undefined;
  shown: string | null;
  onToggle?: ((cohortKey: string) => void) | undefined;
  onHover?: ((cohortKey: string | null) => void) | undefined;
  added?: AddedRows | undefined;
  used?: SeriesComponents | undefined;
}) {
  const { sortKey, sortDir, toggleSort } = useSort<SortKey, SortKey | null>(added ? null : "value", "desc", NUMERIC);
  const [expanded, setExpanded] = useState(false);
  const pressedAt = useRef({ x: 0, y: 0 });
  const latest = series.map((s) => ({ ...s, value: s.points[s.points.length - 1]?.value ?? null, delta: change?.byKey[s.cohortKey] ?? null }));
  const sorted = sortKey === null ? latest : sortRows(latest, sortKey, sortDir, (s, k) => (k === "label" ? s.label : k === "delta" ? s.delta : s.value));
  const hasDelta = latest.some((s) => s.delta !== null);
  const last = Math.max(...series.flatMap((s) => s.points.map((p) => Date.parse(p.t))));
  const since = change ? dayTickFormatter([change.since, last])(change.since) : "";
  const changeHeading = `Change since ${since}`;
  // No-break spaces keep the date on one line when the heading wraps.
  const changeLabel = `Change since ${since.replaceAll(" ", "\u00a0")}`;
  const changeSort = (label: string) => (
    <SortButton label={label} title={changeHeading} sortKey="delta" current={sortKey} dir={sortDir} onClick={toggleSort} align="right" />
  );
  const shownPaths = distinctPaths(series, paths);
  const capped = onQueryChange !== undefined && series.length > FIRST_ROWS;
  const searching = query.trim() !== "";
  const matched = new Set(searchedSeries(series, query)?.map((s) => s.cohortKey));
  const rows = sorted.filter((s, i) =>
    s.cohortKey === shown || (searching ? matched.has(s.cohortKey) : !capped || expanded || i < FIRST_ROWS),
  );

  return (
    <div className="mt-3">
      {capped ? (
        <SearchInput
          type="search"
          aria-label="Search series by component or package name"
          value={query}
          onValueChange={(value) => onQueryChange?.(value)}
          placeholder={`Search ${series.length.toLocaleString()} series…`}
          className="mb-2 max-w-sm"
        />
      ) : null}
      <Table containerClassName={cn("@container overflow-x-clip", added && ADDED_SCROLL)} className="@max-md:[&_td]:px-2 @max-md:[&_th]:px-2 @max-2xl:[&_th]:align-bottom @max-2xl:[&_th]:pb-1.5 @max-2xl:[&_th_button]:items-end">
        <TableHeader className={cn(added ? "sticky top-0" : "pin-under-top-bar", "z-20")}>
          <TableRow className={cn(hasDelta && "@max-md:border-b-0!")}>
            <TableHead rowSpan={hasDelta ? 2 : undefined} aria-sort={ariaSort("label", sortKey, sortDir)}>
              <SortButton label="Name" sortKey="label" current={sortKey} dir={sortDir} onClick={toggleSort} />
            </TableHead>
            <TableHead className={cn("text-right", hasDelta && "@max-md:h-auto @max-md:pb-0!")} aria-sort={ariaSort("value", sortKey, sortDir)}>
              <SortButton
                label={metric === "share" ? "% of uses" : "Uses"}
                sortKey="value"
                current={sortKey}
                dir={sortDir}
                onClick={toggleSort}
                align="right"
              />
            </TableHead>
            {hasDelta ? (
              <TableHead className={cn(CHANGE_HEAD, "@max-md:hidden")} aria-sort={ariaSort("delta", sortKey, sortDir)}>
                {changeSort(changeLabel)}
              </TableHead>
            ) : null}
            {used ? (
              <>
                <TableHead rowSpan={hasDelta ? 2 : undefined} className="text-right">Files</TableHead>
                <TableHead rowSpan={hasDelta ? 2 : undefined}>
                  <span className="sr-only">Usage</span>
                </TableHead>
              </>
            ) : null}
            {added ? (
              <TableHead rowSpan={hasDelta ? 2 : undefined}>
                <span className="sr-only">Actions</span>
              </TableHead>
            ) : null}
          </TableRow>
          {hasDelta ? (
            <TableRow className="hidden @max-md:table-row">
              <TableHead className="h-auto text-right" aria-sort={ariaSort("delta", sortKey, sortDir)}>
                {changeSort("Change")}
              </TableHead>
            </TableRow>
          ) : null}
        </TableHeader>
        <TableBody>
          {rows.map((s) => {
            const path = shownPaths.get(s.cohortKey);
            const direction = change?.byRole ? seriesChangeDirection(s.delta, s.role, metric) : "none";
            const tone = direction === "backward" ? "font-medium text-status-err" : direction === "forward" ? "font-medium text-status-ok" : "text-muted-foreground";
            const extra = added?.(s.cohortKey);
            const components = used?.byKey[s.cohortKey] ?? [];
            const named = components.length === 1 && components[0]?.displayName === splitCohortLabel(s.label).name ? components[0] : null;
            const toggle = onToggle && !(added && s.points.length === 0) ? onToggle : undefined;
            const name = (
              <>
                <CohortSwatch cohortKey={s.cohortKey} color={colors.get(s.cohortKey) ?? ""} role={s.role} />
                <span className="flex min-w-0 flex-col">
                  <CohortLabelText
                    label={s.label}
                    deprecatedOnly={deprecatedOnly.has(s.cohortKey)}
                    className={cn("text-xs @max-2xl:flex-col @max-2xl:items-stretch @max-2xl:gap-0 @max-2xl:*:whitespace-normal @max-2xl:*:first:wrap-anywhere", extra?.muted && "font-sans text-muted-foreground")}
                  />
                  <PathNote path={path} title={paths[s.cohortKey]} />
                  {extra?.note}
                </span>
              </>
            );
            return (
              <Fragment key={s.cohortKey}>
                <TableRow
                  onMouseDown={(event) => {
                    pressedAt.current = { x: event.clientX, y: event.clientY };
                  }}
                  onClick={
                    toggle
                      ? (event) => {
                          const dragged = event.detail > 0 && Math.hypot(event.clientX - pressedAt.current.x, event.clientY - pressedAt.current.y) > DRAG;
                          if (dragged && window.getSelection()?.isCollapsed === false) return;
                          toggle(s.cohortKey);
                        }
                      : undefined
                  }
                  onMouseEnter={() => onHover?.(s.cohortKey)}
                  onMouseLeave={() => onHover?.(null)}
                  onFocus={() => onHover?.(s.cohortKey)}
                  onBlur={() => onHover?.(null)}
                  className={cn(
                    "transition-opacity duration-200 pointer-coarse:h-11",
                    toggle && "cursor-pointer",
                    shown !== null && shown !== s.cohortKey && "opacity-40",
                  )}
                >
                  <TableCell className="max-w-0 w-full">
                    {toggle ? (
                      <button
                        type="button"
                        aria-pressed={shown === s.cohortKey}
                        className="flex w-full min-w-0 cursor-pointer items-center gap-2 rounded-sm text-left"
                      >
                        {name}
                      </button>
                    ) : (
                      <span className="flex w-full min-w-0 items-center gap-2">{name}</span>
                    )}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {s.value === null ? "—" : formatMetric(s.value, metric)}
                    {hasDelta ? <div className={cn("hidden text-xs @max-md:block", tone)}>{formatDelta(s.delta, metric)}</div> : null}
                  </TableCell>
                  {hasDelta ? <TableCell className={cn("text-right tabular-nums @max-md:hidden", tone)}>{formatDelta(s.delta, metric)}</TableCell> : null}
                  {used ? <UsageCells repoId={used.repoId} component={named} /> : null}
                  {extra ? (
                    // Clicks here, including in a menu it opens, never reach the row's own click.
                    <TableCell className="w-px py-0 whitespace-nowrap" onClick={(event) => event.stopPropagation()}>
                      {extra.actions}
                    </TableCell>
                  ) : null}
                </TableRow>
                {used && !named ? (
                  <ComponentRows
                    repoId={used.repoId}
                    components={sortRows(components, sortKey ?? "value", sortDir, (c, k) => (k === "label" ? c.displayName : k === "value" ? c.occurrenceCount : null))}
                    hasDelta={hasDelta}
                    dimmed={shown !== null && shown !== s.cohortKey}
                  />
                ) : null}
              </Fragment>
            );
          })}
          {searching && matched.size === 0 ? (
            <TableRow>
              <TableCell colSpan={2 + (hasDelta ? 1 : 0) + (used ? 2 : 0)} className="py-6 text-center text-muted-foreground">
                No series match <span className="font-mono">{query.trim()}</span>.
              </TableCell>
            </TableRow>
          ) : null}
        </TableBody>
      </Table>
      {capped && !searching ? (
        <button
          type="button"
          aria-expanded={expanded}
          onClick={() => setExpanded(!expanded)}
          className="mt-2 inline-flex h-7 cursor-pointer items-center gap-1 rounded-md px-2 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          <ChevronDown aria-hidden className={cn("size-3.5 transition-transform motion-reduce:transition-none", expanded && "rotate-180")} />
          {expanded ? "Show fewer" : `Show all ${series.length.toLocaleString()}`}
        </button>
      ) : null}
    </div>
  );
}

/** The part of a row's path that tells it from a same-named row's, under its name. */
function PathNote({ path, title }: { path: string | undefined; title: string | null | undefined }) {
  if (path === undefined) return null;
  return (
    <span className="font-mono text-xs whitespace-normal text-muted-foreground wrap-anywhere" title={title ?? undefined}>
      <SlashBreaks text={path} />
    </span>
  );
}

/** How many files a component is used in, and a link to its usage that leaves the lines shown as they are; both empty with no component. */
function UsageCells({ repoId, component }: { repoId: string; component: UsedComponent | null | undefined }) {
  return (
    <>
      <TableCell className="text-right tabular-nums">{component?.fileCount.toLocaleString()}</TableCell>
      <TableCell className="w-px py-0 text-right">
        {component ? (
          <Link
            href={componentHref(repoId, component.componentId)}
            onClick={(event) => event.stopPropagation()}
            className={cn(buttonVariants({ variant: "ghost", size: "xs" }), "relative pointer-coarse:min-h-11 pointer-coarse:min-w-11")}
          >
            <span className="@max-md:sr-only">Open usage</span>
            <span className="sr-only"> of {component.displayName}</span>
            <ArrowRight aria-hidden />
          </Link>
        ) : null}
      </TableCell>
    </>
  );
}

/** A row for each component a series counts, under the series' own row. */
function ComponentRows({ repoId, components, hasDelta, dimmed }: { repoId: string; components: UsedComponent[]; hasDelta: boolean; dimmed: boolean }) {
  const paths = distinctPaths(
    components.map((c) => ({ cohortKey: c.componentId, label: c.displayName })),
    Object.fromEntries(components.flatMap((c) => (c.disambiguator === null ? [] : [[c.componentId, c.disambiguator]]))),
  );
  return components.map((c) => (
    <TableRow key={c.componentId} className={cn("transition-opacity duration-200", dimmed && "opacity-40")}>
      <TableCell className="w-full max-w-0">
        <span className="flex min-w-0 flex-col pl-6 font-mono text-xs whitespace-normal wrap-anywhere">
          {c.displayName}
          <PathNote path={paths.get(c.componentId)} title={c.disambiguator} />
        </span>
      </TableCell>
      <TableCell className="text-right tabular-nums">{c.occurrenceCount.toLocaleString()}</TableCell>
      {hasDelta ? <TableCell className="text-right text-muted-foreground @max-md:hidden">—</TableCell> : null}
      <UsageCells repoId={repoId} component={c} />
    </TableRow>
  ));
}
