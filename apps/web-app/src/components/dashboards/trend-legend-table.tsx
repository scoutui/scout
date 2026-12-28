"use client";
import { Fragment, type ReactNode, useId, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight, ChevronDown } from "lucide-react";
import type { CohortSeries } from "@scoutui/web-shared";
import { Button, buttonVariants } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { SearchInput } from "@/components/ui/search-input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableRowButton } from "@/components/ui/table";
import { SortButton, ariaSort, sortRows, useSort } from "@/components/ui/sortable";
import { LINE_LIMIT, searchedSeries } from "@/lib/dashboard-chart-data";
import { METRIC_LABEL, dayTickFormatter, distinctPaths, formatChangeArrow, formatDelta, formatMetric, seriesChangeDirection, splitCohortLabel } from "@/lib/dashboard-format";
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

/** A table name's label: where the table is narrow its package goes under its name, and both wrap. */
export const STACKED_LABEL = "@max-2xl:flex-col @max-2xl:items-stretch @max-2xl:gap-0 @max-2xl:*:whitespace-normal @max-2xl:*:first:wrap-anywhere";

/** Each series' change by `cohortKey`, since `since` in epoch ms. With `byRole`, each is coloured by the way its series' role should move. */
export type SeriesChange = { since: number; byKey: Readonly<Record<string, number | null>>; byRole?: boolean | undefined };

/** The components `repoId` still uses behind each series, by `cohortKey`. */
export type SeriesComponents = { repoId: string; byKey: Readonly<Record<string, UsedComponent[]>> };

/**
 * The lines a chart of more than five series draws, by `cohortKey`, and how a tick draws or hides one. With
 * `drawable`, only those series can be drawn or counted; the rest are listed with a held tick.
 */
