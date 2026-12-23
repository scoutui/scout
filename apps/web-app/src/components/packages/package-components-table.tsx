"use client";
import { useEffect, useMemo, useRef } from "react";
import Link from "next/link";
import { ChevronRight, CircleDashed } from "lucide-react";
import type { PackageComponentRow } from "@scoutui/web-shared";
import { isUsed, plural } from "@scoutui/web-shared/client";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  TableRowButton,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { SearchInput } from "@/components/ui/search-input";
import { SortButton, ariaSort, sortRows, useSort } from "@/components/ui/sortable";
import { DeprecatedFilterChip } from "@/components/deprecated-filter-chip";
import { DeprecatedMark } from "@/components/deprecated-mark";
import { StatusFilterChip } from "@/components/status-filter-chip";
import { WrittenName } from "@/components/written-name";
import { useQueryParamsState } from "@/lib/use-query-synced-state";
import { NoMatches } from "@/components/ui/no-matches";
import { writtenNameMatch } from "@/lib/component-facets";
import { componentHref } from "@/lib/component-href";
import {
  PACKAGE_COMPONENT_FILTER_PARAMS,
  packageComponentFiltersToParams,
  paramsToPackageComponentFilters,
  type PackageComponentFilters,
} from "@/lib/package-facets";
import { formatChange, formatChangeArrow, formatShortDay } from "@/lib/dashboard-format";
import { deltaTone } from "@/lib/scan-diff-view";
import { shortenPath } from "@/lib/shorten-path";
import { sortByVersion, versionRangeLabel } from "@/lib/version-order";
import { cn } from "@/lib/utils";

type SortKey = "displayName" | "consumerCount" | "fileCount" | "totalOccurrences" | "change";
// `change` is not here: its first click puts the biggest drop on top.
const DESC_KEYS: ReadonlySet<SortKey> = new Set(["consumerCount", "fileCount", "totalOccurrences"]);
const SPREAD = {
  repos: { sortKey: "consumerCount", label: "Repos", noun: "repo" },
  files: { sortKey: "fileCount", label: "Files", noun: "file" },
} as const;

/** Whether a component's row opens: it's used from several places, counting the components it's used through and the repos that don't link a tag to this package. */
const opens = (c: PackageComponentRow) => c.repos.length + (c.through?.length ?? 0) + (c.unlinkedRepos?.length ?? 0) > 1;

/** Where a component's only use is: its page in the repo that uses it, or the one component it's used through. */
function soleUseHref(c: PackageComponentRow): string {
  const [repo] = c.repos;
  const [credit] = c.through ?? [];
  return repo === undefined && credit !== undefined ? componentHref(credit.repoId, credit.componentId) : componentHref(repo?.repoId ?? "", c.componentId);
}

/**
 * A package's components. One in a single repo links to its page there; one in several opens in place on those repos.
 * A row the address opens, rather than a press here, is scrolled to and focused.
 * The column before Uses counts repos for a package several repos use, else files. A package several repos use also has a
 * Version column, when any of them has one. With `change`, a Change column shows each component's change in uses since
 * that day, by its id, and a line under the table counts the components that had uses then and are gone, so it adds up
 * to the package's change.
 */
