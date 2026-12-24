"use client";

import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { PanelRight } from "lucide-react";
import type { ComponentRow, GovernanceTracking, ScanDiff } from "@scoutui/web-shared";
import { plural, scanDiffRowCount } from "@scoutui/web-shared/client";
import { changeText, ghostRow } from "@/lib/scan-diff-view";
import { distinctPaths } from "@/lib/dashboard-format";
import { ComponentsTable, componentSortOptions, longestPackageName, mostUses, type SelectHow, typicalNameLength, useSortedRows } from "@/components/repos/components-table";
import { ComponentDetailsPanel, type PanelFactsResult, type PanelFactsState, type PanelMode } from "@/components/repos/component-details-panel";
import { FilterBar } from "@/components/repos/filter-bar";
import { RepoSectionPanel, useRepoTab } from "@/components/repos/repo-tabs";
import { BarToolsSlot, WithBarTools } from "@/components/nav/bar-tools";
import { useMedia } from "@/components/component-detail/usage/usage-layout-hooks";
import { Drawer, DrawerContent } from "@/components/ui/drawer";
import { Toggle } from "@/components/ui/toggle";
import { SortSelect } from "@/components/ui/sort-select";
import type { ComponentPanelFacts } from "@/lib/component-panel";
import type { SourceRef } from "@/lib/source-link";
import { cn } from "@/lib/utils";
import { useQueryParamsState, useQuerySyncedState } from "@/lib/use-query-synced-state";
import { componentHref } from "@/lib/component-href";
import { packageArea } from "@/lib/usage-url";
import { NoMatches } from "@/components/ui/no-matches";
import {
  deprecatedInUse,
  emptyFacets,
  FACET_PARAMS,
  facetOptions,
  facetsToParams,
  filterRows,
  isFiltering,
  packageFilterHref,
  paramsToFacets,
  rowsUsedIn,
  SELECTED_PARAM,
  usedInOptions,
  type FacetState,
} from "@/lib/component-facets";

/** From here up the details sit beside the table; below it, they open in a bottom sheet. */
const WIDE = "(min-width: 64rem)";
/** How long the selection rests before the panel reads its details, so holding ↓ doesn't read every row. */
const SETTLE_MS = 150;
/** How long the panel's read can take, with no earlier details to show meanwhile, before its skeleton shows. */
const SKELETON_MS = 400;

/**
 * The selected component's facts from the panel's route, read once it has rested, while `active`, and kept for the
 * page's life. Until they land, the last result shown stands in with its component's id, or with none, the skeleton
 * once the read is slow.
 */
function usePanelFacts(repoId: string, scanId: string, componentId: string | null, active: boolean): PanelFactsState {
  const [results, setResults] = useState<Map<string, PanelFactsResult>>(new Map());
  const [shown, setShown] = useState<{ componentId: string; result: PanelFactsResult } | null>(null);
  const [slowKey, setSlowKey] = useState<string | null>(null);
  const factsKey = `${scanId}:${componentId}`;
  const current = componentId === null ? undefined : results.get(factsKey);
  if (componentId !== null && current !== undefined && current !== shown?.result) setShown({ componentId, result: current });
  const needFacts = componentId !== null && current === undefined;
  useEffect(() => {
    if (!active || componentId === null || !needFacts) return;
    const controller = new AbortController();
    let slow: ReturnType<typeof setTimeout> | undefined;
    const settle = setTimeout(() => {
      slow = setTimeout(() => setSlowKey(factsKey), SKELETON_MS);
      fetch(`/api/repos/${encodeURIComponent(repoId)}/components/${encodeURIComponent(componentId)}?scan=${encodeURIComponent(scanId)}`, { signal: controller.signal })
        .then(async (response): Promise<PanelFactsResult> => {
          if (!response.ok) throw new Error(String(response.status));
          return { state: "ready", facts: (await response.json()) as ComponentPanelFacts };
        })
        .catch((): PanelFactsResult => ({ state: "error" }))
        .then((result) => { if (!controller.signal.aborted) setResults((r) => new Map(r).set(factsKey, result)); });
    }, SETTLE_MS);
    return () => {
      clearTimeout(settle);
      clearTimeout(slow);
      controller.abort();
    };
  }, [repoId, scanId, componentId, active, factsKey, needFacts]);
  return current ?? { state: "loading", previous: shown?.result ?? null, previousId: shown?.componentId ?? null, slow: slowKey === factsKey };
}