export type LineTicks = { drawn: readonly string[]; onTick: (cohortKey: string) => void; drawable?: readonly string[] | undefined };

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
 * series' change since the day it names, which a narrow table leaves out of the heading; with `change.byRole`, an arrow
 * and a number, green where an old component went down or its replacement
 * went up and red the other way. With `paths`, a row whose name another row shares shows the part of its
 * component's path that tells the rows apart. With `onQueryChange`, past FIRST_ROWS series the table
 * lists the first FIRST_ROWS rows in its sort, with a Show all button and a search, `query`, by component or package
 * name that lists every match. The row of a line shown on its own stays in the table whatever the search or Show all.
 * Without `onToggle`, rows show nothing on a click. While the page scrolls, the column headings stay under the top bar.
 * With `added`, the rows start in the order given with no column sorted, a row with no points shows nothing on a click,
 * each row ends with the actions `added` gives it, and the table scrolls on its own as ADDED_SCROLL says.
 * With `used`, a Files column counts the files a series' component is used in, and its row ends with Open usage. A
 * series of several components, or of one its name doesn't say, lists each in a row under its own, in the same sort.
 * With `lines`, each row starts with a tick that draws or hides its line, and a line above the table says how many are
 * drawn. While LINE_LIMIT are drawn the other ticks are held, and so is the tick of the last line drawn. A ticked row
 * stays among the first FIRST_ROWS rows, and so does a row unticked there until a search, a sort or Show all; an
 * unticked row has no colour.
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
  lines,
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
  lines?: LineTicks | undefined;
}) {
  const { sortKey, sortDir, toggleSort } = useSort<SortKey, SortKey | null>(added ? null : "value", "desc", NUMERIC);
  const [expanded, setExpanded] = useState(false);
  const [kept, setKept] = useState<readonly string[]>([]);
  const sortBy = (key: SortKey) => {
    setKept([]);
    toggleSort(key);
  };
  const pressedAt = useRef({ x: 0, y: 0 });
  const tickId = useId();
  const latest = series.map((s) => ({ ...s, value: s.points[s.points.length - 1]?.value ?? null, delta: change?.byKey[s.cohortKey] ?? null }));
  const sorted = sortKey === null ? latest : sortRows(latest, sortKey, sortDir, (s, k) => (k === "label" ? s.label : k === "delta" ? s.delta : s.value));
  const hasDelta = latest.some((s) => s.delta !== null);
  const last = Math.max(...series.flatMap((s) => s.points.map((p) => Date.parse(p.t))));
  const since = change ? dayTickFormatter([change.since, last])(change.since) : "";
  const shownPaths = distinctPaths(series, paths);
  const capped = onQueryChange !== undefined && series.length > FIRST_ROWS;
  const searching = query.trim() !== "";
  const matched = new Set(searchedSeries(series, query)?.map((s) => s.cohortKey));
  const rows = sorted.filter((s, i) =>
    s.cohortKey === shown || (searching ? matched.has(s.cohortKey) : !capped || expanded || i < FIRST_ROWS || lines?.drawn.includes(s.cohortKey) || kept.includes(s.cohortKey)),
  );
  const drawnCount = lines ? series.filter((s) => lines.drawn.includes(s.cohortKey)).length : 0;

  return (
    <div className="@container mt-4 sm:mt-8">
      {capped || lines ? (
        <div className="mb-2 flex items-center gap-4">
          {capped ? (
            <SearchInput
              type="search"
              aria-label="Search series by component or package name"
              value={query}
              onValueChange={(value) => {
                setKept([]);
                onQueryChange?.(value);
              }}
              placeholder={`Search ${series.length.toLocaleString()} series…`}
              className="max-w-sm flex-1"
            />
          ) : null}
          {lines ? <p className="text-xs whitespace-nowrap text-muted-foreground tabular-nums">{`${drawnCount} of ${(lines.drawable?.length ?? series.length).toLocaleString()} lines`}</p> : null}
        </div>
      ) : null}
      <Table flush containerClassName={added && ADDED_SCROLL}>
        <TableHeader className={cn(added ? "sticky top-0" : "pin-under-top-bar", "z-20")}>
          <TableRow>
            <TableHead aria-sort={ariaSort("label", sortKey, sortDir)}>
              <SortButton label="Name" sortKey="label" current={sortKey} dir={sortDir} onClick={sortBy} />
            </TableHead>
            <TableHead className="text-right @2xl:min-w-36" aria-sort={ariaSort("value", sortKey, sortDir)}>
              <SortButton label={METRIC_LABEL[metric]} sortKey="value" current={sortKey} dir={sortDir} onClick={sortBy} align="right" />
            </TableHead>
            {hasDelta ? (
              <TableHead className="text-right @2xl:min-w-56" aria-sort={ariaSort("delta", sortKey, sortDir)}>
                <SortButton
                  label={<>Change<span className="@max-2xl:hidden"> since {since}</span></>}
                  title={`Change since ${since}`}
                  sortKey="delta"
                  current={sortKey}
                  dir={sortDir}
                  onClick={sortBy}
                  align="right"
                />
              </TableHead>
            ) : null}
            {used ? (
              <>
                <TableHead className="text-right @max-md:hidden">Files</TableHead>
                <TableHead className="@max-md:px-0">
                  <span className="sr-only">Usage</span>
                </TableHead>
              </>
            ) : null}
            {added ? (
              <TableHead>
                <span className="sr-only">Actions</span>
              </TableHead>
            ) : null}
          </TableRow>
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
            const ticked = lines?.drawn.includes(s.cohortKey) ?? false;
            const held = lines?.drawable?.includes(s.cohortKey) === false || (ticked ? lines?.drawn.length === 1 : (lines?.drawn.length ?? 0) >= LINE_LIMIT);
            const name = (
              <>
                <CohortSwatch color={colors.get(s.cohortKey) ?? (s.role === "deprecated" ? "currentColor" : "transparent")} role={s.role} />
                <span className="flex min-w-0 flex-col">
                  <CohortLabelText
                    label={s.label}
                    deprecatedOnly={deprecatedOnly.has(s.cohortKey)}
                    className={cn(STACKED_LABEL, extra?.muted && "font-normal text-muted-foreground")}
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
                    "transition-opacity pointer-coarse:h-11",
                    toggle && "cursor-pointer",
                    shown !== null && shown !== s.cohortKey && "opacity-40",
                  )}
                >
                  <TableCell className="max-w-0 w-full">
                    {lines ? (
                      <label htmlFor={`${tickId}${s.cohortKey}`} className={cn("flex w-full min-w-0 items-center gap-2", held ? "cursor-not-allowed" : "cursor-pointer")}>
                        <Checkbox
                          id={`${tickId}${s.cohortKey}`}
                          checked={ticked}
                          disabled={held}
                          onCheckedChange={() => {
                            if (ticked) setKept([...kept, s.cohortKey]);
                            lines.onTick(s.cohortKey);
                          }}
                          className="me-1"
                        />
                        {name}
                      </label>
                    ) : toggle ? (
                      <TableRowButton aria-pressed={shown === s.cohortKey}>{name}</TableRowButton>
                    ) : (
                      <span className="flex w-full min-w-0 items-center gap-2">{name}</span>
                    )}
                  </TableCell>
                  <TableCell className="text-right font-medium tabular-nums">{s.value === null ? "—" : formatMetric(s.value, metric)}</TableCell>
                  {hasDelta ? (
                    <TableCell className={cn("text-right tabular-nums", tone)}>{change?.byRole && metric === "count" && s.delta ? formatChangeArrow(s.delta) : formatDelta(s.delta, metric)}</TableCell>
                  ) : null}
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
        <Button
          variant="ghost"
          size="xs"
          aria-expanded={expanded}
          onClick={() => {
            setKept([]);
            setExpanded(!expanded);
          }}
          className="-ms-2.25 mt-2 text-muted-foreground"
        >
          <ChevronDown aria-hidden className={cn("transition-transform", expanded && "rotate-180")} />
          {expanded ? "Show fewer" : `Show all ${series.length.toLocaleString()}`}
        </Button>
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
      <TableCell className="text-right tabular-nums @max-md:hidden">{component?.fileCount.toLocaleString()}</TableCell>
      <TableCell className="w-px py-0 text-right @max-md:px-0">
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
    <TableRow key={c.componentId} className={cn("transition-opacity", dimmed && "opacity-40")}>
      <TableCell className="w-full max-w-0">
        <span className="flex min-w-0 flex-col pl-4 whitespace-normal wrap-anywhere">
          {c.displayName}
          <PathNote path={paths.get(c.componentId)} title={c.disambiguator} />
        </span>
      </TableCell>
      <TableCell className="text-right tabular-nums">{c.occurrenceCount.toLocaleString()}</TableCell>
      {hasDelta ? <TableCell className="text-right text-muted-foreground">—</TableCell> : null}
      <UsageCells repoId={repoId} component={c} />
    </TableRow>
  ));
}