export function PackageComponentsTable({
  components,
  severalRepos,
  change,
}: {
  components: PackageComponentRow[];
  severalRepos: boolean;
  change?: { since: string; byId: Readonly<Record<string, number | null>> } | undefined;
}) {
  const [filters, setFilters] = useQueryParamsState<PackageComponentFilters>(PACKAGE_COMPONENT_FILTER_PARAMS, paramsToPackageComponentFilters, packageComponentFiltersToParams);
  // Default: most-used first (matches the projection's own ordering).
  const { sortKey, sortDir, toggleSort } = useSort<SortKey>("totalOccurrences", "desc", DESC_KEYS);
  const spread = severalRepos ? SPREAD.repos : SPREAD.files;

  const deprecatedCount = useMemo(() => components.filter(c => c.deprecated && isUsed(c)).length, [components]);
  const unusedCount = useMemo(() => components.filter(c => !isUsed(c)).length, [components]);
  const versioned = severalRepos && components.some(c => c.repos.some(r => r.version !== null));
  // Components credited with uses through others (AEM Core Components) add the Used through and Direct columns.
  const via = useMemo(() => components.some(c => (c.through?.length ?? 0) > 0), [components]);
  const anyOpens = useMemo(() => components.some(opens), [components]);
  const toggles = useRef(new Map<string, HTMLElement>());
  const opened = useRef<string[]>([]);
  const linked = filters.open.at(-1);
  useEffect(() => {
    if (linked === undefined || opened.current.includes(linked)) return;
    opened.current = [linked];
    const toggle = toggles.current.get(linked);
    toggle?.scrollIntoView({ block: "center" });
    toggle?.focus({ preventScroll: true });
  }, [linked]);

  const visible = useMemo(() => {
    const text = filters.text.trim().toLowerCase();
    const filtered = components.filter(c => {
      if (text && !c.displayName.toLowerCase().includes(text) && writtenNameMatch(c, text) === undefined) return false;
      if (filters.deprecated && !(c.deprecated && isUsed(c))) return false;
      if (filters.unused && isUsed(c)) return false;
      return true;
    });
    return sortRows(filtered, sortKey, sortDir, (r, k) => k === "change" ? change?.byId[r.componentId] : r[k]);
  }, [components, filters, sortKey, sortDir, change]);

  const gone = useMemo(() => {
    const listed = new Set(components.map(c => c.componentId));
    return Object.entries(change?.byId ?? {}).flatMap(([id, delta]) => (delta && !listed.has(id) ? [delta] : []));
  }, [components, change]);

  if (components.length === 0) {
    return <p className="mt-2 text-sm text-muted-foreground">No components found.</p>;
  }

  const filtering = filters.text.trim() !== "" || filters.deprecated || filters.unused;
  const toggleOpen = (id: string) => {
    const open = filters.open.includes(id) ? filters.open.filter(o => o !== id) : [...filters.open, id];
    opened.current = open;
    setFilters({ ...filters, open });
  };

  return (
    <div className="mt-2 space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <SearchInput
          aria-label="Search components by name"
          value={filters.text}
          onValueChange={(text) => setFilters({ ...filters, text })}
          placeholder="Search components…"
          className="max-sm:basis-full sm:w-70"
        />
        {deprecatedCount > 0 || filters.deprecated ? (
          <DeprecatedFilterChip
            count={deprecatedCount}
            active={filters.deprecated}
            onToggle={() => setFilters({ ...filters, deprecated: !filters.deprecated, unused: false })}
          />
        ) : null}
        {unusedCount > 0 || filters.unused ? (
          <StatusFilterChip
            icon={CircleDashed}
            tone="neutral"
            label="no uses"
            count={unusedCount}
            active={filters.unused}
            onToggle={() => setFilters({ ...filters, unused: !filters.unused, deprecated: false })}
          />
        ) : null}
        {filtering ? (
          <span className="ms-auto hidden shrink-0 text-xs text-muted-foreground tabular-nums sm:inline">
            <span className="font-medium text-foreground">{visible.length.toLocaleString()}</span> of {components.length.toLocaleString()}
          </span>
        ) : null}
      </div>
      {visible.length === 0 ? (
        <NoMatches clearLabel="Clear filters" onClear={() => setFilters({ ...filters, text: "", deprecated: false, unused: false })}>
          No components match these filters.
        </NoMatches>
      ) : (
        <Table flush containerClassName="max-sm:mx-0">
          <TableHeader className="pin-under-top-bar z-20 hidden sm:table-header-group">
            <TableRow>
              <TableHead className="w-full" aria-sort={ariaSort("displayName", sortKey, sortDir)}>
                <SortButton label="Component" sortKey="displayName" current={sortKey} dir={sortDir} onClick={toggleSort} />
              </TableHead>
              {via ? <TableHead className="max-sm:hidden">Used through</TableHead> : null}
              {versioned ? <TableHead>Version</TableHead> : null}
              <TableHead className="text-right sm:min-w-24" aria-sort={ariaSort(spread.sortKey, sortKey, sortDir)}>
                <SortButton label={spread.label} sortKey={spread.sortKey} current={sortKey} dir={sortDir} onClick={toggleSort} align="right" />
              </TableHead>
              {via ? <TableHead className="text-right sm:min-w-20 max-sm:hidden">Direct</TableHead> : null}
              <TableHead className="text-right sm:min-w-24" aria-sort={ariaSort("totalOccurrences", sortKey, sortDir)}>
                <SortButton label="Uses" sortKey="totalOccurrences" current={sortKey} dir={sortDir} onClick={toggleSort} align="right" />
              </TableHead>
              {change ? (
                <TableHead className="text-right sm:min-w-24" aria-sort={ariaSort("change", sortKey, sortDir)}>
                  <SortButton label="Change" title={`Change since ${formatShortDay(change.since)}`} sortKey="change" current={sortKey} dir={sortDir} onClick={toggleSort} align="right" />
                </TableHead>
              ) : null}
            </TableRow>
          </TableHeader>
          <TableBody className="max-sm:*:border-b">
            {visible.map(c => (
              <ComponentRows
                key={c.componentId}
                component={c}
                spread={spread}
                versioned={versioned}
                via={via}
                change={change ? change.byId[c.componentId] ?? null : undefined}
                search={filters.text}
                indent={anyOpens}
                open={filters.open.includes(c.componentId)}
                onToggle={() => toggleOpen(c.componentId)}
                toggleRef={(el) => {
                  if (el) toggles.current.set(c.componentId, el);
                  else toggles.current.delete(c.componentId);
                }}
              />
            ))}
          </TableBody>
        </Table>
      )}
      {change && gone.length > 0 && !filtering ? (
        <p className="pt-1 text-sm text-muted-foreground tabular-nums">
          {gone.length.toLocaleString()} {gone.length === 1 ? "component" : "components"} gone since {formatShortDay(change.since)} · {formatChangeArrow(gone.reduce((sum, delta) => sum + delta, 0))}
        </p>
      ) : null}
    </div>
  );
}