/**
 * For each component of the shown scan, how many other repos' latest scans hold it, from one read when the page
 * loads; null until it lands, and empty if it fails.
 */
function useOtherRepoCounts(repoId: string, scanId: string): Record<string, number> | null {
  const key = `${repoId}\n${scanId}`;
  const [read, setRead] = useState<{ key: string; counts: Record<string, number> } | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    fetch(`/api/repos/${encodeURIComponent(repoId)}/components/other-repos?scan=${encodeURIComponent(scanId)}`, { signal: controller.signal })
      .then(async (response): Promise<Record<string, number>> => (response.ok ? response.json() : {}))
      .catch(() => ({}))
      .then((counts) => { if (!controller.signal.aborted) setRead({ key: `${repoId}\n${scanId}`, counts }); });
    return () => controller.abort();
  }, [repoId, scanId]);
  return read?.key === key ? read.counts : null;
}

const parseSelected = (q: string): string | null => q || null;
const serializeSelected = (id: string | null) => id ?? "";

/**
 * The selected component's id, kept in `?selected=` so Back from its usage page, or a shared link, selects the same
 * row. The choice applies at once; the URL follows it at most once per SETTLE_MS, so holding ↓ stays under the
 * browsers' limits on history writes. A different id the URL brings in later, such as on Back, becomes the choice.
 * `now` also writes the URL at once, for a selection made just before the page leaves.
 */
function useSelectedId(): [string | null, (id: string, now?: boolean) => void] {
  const [inUrl, writeUrl] = useQuerySyncedState(parseSelected, serializeSelected, SELECTED_PARAM);
  const [chosen, setChosen] = useState(inUrl);
  const [seen, setSeen] = useState(inUrl);
  if (inUrl !== seen) {
    setSeen(inUrl);
    if (inUrl !== null) setChosen(inUrl);
  }
  const lastWrite = useRef(0);
  useEffect(() => {
    if (chosen === null || chosen === inUrl) return;
    const write = setTimeout(() => {
      lastWrite.current = Date.now();
      writeUrl(chosen);
    }, Math.max(0, lastWrite.current + SETTLE_MS - Date.now()));
    return () => clearTimeout(write);
  }, [chosen, inUrl, writeUrl]);
  const choose = useCallback(
    (id: string, now = false) => {
      setChosen(id);
      if (!now) return;
      lastWrite.current = Date.now();
      writeUrl(id);
    },
    [writeUrl],
  );
  return [chosen, choose];
}

/** What a screen reader hears when the selection changes: the name and the row's facts, never the whole panel. */
function announcement(row: ComponentRow, change: string | null): string {
  return [
    row.displayName,
    `${plural(row.occurrenceCount, "use")} in ${plural(row.fileCount, "file")}`,
    ...(change ? [change] : []),
    ...(row.deprecated ? ["Deprecated"] : []),
  ].join(". ").concat(".");
}

/**
 * Client-side faceted explorer over the repo's full component set. The server
 * ships every row once and filtering runs here. Facet state lives in the URL
 * (via useQueryParamsState) and writes back with history.replaceState, so a
 * URL stays shareable; so does the selected row, in `?selected=`. The selected row's details sit beside the table from
 * 64rem, open on every visit; below that they open in a bottom sheet. The filters show in the page's bar, so the bar is
 * rendered here, above whichever section `?tab=` names.
 */
