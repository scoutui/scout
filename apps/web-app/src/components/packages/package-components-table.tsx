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
import { SearchInput } from "@/components/ui/search-input";
import { TextLink } from "@/components/ui/text-link";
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
import { shortenPath } from "@/lib/shorten-path";
import { cn } from "@/lib/utils";

type SortKey = "displayName" | "consumerCount" | "fileCount" | "totalOccurrences";
const DESC_KEYS: ReadonlySet<SortKey> = new Set(["consumerCount", "fileCount", "totalOccurrences"]);
const SPREAD = {
  repos: { sortKey: "consumerCount", label: "Repos", noun: "repo" },
  files: { sortKey: "fileCount", label: "Files", noun: "file" },
} as const;

/** Whether a component's row opens on its repos: it's in several, counting those that don't link a tag to this package. */
const opens = (c: PackageComponentRow) => c.repos.length + (c.unlinkedRepos?.length ?? 0) > 1;

/**
 * A package's components. One in a single repo links to its page there; one in several opens in place on those repos.
 * A row the address opens, rather than a press here, is scrolled to and focused.
 * The column before Uses counts repos for a package several repos use, else files.
 */
export function PackageComponentsTable({
  components,
  severalRepos,
}: {
  components: PackageComponentRow[];
  severalRepos: boolean;
}) {
  const [filters, setFilters] = useQueryParamsState<PackageComponentFilters>(PACKAGE_COMPONENT_FILTER_PARAMS, paramsToPackageComponentFilters, packageComponentFiltersToParams);
  // Default: most-used first (matches the projection's own ordering).
  const { sortKey, sortDir, toggleSort } = useSort<SortKey>("totalOccurrences", "desc", DESC_KEYS);
  const spread = severalRepos ? SPREAD.repos : SPREAD.files;

  const deprecatedCount = useMemo(() => components.filter(c => c.deprecated && isUsed(c)).length, [components]);
  const unusedCount = useMemo(() => components.filter(c => !isUsed(c)).length, [components]);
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
    return sortRows(filtered, sortKey, sortDir, (r, k) => r[k]);
  }, [components, filters, sortKey, sortDir]);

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
              <TableHead className="text-right sm:min-w-24" aria-sort={ariaSort(spread.sortKey, sortKey, sortDir)}>
                <SortButton label={spread.label} sortKey={spread.sortKey} current={sortKey} dir={sortDir} onClick={toggleSort} align="right" />
              </TableHead>
              <TableHead className="text-right sm:min-w-24" aria-sort={ariaSort("totalOccurrences", sortKey, sortDir)}>
                <SortButton label="Uses" sortKey="totalOccurrences" current={sortKey} dir={sortDir} onClick={toggleSort} align="right" />
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody className="max-sm:*:border-b">
            {visible.map(c => (
              <ComponentRows
                key={c.componentId}
                component={c}
                spread={spread}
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
    </div>
  );
}

const NAME_CELL = "group block w-full min-w-0 px-3 py-2 max-sm:ps-0";

/** A component's row, then while it's open, one for each of its repos. `indent` leaves room for the arrow other rows have. */
function ComponentRows({ component: c, spread, search, indent, open, onToggle, toggleRef }: {
  component: PackageComponentRow;
  spread: (typeof SPREAD)[keyof typeof SPREAD];
  search: string;
  indent: boolean;
  open: boolean;
  onToggle: () => void;
  toggleRef: (el: HTMLButtonElement | null) => void;
}) {
  const [first] = c.repos;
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
      <span className="block text-xs text-muted-foreground tabular-nums sm:hidden">{plural(c[spread.sortKey], spread.noun)}</span>
    </span>
  );
  return (
    <>
      <TableRow>
        <TableCell className="w-full max-w-0 p-0">
          {opens(c) ? (
            <TableRowButton ref={toggleRef} aria-expanded={open} title={title} onClick={onToggle} className={cn(NAME_CELL, "focus-panel-row flex items-start")}>
              <ChevronRight aria-hidden className={cn("mt-0.5 size-4 shrink-0 text-muted-foreground transition-transform motion-reduce:transition-none", open && "rotate-90")} />
              {name}
            </TableRowButton>
          ) : (
            <Link href={componentHref(first?.repoId ?? "", c.componentId)} title={title} className={cn(NAME_CELL, "focus-panel-row")}>
              {name}
            </Link>
          )}
        </TableCell>
        <TableCell className="text-right tabular-nums text-muted-foreground max-sm:hidden">{c[spread.sortKey].toLocaleString()}</TableCell>
        <TableCell className="text-right font-medium tabular-nums max-sm:pe-0"><Uses n={c.totalOccurrences} /></TableCell>
      </TableRow>
      {open && opens(c) ? (
        <>
          {c.repos.map(r => (
            <RepoRow key={r.repoId} repoId={r.repoId} componentId={c.componentId} uses={r.occurrenceCount}>
              {r.version ? <span className="font-mono tabular-nums">{r.version}</span> : null}
            </RepoRow>
          ))}
          {c.unlinkedRepos?.map(r => (
            <RepoRow key={r.repoId} repoId={r.repoId} componentId={c.componentId} uses={r.occurrenceCount} uncounted>
              {r.packageName === null ? "not linked, so not counted" : `counted in ${r.packageName}`}
            </RepoRow>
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

function RepoRow({ repoId, componentId, uses, uncounted = false, children }: {
  repoId: string;
  componentId: string;
  uses: number;
  uncounted?: boolean;
  children: React.ReactNode;
}) {
  return (
    <TableRow>
      <TableCell className="w-full max-w-0 ps-9 max-sm:ps-6">
        <span className="flex flex-wrap items-baseline gap-x-3 whitespace-normal">
          <TextLink href={componentHref(repoId, componentId)} className="min-w-0 wrap-anywhere">{repoId}</TextLink>
          <span className="text-xs text-muted-foreground">{children}</span>
        </span>
      </TableCell>
      <TableCell className="max-sm:hidden" />
      <TableCell className={cn("text-right tabular-nums max-sm:pe-0", uncounted && "text-muted-foreground")}><Uses n={uses} /></TableCell>
    </TableRow>
  );
}