const ROW = "relative cursor-pointer";
/** Covers its row, so a press anywhere on the row is a press on it. */
const COVERS_ROW = "focus-row after:absolute after:inset-0";
const NAME_CELL = cn("group block w-full min-w-0 px-3 py-2 max-sm:ps-0", COVERS_ROW);
const VERSION_CELL = "font-mono text-xs tabular-nums text-muted-foreground max-sm:hidden";

/** A component's row, then while it's open, one for each of its repos. `indent` leaves room for the arrow other rows have. */
function ComponentRows({ component: c, spread, versioned, via, change, search, indent, open, onToggle, toggleRef }: {
  component: PackageComponentRow;
  spread: (typeof SPREAD)[keyof typeof SPREAD];
  versioned: boolean;
  /** The table has the Used through and Direct columns. */
  via: boolean;
  /** Its change in uses, null when that isn't known; absent when the table has no Change column. */
  change: number | null | undefined;
  search: string;
  indent: boolean;
  open: boolean;
  onToggle: () => void;
  toggleRef: (el: HTMLButtonElement | null) => void;
}) {
  const versions = sortByVersion([...c.repos, ...(c.through ?? [])], "asc").flatMap(r => r.version ?? []);
  const [oldest] = versions;
  const newest = versions.at(-1);
  const title = c.deprecated ? `${c.displayName} (deprecated)` : c.displayName;
  const name = (
    <span className={cn("block min-w-0 flex-1", indent && !opens(c) && "ps-6")}>
      <span className="flex min-w-0 items-center gap-2 font-medium">
        <span className="truncate group-hover:underline">{c.displayName}</span>
        {c.deprecated ? <DeprecatedMark /> : null}
      </span>
      {c.disambiguator ? (
        <span className="block truncate font-mono text-code text-muted-foreground" title={c.disambiguator}>
          {shortenPath(c.disambiguator)}
        </span>
      ) : null}
      <WrittenName component={c} search={search} />
      {c.through?.length ? (
        <span className="block truncate text-xs text-muted-foreground sm:hidden">
          {c.through.map(t => `via ${t.displayName} ${t.occurrenceCount.toLocaleString()}`).join(" · ")}
        </span>
      ) : null}
      <span className="block text-xs text-muted-foreground tabular-nums sm:hidden">{plural(c[spread.sortKey], spread.noun)}</span>
    </span>
  );
  return (
    <>
      <TableRow className={ROW}>
        <TableCell className="w-full max-w-0 p-0">
          {opens(c) ? (
            <TableRowButton ref={toggleRef} aria-expanded={open} title={title} onClick={onToggle} className={cn(NAME_CELL, "flex items-start")}>
              <ChevronRight aria-hidden className={cn("mt-0.5 size-4 shrink-0 text-muted-foreground transition-transform motion-reduce:transition-none", open && "rotate-90")} />
              {name}
            </TableRowButton>
          ) : (
            <Link href={soleUseHref(c)} title={title} className={NAME_CELL}>
              {name}
            </Link>
          )}
        </TableCell>
        {via ? (
          <TableCell className="max-sm:hidden">
            {c.through?.length ? (
              <span className="relative z-1 flex flex-wrap gap-1.5">
                {c.through.map(t => (
                  <Badge key={`${t.repoId} ${t.componentId}`} variant="secondary" className="tabular-nums" render={<Link href={componentHref(t.repoId, t.componentId)} />}>
                    via {t.displayName} {t.occurrenceCount.toLocaleString()}
                  </Badge>
                ))}
              </span>
            ) : <span className="text-muted-foreground">—</span>}
          </TableCell>
        ) : null}
        {versioned ? <TableCell className={VERSION_CELL}>{oldest && newest ? versionRangeLabel({ oldest, newest }) : "—"}</TableCell> : null}
        <TableCell className="text-right tabular-nums text-muted-foreground max-sm:hidden">{c[spread.sortKey].toLocaleString()}</TableCell>
        {via ? <TableCell className="text-right tabular-nums text-muted-foreground max-sm:hidden">{(c.directOccurrences ?? c.totalOccurrences).toLocaleString()}</TableCell> : null}
        <TableCell className="text-right font-medium tabular-nums max-sm:pe-0"><Uses n={c.totalOccurrences} /></TableCell>
        {change !== undefined ? (
          <TableCell className={cn("text-right tabular-nums max-sm:hidden", change ? deltaTone(change, c.deprecated) : "text-faint")}>
            <span aria-hidden>{change === null ? "—" : formatChangeArrow(change)}</span>
            <span className="sr-only">{change === null ? "unknown" : formatChange(change)}</span>
          </TableCell>
        ) : null}
      </TableRow>
      {open && opens(c) ? (
        <>
          {c.repos.map(r => (
            <RepoRow key={r.repoId} repoId={r.repoId} componentId={c.componentId} uses={r.occurrenceCount} versioned={versioned} via={via} version={r.version} changes={change !== undefined} />
          ))}
          {c.through?.map(t => (
            <RepoRow key={`${t.repoId} ${t.componentId}`} repoId={t.repoId} componentId={t.componentId} uses={t.occurrenceCount} versioned={versioned} via={via} version={t.version} changes={change !== undefined} note={`via ${t.displayName}`} counted />
          ))}
          {c.unlinkedRepos?.map(r => (
            <RepoRow key={r.repoId} repoId={r.repoId} componentId={c.componentId} uses={r.occurrenceCount} versioned={versioned} via={via} changes={change !== undefined} note={r.packageName === null ? "not linked, so not counted" : `counted in ${r.packageName}`} />
          ))}
        </>
      ) : null}
    </>
  );
}