export function ComponentsExplorer({
  repoId,
  scanId,
  rows,
  notInLatest,
  deprecatedTotal,
  diff,
  packages,
  source,
  canEdit,
  tracking = null,
  olderScanAt = null,
  migrations = null,
  children = <BarToolsSlot />,
}: {
  repoId: string;
  /** The shown scan. */
  scanId: string;
  rows: ComponentRow[];
  /** Ids of the shown scan's components that the latest scan doesn't have. */
  notInLatest?: string[] | undefined;
  deprecatedTotal: number;
  /** The shown scan vs the one before; null on a first scan. */
  diff: ScanDiff | null;
  /** The scan's packages, each with its folder. */
  packages: ReadonlyArray<{ name: string; folder: string }>;
  /** The shown scan's remote and commit, for source links. */
  source: SourceRef | null;
  canEdit: boolean;
  /** The repo's stored migration and retirement tracking, as the Migrations tab shows it; null until it's derived. */
  tracking?: GovernanceTracking[] | null | undefined;
  /** Where the shown scan sits in the repo's history when it isn't the latest; null on the latest. */
  olderScanAt?: string | null | undefined;
  /** The Migrations section, shown in place of the components when it's the one open. */
  migrations?: ReactNode;
  /** The page's bar, which shows the filters, and any notice under it. */
  children?: ReactNode;
}) {
  const [section] = useRepoTab();
  const notInLatestIds = useMemo(() => new Set(notInLatest), [notInLatest]);
  const [facets, setFacets] = useQueryParamsState<FacetState>(FACET_PARAMS, paramsToFacets, facetsToParams);

  // `usedIn` narrows the rows to one package's, with that package's uses and
  // files, before every other facet, count and sort.
  const scoped = useMemo(() => (facets.usedIn ? rowsUsedIn(rows, facets.usedIn) : rows), [rows, facets.usedIn]);
  // `changed` swaps the candidates for the marked current rows plus the
  // previous scan's removed rows, and every other facet applies on top. On a
  // first scan or a deprecated-only move it narrows nothing, as on `/repos`,
  // and under `usedIn` there is no changed view.
  const changedRows = useMemo(
    () =>
      facets.usedIn || diff === null || scanDiffRowCount(diff) === 0
        ? null
        : [...rows.filter((r) => diff.marks[r.componentId] !== undefined), ...diff.removedRows.map(ghostRow)],
    [rows, diff, facets.usedIn],
  );
  const changedActive = facets.changed && changedRows !== null;
  const candidates = facets.changed && changedRows !== null ? changedRows : scoped;
  // Counted over what the table filters, under every other active filter.
  const options = useMemo(() => facetOptions(scoped, changedRows, facets), [scoped, changedRows, facets]);
  const usedIn = useMemo(() => usedInOptions(rows, facets), [rows, facets]);
  const filtered = useMemo(() => filterRows(candidates, facets), [candidates, facets]);
  // The longest package name and the typical name length over every row the table can show, whatever the filters.
  const everyRow = useMemo(() => [...rows, ...(diff?.removedRows.map(ghostRow) ?? [])], [rows, diff]);
  const packageChars = useMemo(() => longestPackageName(everyRow), [everyRow]);
  const nameChars = useMemo(() => typicalNameLength(everyRow), [everyRow]);
  // Over every row of the scan, so filtering never rescales the usage bars.
  const maxUses = useMemo(() => mostUses(rows), [rows]);
  // The part of its path that tells each row from the others sharing its package and name, over the same rows.
  const shortPaths = useMemo(
    () =>
      distinctPaths(
        everyRow.map((r) => ({ cohortKey: r.componentId, label: JSON.stringify([r.packageName, r.displayName]) })),
        Object.fromEntries(everyRow.flatMap((r) => (r.disambiguator ? [[r.componentId, r.disambiguator]] : []))),
      ),
    [everyRow],
  );
  const packageFolders = useMemo(() => new Map(packages.map((p) => [p.name, p.folder])), [packages]);
  // The changed view's toolbar breakdown, `12 of 29 changes · 2 removed ·
  // 10 changed`, counted from the shown rows' marks.
  const diffShown = useMemo(() => {
    if (!changedActive || diff === null) return null;
    const counts = { total: scanDiffRowCount(diff), added: 0, removed: 0, changed: 0 };
    for (const r of filtered) {
      const kind = diff.marks[r.componentId]?.kind;
      if (kind !== undefined) counts[kind]++;
    }
    return counts;
  }, [filtered, changedActive, diff]);
  // The changed view's rows under the other filters, by kind, for its toggle.
  const moves = useMemo(() => {
    const counts = { added: 0, removed: 0, changed: 0 };
    if (changedRows === null || diff === null) return counts;
    for (const r of filterRows(changedRows, facets)) {
      const kind = diff.marks[r.componentId]?.kind;
      if (kind !== undefined) counts[kind]++;
    }
    return counts;
  }, [changedRows, diff, facets]);
  // Each row's change since the previous scan, which the details and the
  // announcement say in both views: none on a first scan or under a Used in
  // package. The table gets it, for its Change column and ghost rows, only in
  // the changed view.
  const diffMarks = facets.usedIn || diff === null ? undefined : diff.marks;
  const marks = changedActive ? diffMarks : undefined;
  const sort = useSortedRows(filtered, marks, changedActive);

  // The selection is a component id, kept in the URL, so it survives sorting,
  // filtering, the changed view and a visit to the usage page; a row the
  // filters remove, or the shown scan lacks, hands it to the first row.
  // Removed rows have no details, so they can't be selected.
  const selectable = useMemo(() => sort.sorted.filter((r) => marks?.[r.componentId]?.kind !== "removed"), [sort.sorted, marks]);
  const [chosenId, setChosenId] = useSelectedId();
  const shownId = useRef<string | null>(null);
  const selectedIndex = Math.max(0, selectable.findIndex((r) => r.componentId === chosenId));
  const selected = selectable[selectedIndex] ?? null;
  // The selected row's replacement, when the latest scan holds it: a replacement component's page, in the Used in
  // package when the replacement is used there, or for a whole replacement package, the table filtered to it.
  const replacementHref = useMemo(() => {
    const status = selected?.migration?.status;
    if (status?.status !== "superseded") return undefined;
    const { packageName, exportName } = status.by;
    const inLatest = (r: ComponentRow) => r.packageName === packageName && !notInLatestIds.has(r.componentId);
    if (exportName === undefined) return rows.some(inLatest) ? packageFilterHref(repoId, packageName) : undefined;
    const match = rows.find((r) => inLatest(r) && r.displayName === exportName);
    if (!match) return undefined;
    return componentHref(repoId, match.componentId, packageArea(match.usedIn, facets.usedIn && match.usedIn?.[facets.usedIn] ? facets.usedIn : null));
  }, [selected, rows, notInLatestIds, repoId, facets.usedIn]);

  const wide = useMedia(WIDE, true);
  const [inlineOpen, setInlineOpen] = useState(true);
  const [sheetOpen, setSheetOpen] = useState(false);
  const mode: PanelMode = wide ? "column" : "sheet";
  const open = mode === "column" ? inlineOpen : sheetOpen;
  const setShown = mode === "column" ? setInlineOpen : setSheetOpen;
  const facts = usePanelFacts(repoId, scanId, selected?.componentId ?? null, open && section === "components");
  const otherRepoCounts = useOtherRepoCounts(repoId, scanId);
  /** The stored tracking entry that charts a row's governing record in this repo, if any. */
  const entryOf = (row: ComponentRow | null) => {
    const recordId = row?.migration?.recordId;
    return (recordId ? tracking?.find((e) => e.recordIds.includes(recordId)) : undefined) ?? null;
  };
  const entry = entryOf(selected);
  // While the facts load, the row the last facts shown belong to, if this scan has it; with no tracking entry, its story was its uses.
  const previousRow = facts.state === "loading" ? rows.find((r) => r.componentId === facts.previousId) : undefined;
  const previousUsesStory = previousRow !== undefined && entryOf(previousRow) === null;
  // Before mount the column is assumed and CSS hides it below 64rem; once the
  // width is known it leaves the page there.
  const column = mode === "column" && inlineOpen && selected !== null;
  const [spoken, setSpoken] = useState("");

  function select(id: string, how: SelectHow | "step") {
    const row = selectable.find((r) => r.componentId === id);
    if (!row) return;
    // A row whose name's link was clicked is written to the URL before the link leaves, so Back returns to it.
    setChosenId(id, how === "link");
    if (how === "link") return;
    if (how === "click") setShown(true);
    setSpoken(announcement(row, diffMarks ? changeText(diffMarks[id], row.occurrenceCount) : null));
  }
  /** Shows or hides the details and says so, since focus often stays in the table. */
  function setOpen(next: boolean) {
    if (next === open) return;
    setShown(next);
    setSpoken(next && selected ? `Details shown for ${selected.displayName}` : "Details hidden");
  }
  const step = (by: number) => {
    const next = selectable[selectedIndex + by];
    return next ? () => select(next.componentId, "step") : undefined;
  };

  const panel = (inMode: PanelMode) =>
    selected ? (
      <ComponentDetailsPanel
        repoId={repoId}
        row={selected}
        linked={!notInLatestIds.has(selected.componentId)}
        usedIn={facets.usedIn}
        mark={diff?.marks[selected.componentId]}
        showChange={diffMarks !== undefined && (inMode === "sheet" || marks === undefined)}
        facts={facts}
        previousUsesStory={previousUsesStory}
        entry={entry}
        olderScanAt={olderScanAt}
        otherRepos={otherRepoCounts === null ? null : (otherRepoCounts[selected.componentId] ?? 0)}
        source={source}
        mode={inMode}
        replacementHref={replacementHref}
        onPrevious={step(-1)}
        onNext={step(1)}
        onClose={() => setOpen(false)}
      />
    ) : null;

  const detailsToggle = (
    <Toggle
      pressed={open}
      onPressedChange={setOpen}
      title="Show or hide details"
      aria-label="Details"
      className="w-8 shrink-0 border-transparent bg-transparent px-0 text-muted-foreground max-sm:hidden"
    >
      <PanelRight aria-hidden />
    </Toggle>
  );

  const filters = (
    <FilterBar
      facets={facets}
      onChange={setFacets}
      options={options}
      usedIn={usedIn}
      packageFolders={packageFolders}
      resultCount={filtered.length}
      total={scoped.length}
      deprecatedTotal={facets.usedIn ? scoped.filter(deprecatedInUse).length : deprecatedTotal}
      diffShown={diffShown}
      moves={moves}
      since={diff?.baselineCommittedAt}
      filtering={isFiltering({ ...facets, changed: false, usedIn: null })}
      canEdit={canEdit}
      // The table hides its headings by its own width, which is the bar's less the details beside it.
      sort={<SortSelect options={componentSortOptions(changedActive)} sortKey={sort.sortKey} sortDir={sort.sortDir} onToggle={sort.toggleSort} className={column ? "@min-[68rem]:hidden" : "@min-[41.5rem]:hidden"} />}
      actions={detailsToggle}
    />
  );

  const table = (
    <div className={cn(column && "lg:grid lg:grid-cols-[minmax(0,1fr)_clamp(24rem,32vw+1.5rem,29rem)] lg:gap-6")}>
    <div className="min-w-0">
      {filtered.length === 0 ? (
        <NoMatches clearLabel="Clear filters" onClear={() => setFacets(emptyFacets())}>
          No components match these filters.
        </NoMatches>
      ) : (
        <ComponentsTable
          repoId={repoId}
          sort={sort}
          marks={marks}
          notInLatest={notInLatestIds}
          search={facets.text}
          usedIn={facets.usedIn}
          showUnusedProps={facets.hasUnusedProps === true}
          selectedId={selected?.componentId ?? null}
          pickedId={chosenId}
          shownId={shownId}
          onSelect={select}
          packageChars={packageChars}
          nameChars={nameChars}
          shortPaths={shortPaths}
          maxUses={maxUses}
          since={diff?.baselineCommittedAt}
        />
      )}
    </div>
      {column && selected ? (
        <div className="hidden border-l pl-5 lg:block">
          <aside
            aria-label={`Details for ${selected.displayName}`}
            className="pin-under-top-bar max-h-[calc(100dvh-var(--top-bar-height)-2rem)] overflow-y-auto px-1 pb-1 [--pin-below:1rem]"
          >
            {panel("column")}
          </aside>
        </div>
      ) : null}
      {mode === "sheet" ? (
        <Drawer open={sheetOpen} onOpenChange={setOpen} swipeDirection="down">
          <DrawerContent aria-label={selected ? `Details for ${selected.displayName}` : "Details"} className="px-4 pt-3 pb-6">
            {panel("sheet")}
          </DrawerContent>
        </Drawer>
      ) : null}
      <p aria-live="polite" className="sr-only">{spoken}</p>
    </div>
  );

  return (
    <div>
      <WithBarTools tools={section === "components" ? filters : null}>{children}</WithBarTools>
      <RepoSectionPanel components={table} migrations={migrations} />
    </div>
  );
}
