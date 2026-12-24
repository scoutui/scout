"use client";
import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ChevronDown, Search } from "lucide-react";
import type { ComponentSummary } from "@scoutui/web-shared";
import { DeprecatedBadge } from "@/components/deprecated-mark";
import { count, marked, WrittenAs } from "@/components/grouped-search";
import { MAIN_HEADING } from "@/components/nav/skip-link";
import { PackageName } from "@/components/package-name";
import { findResults, type Holdings, type ListedComponent, type ListedPackage, reposOf, resultsTitle, type Sort } from "@/components/search/results";
import { Button } from "@/components/ui/button";
import { CellLink } from "@/components/ui/cell-link";
import { DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { EmptyState } from "@/components/ui/empty-state";
import { NoMatches } from "@/components/ui/no-matches";
import { SearchInput } from "@/components/ui/search-input";
import { type SortOption, SortSelect } from "@/components/ui/sort-select";
import { TableSkeleton } from "@/components/ui/table-skeleton";
import { Table, TableBody, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { componentHref } from "@/lib/component-href";
import type { ComponentRow, SummaryMatch } from "@/lib/identity-search";
import { componentAcrossReposHref } from "@/lib/package-facets";
import { hrefWithQuery, type QueryParams } from "@/lib/query-string";
import { shortenPath } from "@/lib/shorten-path";
import { useQueryParamsState } from "@/lib/use-query-synced-state";
import { cn } from "@/lib/utils";

export const PAGE_SIZE = 50;
/** How long typing pauses before the page asks for the new query's results. */
export const LOAD_AFTER_MS = 200;

type Filters = { query: string; repos: string[]; packageNames: string[]; sort: Sort };

const PARAMS = ["q", "repo", "package", "sort"] as const;
const SORTS: SortOption<Sort>[] = [{ key: "best", dir: "asc", label: "Best match" }, { key: "uses", dir: "desc", label: "Most used" }];

const parse = (params: URLSearchParams): Filters => ({
  query: params.get("q") ?? "",
  repos: params.getAll("repo"),
  packageNames: params.getAll("package"),
  sort: params.get("sort") === "uses" ? "uses" : "best",
});

const serialize = ({ query, repos, packageNames, sort }: Filters): QueryParams => [
  ...(query ? [["q", query] as const] : []),
  ...repos.map((repo) => ["repo", repo] as const),
  ...packageNames.map((name) => ["package", name] as const),
  ...(sort === "uses" ? [["sort", sort] as const] : []),
];

/** The lists hold what `loadedQuery` finds. Until a newly typed query's arrive, the last results stay listed. */
export function SearchResults({ components, packages, holdings, loadedQuery }: {
  components: ListedComponent[]; packages: ListedPackage[]; holdings: Holdings; loadedQuery: string;
}) {
  const router = useRouter();
  const field = useRef<HTMLInputElement>(null);
  const [filters, setFilters] = useQueryParamsState(PARAMS, parse, serialize);
  const searchParams = useSearchParams();
  const type = searchParams.get("type");
  const shownType = type === "components" || type === "packages" ? type : null;
  const query = filters.query.trim();
  const loading = query !== "" && query !== loadedQuery;
  const found = findResults({ components, packages, holdings, ...filters, query: loadedQuery });
  const filtered = filters.repos.length > 0 || filters.packageNames.length > 0;
  const counts = { components: found.components.length, packages: found.packages.length };
  const listed = shownType ? counts[shownType] : counts.components + counts.packages;

  const typeHref = (next: string | null) => {
    const kept = [...searchParams].filter(([name]) => name !== "type");
    return hrefWithQuery("/search", next ? [...kept, ["type", next]] : kept);
  };
  // biome-ignore lint/correctness/useExhaustiveDependencies: each keystroke restarts the pause
  useEffect(() => {
    if (!loading) return;
    const timer = setTimeout(() => router.refresh(), LOAD_AFTER_MS);
    return () => clearTimeout(timer);
  }, [loading, query, router]);

  const title = resultsTitle(filters.query);
  // The server titles the tab for the query it loaded, and typing changes the query without it.
  // biome-ignore lint/correctness/useExhaustiveDependencies: loading a query's results titles the tab again
  useEffect(() => {
    document.title = `${title} · Scout`;
  }, [title, loadedQuery]);

  /** Clearing removes the button pressed, so focus moves to the search field. */
  function clear(next: Partial<Filters>) {
    setFilters({ ...filters, repos: [], packageNames: [], ...next });
    field.current?.focus();
  }

  const tabs = [
    { type: null, label: "All", count: counts.components + counts.packages },
    { type: "components", label: "Components", count: counts.components },
    { type: "packages", label: "Packages", count: counts.packages },
  ];

  return (
    <div className="space-y-4">
      <div className="-mt-4 sm:-mt-6">
        <header className="relative flex min-h-13 flex-wrap items-center gap-x-4 after:pointer-events-none after:absolute after:inset-x-0 after:bottom-0 after:h-px after:full-bleed-line md:flex-nowrap">
          <h1
            {...MAIN_HEADING}
            title={query || undefined}
            className="flex min-h-13 min-w-0 scroll-mt-(--top-bar-height) items-center text-base font-semibold max-md:basis-full md:w-64 md:flex-none md:border-e md:border-border/70 xl:w-83"
          >
            <span className="truncate pe-3">{title}</span>
          </h1>
          {query && loadedQuery ? (
            <nav aria-label="Result types" className="flex items-stretch gap-4 self-stretch sm:gap-5">
              {tabs.map((tab) => (
                <Link
                  key={tab.label}
                  href={typeHref(tab.type)}
                  aria-current={shownType === tab.type ? "page" : undefined}
                  className="inline-flex items-center gap-1.5 border-b-2 border-transparent py-3 text-sm text-muted-foreground transition-colors hover:text-foreground aria-[current=page]:border-foreground aria-[current=page]:font-medium aria-[current=page]:text-foreground"
                >
                  {tab.label}
                  <span className="text-xs text-muted-foreground tabular-nums">{tab.count.toLocaleString()}</span>
                </Link>
              ))}
            </nav>
          ) : null}
        </header>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <search className="max-sm:basis-full sm:w-70">
          <SearchInput
            ref={field}
            type="search"
            aria-label="Search components and packages"
            placeholder="Search components and packages…"
            value={filters.query}
            onValueChange={(next) => setFilters({ ...filters, query: next })}
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="none"
            spellCheck={false}
          />
        </search>
        {query ? (
          <>
            <FilterMenu label="Repo" options={found.repoOptions} selected={filters.repos} onSelect={(repos) => setFilters({ ...filters, repos })} />
            <FilterMenu label="Package" options={found.packageOptions} selected={filters.packageNames} onSelect={(packageNames) => setFilters({ ...filters, packageNames })} />
            {filtered ? (
              <Button variant="ghost" className="text-muted-foreground" onClick={() => clear({})}>
                Clear filters
              </Button>
            ) : null}
          </>
        ) : null}
      </div>
      <output className="sr-only">{query && !loading ? count(listed, "result") : ""}</output>

      {!query ? (
        <EmptyState icon={<Search className="size-6" />} title="Type to search components and packages." />
      ) : loading && !loadedQuery ? (
        <TableSkeleton flush rows={8} columns={4} />
      ) : found.unfiltered === 0 ? (
        <NoMatches clearLabel="Clear search" onClear={() => clear({ query: "" })}>
          No components or packages match “{loadedQuery}”.
        </NoMatches>
      ) : counts.components + counts.packages === 0 ? (
        <NoMatches clearLabel="Clear filters" onClear={() => clear({})}>
          No results with these filters.
        </NoMatches>
      ) : listed === 0 ? (
        <p className="py-12 text-center text-sm text-muted-foreground">No {shownType} match “{loadedQuery}”.</p>
      ) : (
        <div aria-busy={loading || undefined} className="space-y-6 transition-opacity aria-busy:opacity-60">
          {shownType !== "components" && counts.packages > 0 ? <PackageResults packages={found.packages} /> : null}
          {shownType !== "packages" && counts.components > 0 ? (
            <ComponentResults
              list={JSON.stringify([filters, shownType])}
              rows={found.components}
              holdings={holdings}
              repos={filters.repos}
              sort={filters.sort}
              onSort={(sort) => setFilters({ ...filters, sort })}
            />
          ) : null}
        </div>
      )}
    </div>
  );
}

function FilterMenu({ label, options, selected, onSelect }: { label: string; options: string[]; selected: string[]; onSelect: (selected: string[]) => void }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button variant="outline" className="font-normal" />}>
        {label}
        {selected.length ? <span className="text-xs font-semibold tabular-nums">{selected.length.toLocaleString()}</span> : null}
        <ChevronDown aria-hidden />
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-auto max-w-[min(24rem,var(--available-width))] min-w-48">
        {options.map((option) => (
          <DropdownMenuCheckboxItem
            key={option}
            checked={selected.includes(option)}
            onCheckedChange={(checked) => onSelect(checked ? [...selected, option] : selected.filter((s) => s !== option))}
          >
            <span className="min-w-0 [overflow-wrap:anywhere]">{option}</span>
          </DropdownMenuCheckboxItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function SectionHeading({ title, total, children }: { title: string; total: number; children?: React.ReactNode }) {
  return (
    <div className="flex min-h-8 items-center justify-between gap-2">
      <h2 className="text-base font-semibold">
        {title} <span className="text-xs font-normal text-muted-foreground tabular-nums">{total.toLocaleString()}</span>
      </h2>
      {children}
    </div>
  );
}

/** A count of uses, after a bar showing it against the largest count in the list. */
function Uses({ uses, max, deprecated = false }: { uses: number; max: number; deprecated?: boolean }) {
  return (
    <span className="flex items-center justify-end gap-3">
      <span aria-hidden className="h-1 w-16 overflow-hidden rounded-full bg-muted max-sm:hidden lg:w-24">
        <span className={cn("block h-full rounded-full", deprecated ? "bg-status-warn" : "bg-(--viz-primary)")} style={{ width: `${max ? (uses / max) * 100 : 0}%` }} />
      </span>
      <span className="min-w-10 text-end font-medium tabular-nums">{uses.toLocaleString()}</span>
    </span>
  );
}

const USES_COLUMN = "w-20 sm:w-40 lg:w-48";

function PackageResults({ packages }: { packages: SummaryMatch<ListedPackage>[] }) {
  const max = Math.max(...packages.map((p) => p.summary.totalOccurrences));
  return (
    <section aria-label="Packages">
      <SectionHeading title="Packages" total={packages.length} />
      <Table flush className="table-fixed">
        <TableHeader className="sr-only">
          <TableRow>
            <TableHead>Package</TableHead>
            <TableHead className="w-24 max-md:hidden">Repos</TableHead>
            <TableHead className={USES_COLUMN}>Uses</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {packages.map(({ summary, matched }) => {
            const href = `/packages/${encodeURIComponent(summary.packageName)}`;
            return (
              <TableRow key={summary.packageName}>
                <CellLink href={href} title={summary.packageName} className="max-md:whitespace-normal max-md:[overflow-wrap:anywhere] md:truncate">
                  {marked(summary.packageName, matched)}
                  <span className="block text-xs text-muted-foreground md:hidden">{count(summary.consumerCount, "repo")}</span>
                </CellLink>
                <CellLink href={href} tabIndex={-1} cellClassName="w-24 max-md:hidden" className="text-muted-foreground tabular-nums">
                  {count(summary.consumerCount, "repo")}
                </CellLink>
                <CellLink href={href} tabIndex={-1} cellClassName={USES_COLUMN}>
                  <Uses uses={summary.totalOccurrences} max={max} />
                </CellLink>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </section>
  );
}

function ComponentResults({ list, rows, holdings, repos, sort, onSort }: {
  /** Names the query, filters and order, so another of them starts again at the first rows. */
  list: string;
  rows: ComponentRow<ComponentSummary>[]; holdings: Holdings; repos: string[]; sort: Sort; onSort: (sort: Sort) => void;
}) {
  const [paged, setPaged] = useState({ list, limit: PAGE_SIZE });
  if (paged.list !== list) setPaged({ list, limit: PAGE_SIZE });
  const limit = paged.list === list ? paged.limit : PAGE_SIZE;
  const body = useRef<HTMLDivElement>(null);
  const shown = rows.slice(0, limit);
  const max = Math.max(...rows.map((r) => r.pick.totalOccurrences));

  /** Lists the next rows and moves focus to the first one added. */
  function showMore() {
    const first = shown.length;
    flushSync(() => setPaged({ list, limit: limit + PAGE_SIZE }));
    body.current?.querySelectorAll("tbody tr")[first]?.querySelector("a")?.focus();
  }

  return (
    <section aria-label="Components">
      <SectionHeading title="Components" total={rows.length}>
        <SortSelect options={SORTS} sortKey={sort} sortDir={sort === "uses" ? "desc" : "asc"} onToggle={onSort} />
      </SectionHeading>
      <div ref={body}>
        <Table flush className="table-fixed">
          <TableHeader>
            <TableRow>
              <TableHead>Component</TableHead>
              <TableHead className="w-1/4 max-md:hidden">Package</TableHead>
              <TableHead className="w-1/4 max-md:hidden">Repo</TableHead>
              <TableHead className={cn(USES_COLUMN, "text-right")}>Uses</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {shown.map((row) => <ComponentResult key={row.pick.componentId} row={row} holdings={holdings} repos={repos} max={max} />)}
          </TableBody>
        </Table>
      </div>
      {rows.length > PAGE_SIZE ? (
        <div className="flex flex-wrap items-center gap-3 pt-3">
          {shown.length < rows.length ? (
            <Button variant="outline" onClick={showMore}>Show {Math.min(PAGE_SIZE, rows.length - shown.length)} more</Button>
          ) : null}
          <span className="text-xs text-muted-foreground tabular-nums">{shown.length.toLocaleString()} of {rows.length.toLocaleString()} shown</span>
        </div>
      ) : null}
    </section>
  );
}

function ComponentResult({ row, holdings, repos, max }: { row: ComponentRow<ComponentSummary>; holdings: Holdings; repos: string[]; max: number }) {
  const { pick } = row;
  const heldIn = Object.keys(reposOf(pick, holdings)).filter((repo) => repos.length === 0 || repos.includes(repo));
  const href = pick.repoId === null ? componentAcrossReposHref(pick) : componentHref(pick.repoId, pick.componentId);
  const repoText = pick.repoId ?? count(pick.repoCount, "repo");
  const packageText = row.packageName ?? "Local";
  return (
    <TableRow>
      <CellLink href={href}>
        <span className="flex min-w-0 items-center gap-2">
          <span className="truncate">
            {marked(row.exportName, row.matched)}
            {row.disambiguator ? (
              <span title={row.disambiguator} className="font-mono text-code text-muted-foreground"> {shortenPath(row.disambiguator)}</span>
            ) : null}
          </span>
          {pick.deprecated ? <DeprecatedBadge /> : null}
        </span>
        {row.written ? <WrittenAs written={row.written} /> : null}
        <span className="block truncate text-xs text-muted-foreground md:hidden">
          {packageText} · {repoText}
        </span>
      </CellLink>
      <CellLink href={href} tabIndex={-1} title={packageText} cellClassName="max-md:hidden" className="text-muted-foreground">
        {row.packageName === null ? packageText : <PackageName name={row.packageName} />}
      </CellLink>
      <CellLink href={href} tabIndex={-1} title={heldIn.join(", ")} cellClassName="max-md:hidden" className="truncate text-muted-foreground">
        {repoText}
      </CellLink>
      <CellLink href={href} tabIndex={-1} cellClassName={USES_COLUMN}>
        <Uses uses={pick.totalOccurrences} max={max} deprecated={pick.deprecated} />
      </CellLink>
    </TableRow>
  );
}