/** A count of uses, named for screen readers on a phone, where the table has no headings. */
function Uses({ n }: { n: number }) {
  return <>{n.toLocaleString()}<span className="sr-only sm:hidden"> {n === 1 ? "use" : "uses"}</span></>;
}

/** `note` says why the repo's uses aren't in the component's count, unless `counted` (it says what they're through). */
function RepoRow({ repoId, componentId, uses, versioned, via, changes, version = null, note, counted = false }: {
  repoId: string;
  componentId: string;
  uses: number;
  versioned: boolean;
  via: boolean;
  changes: boolean;
  version?: string | null;
  note?: string;
  counted?: boolean;
}) {
  return (
    <TableRow className={ROW}>
      <TableCell className="w-full max-w-0 ps-9 max-sm:ps-6">
        <span className="flex flex-wrap items-baseline gap-x-3 whitespace-normal">
          <Link href={componentHref(repoId, componentId)} className={cn("min-w-0 wrap-anywhere hover:underline", COVERS_ROW)}>{repoId}</Link>
          {version ? <span className="font-mono text-xs tabular-nums text-muted-foreground sm:hidden">{version}</span> : null}
          {note ? <span className="text-xs text-muted-foreground">{note}</span> : null}
        </span>
      </TableCell>
      {via ? <TableCell className="max-sm:hidden" /> : null}
      {versioned ? <TableCell className={VERSION_CELL}>{version ?? "—"}</TableCell> : null}
      <TableCell className="max-sm:hidden" />
      {via ? <TableCell className="max-sm:hidden" /> : null}
      <TableCell className={cn("text-right tabular-nums max-sm:pe-0", note && !counted && "text-muted-foreground")}><Uses n={uses} /></TableCell>
      {changes ? <TableCell className="max-sm:hidden" /> : null}
    </TableRow>
  );
}
