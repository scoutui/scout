"use client";
import { type KeyboardEvent, type MouseEvent, type RefCallback, type RefObject, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { observeWindowOffset, useWindowVirtualizer } from "@tanstack/react-virtual";
import type { ComponentRow, DiffMark } from "@scoutui/web-shared";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { SlashBreaks } from "@/components/dashboards/cohort-label";
import { DeprecatedMark } from "@/components/deprecated-mark";
import { PackageName } from "@/components/package-name";
import { WrittenName } from "@/components/written-name";
import { SortButton, ariaSort, sortRows, useSort } from "@/components/ui/sortable";
import type { SortOption } from "@/components/ui/sort-select";
import { formatShortDay } from "@/lib/dashboard-format";
import { hasUnusedProps, NO_PACKAGE_TITLE, unusedPropsText } from "@/lib/component-facets";
import { componentHref } from "@/lib/component-href";
import { packageArea } from "@/lib/usage-url";
import { deltaOf, deltaTone, signedCount } from "@/lib/scan-diff-view";
import { SeparatorDot } from "@/components/ui/separator-dot";
import { cn } from "@/lib/utils";

/** The outline badge for `added` and `removed` rows. Its border clears the 3:1
 *  non-text minimum on the panel (3.3:1 light, 3.8:1 dark); the default
 *  `--hairline` outline measured 1.21:1 on dark, and `/35` 1.4:1 on light. */
const MARK_BADGE = "shrink-0 border-muted-foreground/70 text-muted-foreground";

/** A row's name cell. In stacked rows it is the row's one visible cell and
 *  fills the table without growing past it, so a long name truncates. */
const NAME_CELL = "overflow-hidden align-middle @max-[43rem]:w-full @max-[43rem]:max-w-0";

/** A row's name line: a badge that doesn't fit beside the name wraps under it. */
const NAME_ROW = "flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5";

/** Column widths in rem. Files, Uses and Change fit their headers and
 *  `123,456` or `−12,345`. */
const WIDTH = { files: 5, uses: 5, change: 6 };
/** The Uses column, which holds the usage bar once the table is 52rem wide; without the bar it stays `WIDTH.uses`. */
const USES_WIDTH = "[--uses-width:5rem]";
const USES_WIDTH_WITH_BAR = "@min-[52rem]:[--uses-width:clamp(11rem,100cqw_-_45rem,34rem)]";
/** The width Component needs, in rem: room for a typical name, at least `COMPONENT_MIN` and at most `COMPONENT_MAX`. */
const COMPONENT_MIN = 14;
const COMPONENT_MAX = 22;
/** One character of a component name and of a package name, both at text-sm (14px), and the cell's padding. Change these with the type scale in globals.css. */
const NAME_CHAR = 0.48;
const PACKAGE_CHAR = 0.5;
const CELL_PADDING = 1.5;
/** At least the Package header's width. */
const PACKAGE_MIN = 6.5;
/** The column's width, where there's room, for names that need less. */
const PACKAGE_WIDTH = 20;

/** Reports where the page is scrolled to at once, then on each scroll. */
const observePageOffset: typeof observeWindowOffset = (instance, report) => {
  report(window.scrollY, false);
  return observeWindowOffset(instance, report);
};

/**
 * The Package column's width: enough for the longest package name, while
 * Component keeps the width a name of `nameChars` needs. Package gives way
 * first, down to `PACKAGE_MIN`, and Component takes what's left. `100cqw` is
 * the table's width.
 */
function packageWidth(packageChars: number, nameChars: number, change: number): string {
  const fixed = WIDTH.files + change;
  const component = Math.min(Math.max(nameChars * NAME_CHAR + CELL_PADDING, COMPONENT_MIN), COMPONENT_MAX);
  const content = Math.max(packageChars * PACKAGE_CHAR + CELL_PADDING, PACKAGE_WIDTH);
  return `max(${PACKAGE_MIN}rem, min(${content}rem, calc(100cqw - ${fixed + component}rem - var(--uses-width))))`;
}

/** The Change column's width, which a dated heading widens to fit. */
function changeWidth(heading: string): number {
  return Math.max(WIDTH.change, Math.ceil(heading.length * 0.45 + 2));
}

type SortKey = "displayName" | "packageName" | "fileCount" | "occurrenceCount" | "delta";

/** The ways to sort the table without its headings; the changed view adds its change. */
export function componentSortOptions(changedView: boolean): SortOption<SortKey>[] {
  return [
    { key: "occurrenceCount", dir: "desc", label: "Most used" },
    { key: "displayName", dir: "asc", label: "Name" },
    { key: "packageName", dir: "asc", label: "Package" },
    { key: "fileCount", dir: "desc", label: "Most files" },
    ...(changedView ? [{ key: "delta" as const, dir: "asc" as const, label: "Biggest drop" }] : []),
  ];
}
// `delta` is not here: the Change header opens ascending (biggest drop first)
// every time, including on coming back to it from another column.
const DESC_KEYS: ReadonlySet<SortKey> = new Set(["fileCount", "occurrenceCount"]);

/**
 * The table's rows in sort order, with the sort state. Most used first; the
 * changed view opens on the change since the previous scan (`marks`), biggest
 * drop first, each time it's entered.
 */
export function useSortedRows(rows: ComponentRow[], marks: Record<string, DiffMark> | undefined, changedView: boolean) {
  const { sortKey, sortDir, toggleSort } = useSort<SortKey>(
    changedView ? "delta" : "occurrenceCount",
    changedView ? "asc" : "desc",
    DESC_KEYS,
    changedView ? "changed" : "all",
  );
  const sorted = useMemo(
    () =>
      sortRows(rows, sortKey, sortDir, (r, k) => {
        if (k !== "delta") return r[k];
        // No change shows a dash, nothing to report, so it sorts last in both directions.
        const delta = deltaOf(marks?.[r.componentId], r.occurrenceCount);
        return delta === 0 ? null : delta;
      }),
    [rows, sortKey, sortDir, marks],
  );
  return { sorted, sortKey, sortDir, toggleSort };
}

export type SortedRows = ReturnType<typeof useSortedRows>;

/**
 * How a row came to be selected: its button, by a click, Enter or Space, ↑↓ from the row before, or a plain click on
 * its name's link, just before the link leaves for the component's page.
 */
export type SelectHow = "click" | "key" | "link";

/**
 * One row per component, keyed and linked by its component id. Each row has a
 * button stretched over it, which selects the row, and a link on its name.
 * The selected row's button and name are the table's tab stops, and ↑↓ move
 * the selection and focus between rows' buttons.
 */
export function ComponentsTable({
  repoId,
  sort,
  marks,
  notInLatest,
  search,
  usedIn,
  showUnusedProps = false,
  selectedId,
  pickedId = null,
  shownId,
  onSelect,
  packageChars = longestPackageName(sort.sorted),
  nameChars = typicalNameLength(sort.sorted),
  shortPaths,
  maxUses = mostUses(sort.sorted),
  since,
}: {
  repoId: string;
  /** The rows in sort order and the sort state, from `useSortedRows`. */
  sort: SortedRows;
  /** componentId → scan-diff mark. Given, the table shows the Change column,
   *  badges a row marked `added`, and renders a row marked `removed` as a ghost. */
  marks?: Record<string, DiffMark> | undefined;
  /** Components the latest scan doesn't have. They have no detail page, so their rows have no link. */
  notInLatest?: ReadonlySet<string> | undefined;
  /** The search box text: a row it finds only by a written name says which. */
  search?: string;
  /** The Used in package: a row used in more than one package links to its page with this package picked. */
  usedIn?: string | null;
  /** The unused props filter is on: each local row says how many of its declared props were never passed (`3 unused props`). */
  showUnusedProps?: boolean;
  selectedId?: string | null | undefined;
  /** The row someone picked, here or through the URL. It differs from `selectedId` while the filters hide it. */
  pickedId?: string | null;
  /** The last picked row scrolled into view. The owner keeps it, since the table unmounts when no row matches. */
  shownId?: RefObject<string | null>;
  onSelect?: ((componentId: string, how: SelectHow) => void) | undefined;
  /** The longest package name the Package column fits, in characters; the shown rows' longest when not given. */
  packageChars?: number | undefined;
  /** The name length the Component column makes room for, in characters; the shown rows' typical length when not given. */
  nameChars?: number | undefined;
  /** componentId → the part of the row's path that tells it from rows sharing its package and name. A row with a path and no entry shows its full path. */
  shortPaths?: ReadonlyMap<string, string> | undefined;
  /** The largest uses count the usage bars scale to; the shown rows' largest when not given. */
  maxUses?: number | undefined;
  /** When the previous scan's commit was made, for the Change heading. */
  since?: string | undefined;
}) {
  const { sorted, sortKey, sortDir, toggleSort } = sort;
  const columnCount = marks ? 5 : 4;
  const changeHeading = since === undefined ? "Change" : `Change since ${formatShortDay(since)}`;
  const changeColumn = changeWidth(changeHeading);
  const selectable = (row: ComponentRow) => marks?.[row.componentId]?.kind !== "removed";
  const nameRef = useTruncatedClass();

  // Only the rows on screen render: at ~1,900 rows the full render dominates
  // first load. initialRect lets the server render the first ones, so the table
  // doesn't flash empty. estimateSize is the measured desktop row height;
  // measureElement corrects taller rows, such as stacked ones, and keeps the
  // page still as it does, in place of the browser's own scroll anchoring.
  const bodyRef = useRef<HTMLTableSectionElement>(null);
  const scrollMargin = usePageTop(bodyRef);
  const virtualizer = useWindowVirtualizer({
    count: sorted.length,
    estimateSize: () => 36,
    overscan: 12,
    scrollMargin,
    initialOffset: 0,
    initialRect: { width: 1200, height: 600 },
    observeElementOffset: observePageOffset,
  });

  const virtualRows = virtualizer.getVirtualItems();
  const totalSize = virtualizer.getTotalSize();
  const first = virtualRows[0];
  const last = virtualRows[virtualRows.length - 1];
  const paddingTop = first ? first.start - scrollMargin : 0;
  const paddingBottom = last ? totalSize - last.end + scrollMargin : 0;

  // The selected row's button and name are the tab stops; while it isn't
  // rendered, the first rendered row's are.
  const rendered = virtualRows.map((vr) => sorted[vr.index]).filter((row): row is ComponentRow => row !== undefined && selectable(row));
  const tabStop = rendered.some((row) => row.componentId === selectedId) ? selectedId : rendered[0]?.componentId;

  // The picked row scrolls into view once. One that isn't rendered is first jumped to by its estimated place, then
  // brought into view when the page stops, with the rows above it measured.
  const jumping = useRef(false);
  useEffect(() => {
    if (pickedId === null || !shownId || pickedId === shownId.current) return;
    const row = bodyRef.current?.querySelector(`[data-row-id="${CSS.escape(pickedId)}"]`);
    const index = sorted.findIndex((r) => r.componentId === pickedId);
    if (!row && index >= 0 && !jumping.current) {
      jumping.current = true;
      const [top] = virtualizer.getOffsetForIndex(index, "center") ?? [0];
      window.scrollTo({ top });
      return;
    }
    const moving = virtualizer.isScrolling || Math.abs((virtualizer.scrollOffset ?? 0) - window.scrollY) > 1;
    if (jumping.current && moving) return;
    jumping.current = false;
    row?.scrollIntoView({ block: "nearest" });
    shownId.current = pickedId;
  });

  // The button of the row ↑↓ moved to takes focus once it renders.
  const focusNext = useRef<string | null>(null);
  useLayoutEffect(() => {
    if (focusNext.current === null) return;
    const button = bodyRef.current?.querySelector<HTMLElement>(`[data-row-name="${CSS.escape(focusNext.current)}"]`);
    if (!button) return;
    focusNext.current = null;
    button.focus({ preventScroll: true });
  });

  // ↑↓ from a row's button or name.
  function onKeyDown(e: KeyboardEvent<HTMLTableSectionElement>) {
    const id = (e.target as HTMLElement).closest("tr[data-row-id]")?.getAttribute("data-row-id");
    if (id == null || (e.key !== "ArrowDown" && e.key !== "ArrowUp")) return;
    e.preventDefault();
    const step = e.key === "ArrowDown" ? 1 : -1;
    let index = sorted.findIndex((row) => row.componentId === id) + step;
    while (sorted[index] && !selectable(sorted[index] as ComponentRow)) index += step;
    const next = sorted[index];
    if (!next) return;
    focusNext.current = next.componentId;
    onSelect?.(next.componentId, "key");
  }

  // A click, Enter or Space on a row's button focuses it and selects the row.
  function onRowButtonClick(e: MouseEvent<HTMLButtonElement>, row: ComponentRow) {
    e.currentTarget.focus({ preventScroll: true });
    onSelect?.(row.componentId, "click");
  }

  // A plain click on a row's name selects the row before the link leaves, so Back returns to it. A click that opens
  // a new tab or window leaves this page as it is.
  function onRowLinkClick(e: MouseEvent<HTMLAnchorElement>, row: ComponentRow) {
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    onSelect?.(row.componentId, "link");
  }

  // table-fixed only where the column grid exists (a table 43rem wide and up);
  // in stacked rows the single visible cell must take the full width under
  // auto layout.
  return (
    <Table flush containerClassName="@container [overflow-anchor:none]" className={cn("@min-[43rem]:table-fixed", USES_WIDTH, !marks && USES_WIDTH_WITH_BAR)}>
      {/* In a table narrower than 43rem the rows stack, so there are no headers and no sorting. */}
      <TableHeader className="pin-under-top-bar z-20 hidden @min-[43rem]:table-header-group">
        <TableRow>
          <TableHead aria-sort={ariaSort("displayName", sortKey, sortDir)}>
            <SortButton label="Component" sortKey="displayName" current={sortKey} dir={sortDir} onClick={toggleSort} />
          </TableHead>
          <TableHead style={{ width: packageWidth(packageChars, nameChars, marks ? changeColumn : 0) }} aria-sort={ariaSort("packageName", sortKey, sortDir)}>
            <SortButton label="Package" sortKey="packageName" current={sortKey} dir={sortDir} onClick={toggleSort} />
          </TableHead>
          <TableHead className="text-end" style={{ width: `${WIDTH.files}rem` }} aria-sort={ariaSort("fileCount", sortKey, sortDir)}>
            <SortButton label="Files" sortKey="fileCount" current={sortKey} dir={sortDir} onClick={toggleSort} align="right" />
          </TableHead>
          <TableHead className="text-end" style={{ width: "var(--uses-width)" }} aria-sort={ariaSort("occurrenceCount", sortKey, sortDir)}>
            <SortButton label="Uses" sortKey="occurrenceCount" current={sortKey} dir={sortDir} onClick={toggleSort} align="right" />
          </TableHead>
          {marks ? (
            <TableHead className="text-end" style={{ width: `${changeColumn}rem` }} aria-sort={ariaSort("delta", sortKey, sortDir)}>
              <SortButton label={changeHeading} title={since === undefined ? "Change since previous scan" : undefined} sortKey="delta" current={sortKey} dir={sortDir} onClick={toggleSort} align="right" />
            </TableHead>
          ) : null}
        </TableRow>
      </TableHeader>
      <TableBody ref={bodyRef} className="@max-[43rem]:divide-y" onKeyDown={onKeyDown}>
        {paddingTop > 0 ? (
          <tr key="pad-top" aria-hidden>
            <td colSpan={columnCount} style={{ height: paddingTop }} />
          </tr>
        ) : null}
        {virtualRows.map(vr => {
          const row = sorted[vr.index];
          if (!row) return null;
          const mark = marks?.[row.componentId];
          if (mark?.kind === "removed") {
            return <GhostRow key={row.componentId} r={row} index={vr.index} measure={virtualizer.measureElement} nameRef={nameRef} />;
          }
          const linked = !notInLatest?.has(row.componentId);
          const selected = row.componentId === selectedId;
          return (
            <TableRow
              key={row.componentId}
              data-index={vr.index}
              data-row-id={row.componentId}
              ref={virtualizer.measureElement}
              data-state={selected ? "selected" : undefined}
              className="relative scroll-mt-24"
            >
              <RowCells
                r={row}
                nameRef={nameRef}
                shortPath={shortPaths?.get(row.componentId)}
                href={linked ? componentHref(repoId, row.componentId, packageArea(row.usedIn, usedIn)) : undefined}
                selected={selected}
                tabStop={row.componentId === tabStop}
                onButtonClick={(e) => onRowButtonClick(e, row)}
                onLinkClick={(e) => onRowLinkClick(e, row)}
                mark={mark}
                showChange={marks !== undefined}
                search={search}
                showUnusedProps={showUnusedProps}
                maxUses={maxUses}
              />
            </TableRow>
          );
        })}
        {paddingBottom > 0 ? (
          <tr key="pad-bottom" aria-hidden>
            <td colSpan={columnCount} style={{ height: paddingBottom }} />
          </tr>
        ) : null}
      </TableBody>
    </Table>
  );
}

/** The longest package name among `rows`, in characters. */
export function longestPackageName(rows: readonly ComponentRow[]): number {
  return rows.reduce((longest, r) => Math.max(longest, r.packageName?.length ?? 0), 0);
}

/** The 95th percentile of the name lengths among `rows`, in characters: 0 for no rows. */
export function typicalNameLength(rows: readonly ComponentRow[]): number {
  const lengths = rows.map((r) => r.displayName.length).sort((a, b) => a - b);
  return lengths[Math.ceil(lengths.length * 0.95) - 1] ?? 0;
}

/** The largest uses count among `rows`: 0 for no rows. */
export function mostUses(rows: readonly ComponentRow[]): number {
  return rows.reduce((most, r) => Math.max(most, r.occurrenceCount), 0);
}

/** A row's share of the repo's largest uses count. The number beside it says the same, so it's hidden from screen readers. */
function UsageBar({ uses, max, deprecated }: { uses: number; max: number; deprecated: boolean }) {
  return (
    <span aria-hidden data-usage-bar className="hidden h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-muted @min-[52rem]:block">
      <span
        className={cn("block h-full rounded-full", deprecated ? "bg-status-warn" : "bg-viz-primary")}
        style={{ width: `${max > 0 ? Math.min(100, (uses / max) * 100) : 0}%` }}
      />
    </span>
  );
}

/** How far down the page the table's rows start, in px, kept current as what's above them changes height. */
function usePageTop(ref: RefObject<HTMLElement | null>): number {
  const [top, setTop] = useState(0);
  useLayoutEffect(() => {
    const observer = new ResizeObserver(() => {
      if (ref.current) setTop(Math.round(ref.current.getBoundingClientRect().top + window.scrollY));
    });
    observer.observe(document.body);
    return () => observer.disconnect();
  }, [ref]);
  return top;
}

/** A ref for elements holding one line of text: each has the `truncated` class while its text overflows it, and is watched until it unmounts. */
function useTruncatedClass(): RefCallback<HTMLElement> {
  const observer = useRef<ResizeObserver | null>(null);
  return useCallback((element: HTMLElement | null) => {
    if (element === null) return;
    observer.current ??= new ResizeObserver((entries) => {
      for (const { target } of entries) target.classList.toggle("truncated", target.scrollWidth > target.clientWidth);
    });
    observer.current.observe(element);
    return () => observer.current?.unobserve(element);
  }, []);
}

/** The cells of one component: its button, name and detail link, package, files, uses and, given, its change. */
function RowCells({ r, nameRef, shortPath, href, selected, tabStop, onButtonClick, onLinkClick, mark, showChange, search, showUnusedProps, maxUses }: { maxUses: number; r: ComponentRow; nameRef: RefCallback<HTMLElement>; shortPath: string | undefined; href: string | undefined; selected: boolean; tabStop: boolean; onButtonClick: (e: MouseEvent<HTMLButtonElement>) => void; onLinkClick: (e: MouseEvent<HTMLAnchorElement>) => void; mark?: DiffMark | undefined; showChange: boolean; search?: string | undefined; showUnusedProps: boolean }) {
  const deprecated = r.deprecated;
  const delta = deltaOf(mark, r.occurrenceCount);
  const title = deprecated ? `${r.displayName} (deprecated)` : r.displayName;

  return (
    <>
      <TableCell className={NAME_CELL}>
        {/* The row's button takes no space; its ::after covers the row, under the name's link. */}
        <button
          type="button"
          data-row-name={r.componentId}
          tabIndex={tabStop ? 0 : -1}
          aria-current={selected ? "true" : undefined}
          onClick={onButtonClick}
          className="block size-0 scroll-mt-24 focus-row after:absolute after:inset-0 after:content-['']"
        >
          <span className="sr-only">Details for {r.displayName}</span>
        </button>
        <div className={NAME_ROW}>
          {href === undefined ? (
            <span ref={nameRef} title={title} className="truncate-reveal font-medium"><span>{r.displayName}</span></span>
          ) : (
            <Link ref={nameRef} href={href} prefetch={false} onClick={onLinkClick} tabIndex={tabStop ? 0 : -1} title={title} className="relative z-1 scroll-mt-24 truncate-reveal font-medium underline-offset-3 hover:underline">
              <span>{r.displayName}</span>
            </Link>
          )}
          {deprecated ? <DeprecatedMark /> : null}
          {/* Only while the unused props filter is on: most rows have none, so
              a column for it was mostly blank (#179). */}
          {showUnusedProps && r.apiUsage && hasUnusedProps(r) ? (
            <Badge variant="outline" className={MARK_BADGE}>{unusedPropsText(r.apiUsage)}</Badge>
          ) : null}
          {mark?.kind === "added" ? <Badge variant="outline" className={MARK_BADGE}>Added</Badge> : null}
        </div>
        <div className="flex flex-wrap items-baseline gap-x-3.5 overflow-x-clip">
          <WrittenName component={r} search={search} />
          {r.disambiguator ? (
            <div className="relative min-w-0 text-code text-muted-foreground">
              <SeparatorDot className="absolute -start-3" />
              <div className="whitespace-normal wrap-anywhere">
                {shortPath === undefined || shortPath === r.disambiguator ? (
                  <SlashBreaks text={r.disambiguator} />
                ) : (
                  <>
                    <span aria-hidden className="select-none" title={r.disambiguator}><SlashBreaks text={shortPath} /></span>
                    <span className="sr-only">{r.disambiguator}</span>
                  </>
                )}
              </div>
            </div>
          ) : null}
        </div>
        {/* Stacked rows' summary tiers. */}
        {r.packageName ? (
          <div className="mt-1 truncate text-xs text-muted-foreground @min-[43rem]:hidden" title={r.packageName}>{r.packageName}</div>
        ) : null}
        {/* The change belongs to uses: `36 uses (−23)` or `5 uses (+5)`. */}
        <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 whitespace-normal text-xs text-muted-foreground @min-[43rem]:hidden">
          <span>
            <span className="font-medium tabular-nums text-foreground">{r.occurrenceCount.toLocaleString()}</span>
            {r.occurrenceCount === 1 ? " use" : " uses"}
            {showChange && delta !== 0 ? <OccurrenceDelta delta={delta} deprecated={deprecated} /> : null}
          </span>
          <SeparatorDot />
          <span className="tabular-nums">
            {r.fileCount.toLocaleString()} {r.fileCount === 1 ? "file" : "files"}
          </span>
        </div>
      </TableCell>
      <TableCell
        className="hidden overflow-hidden truncate text-muted-foreground @min-[43rem]:table-cell"
        title={r.packageName ?? NO_PACKAGE_TITLE}
      >
        {r.packageName === null ? "—" : <PackageName name={r.packageName} />}
      </TableCell>
      <TableCell className="hidden text-end tabular-nums text-muted-foreground @min-[43rem]:table-cell">
        {r.fileCount.toLocaleString()}
      </TableCell>
      <TableCell className="hidden text-end font-medium tabular-nums @min-[43rem]:table-cell">
        {showChange ? (
          r.occurrenceCount.toLocaleString()
        ) : (
          <span className="flex items-center justify-end gap-4">
            <UsageBar uses={r.occurrenceCount} max={maxUses} deprecated={deprecated} />
            <span className="min-w-[5ch] shrink-0">{r.occurrenceCount.toLocaleString()}</span>
          </span>
        )}
      </TableCell>
      {showChange ? <ChangeCell mark={mark} occurrenceCount={r.occurrenceCount} deprecated={deprecated} /> : null}
    </>
  );
}

/**
 * A row removed since the previous scan. It stays visible because a finished
 * retirement looks like a row disappearing. Muted ink at full opacity (half
 * opacity failed contrast), no link or focus stop (there is no detail page),
 * files a dash, uses a muted zero, and its change the negated
 * previous count.
 */
function GhostRow({ r, index, measure, nameRef }: { r: ComponentRow; index: number; measure: (el: HTMLTableRowElement | null) => void; nameRef: RefCallback<HTMLElement> }) {
  return (
    <TableRow data-index={index} ref={measure}>
      <TableCell className={NAME_CELL}>
        <div className={NAME_ROW}>
          <span ref={nameRef} className="truncate-reveal font-medium text-muted-foreground" title={r.deprecated ? `${r.displayName} (deprecated)` : r.displayName}><span>{r.displayName}</span></span>
          {r.deprecated ? <DeprecatedMark /> : null}
          <Badge variant="outline" className={MARK_BADGE}>Removed</Badge>
        </div>
        {/* Stacked rows' tiers: the package, then `0 uses (−5)`. */}
        {r.packageName ? (
          <div className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 whitespace-normal text-xs text-muted-foreground @min-[43rem]:hidden">
            <span className="min-w-0 max-w-full truncate" title={r.packageName}>{r.packageName}</span>
          </div>
        ) : null}
        <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 whitespace-normal text-xs text-muted-foreground @min-[43rem]:hidden">
          <span>
            <span className="tabular-nums">0</span>
            {" uses"}
            {/* A held reference with no occurrences lost none, so it shows no Δ. */}
            {r.occurrenceCount > 0 ? (
              <OccurrenceDelta delta={deltaOf({ kind: "removed" }, r.occurrenceCount)} deprecated={r.deprecated} />
            ) : null}
          </span>
        </div>
      </TableCell>
      <TableCell className="hidden overflow-hidden truncate text-muted-foreground @min-[43rem]:table-cell" title={r.packageName ?? NO_PACKAGE_TITLE}>
        {r.packageName === null ? "—" : <PackageName name={r.packageName} />}
      </TableCell>
      <TableCell className="hidden text-end text-faint @min-[43rem]:table-cell">—</TableCell>
      <TableCell className="hidden text-end tabular-nums text-muted-foreground @min-[43rem]:table-cell">0</TableCell>
      <ChangeCell mark={{ kind: "removed" }} occurrenceCount={r.occurrenceCount} deprecated={r.deprecated} />
    </TableRow>
  );
}

/** The Change cell: a signed Δ coloured by `deltaTone`, or a faint dash for no change. */
function ChangeCell({ mark, occurrenceCount, deprecated }: { mark: DiffMark | undefined; occurrenceCount: number; deprecated: boolean }) {
  const delta = deltaOf(mark, occurrenceCount);
  return (
    <TableCell className="hidden text-end tabular-nums @min-[43rem]:table-cell">
      {delta !== 0 ? (
        <span className={`font-medium ${deltaTone(delta, deprecated)}`}>{signedCount(delta)}</span>
      ) : (
        <span className="text-faint">—</span>
      )}
    </TableCell>
  );
}

/** The mobile tier's occurrence Δ, ` (−23)`, coloured by `deltaTone` like the
 *  desktop cell. */
function OccurrenceDelta({ delta, deprecated }: { delta: number; deprecated: boolean }) {
  return (
    <>
      {" ("}
      <span className={`font-medium tabular-nums ${deltaTone(delta, deprecated)}`}>{signedCount(delta)}</span>
      {")"}
    </>
  );
}
