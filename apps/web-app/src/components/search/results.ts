import type { ComponentSummary, DigestScan, PackageSummary } from "@scoutui/web-shared";
import { type ComponentRow, type EverythingResult, searchEverything } from "@/lib/identity-search";

/** Each component's uses in each repo that holds it, by component id. */
export type Holdings = Record<string, Record<string, number>>;
export type Sort = "best" | "uses";

export const resultsTitle = (query: string) => (query.trim() ? `Results for "${query.trim()}"` : "Search");

export function repoHoldings(scans: DigestScan[]): Holdings {
  const holdings: Holdings = {};
  for (const scan of scans) {
    for (const c of scan.components) {
      const repos = holdings[c.id] ?? {};
      repos[scan.meta.repo.id] = (repos[scan.meta.repo.id] ?? 0) + c.stats.occurrenceCount;
      holdings[c.id] = repos;
    }
  }
  return holdings;
}

export function reposOf(component: ListedComponent, holdings: Holdings): Record<string, number> {
  return component.repoId === null ? holdings[component.componentId] ?? {} : { [component.repoId]: component.totalOccurrences };
}

/** What the results page sends the browser of each component and package. */
export type ListedComponent = Omit<ComponentSummary, "kind" | "usage" | "tags">;
export type ListedPackage = Pick<PackageSummary, "packageName" | "totalOccurrences" | "consumerCount">;

type Lists = { components: ListedComponent[]; packages: ListedPackage[] };

const total = (counts: number[]) => counts.reduce((sum, n) => sum + n, 0);

/** The lists as they stand in just the repos of `selected`: their uses and repo counts there, and nothing those repos don't hold. */
function inRepos({ components, packages }: Lists, holdings: Holdings, selected: ReadonlySet<string>): Lists {
  const held = components.flatMap((c) => {
    const repos = Object.entries(reposOf(c, holdings)).filter(([repoId]) => selected.has(repoId));
    if (repos.length === 0) return [];
    const [sole] = repos;
    return [{
      component: { ...c, totalOccurrences: total(repos.map(([, n]) => n)), repoCount: repos.length, repoId: repos.length === 1 ? sole?.[0] ?? null : null },
      repoIds: repos.map(([repoId]) => repoId),
    }];
  });
  return {
    components: held.map((h) => h.component),
    packages: packages.flatMap((p) => {
      const own = held.filter((h) => h.component.packageName === p.packageName);
      return own.length ? [{ ...p, totalOccurrences: total(own.map((h) => h.component.totalOccurrences)), consumerCount: new Set(own.flatMap((h) => h.repoIds)).size }] : [];
    }),
  };
}

function search(lists: Lists, query: string): EverythingResult {
  // The search reads none of the fields the page leaves out.
  const { components, packages } = lists as { components: ComponentSummary[]; packages: PackageSummary[] };
  return searchEverything({ components, packages, repos: [], records: [], charts: [], query });
}

/**
 * The part of the lists `findResults` needs for one query, whatever is then chosen: the matching components and
 * packages, and every component of a matching package, which a repo filter adds up.
 */
export function matchingLists({ components, packages }: { components: ComponentSummary[]; packages: PackageSummary[] }, query: string): Lists {
  const found = search({ components, packages }, query);
  const ids = new Set(found.components.map((row) => row.pick.componentId));
  const names = new Set(found.packages.map((m) => m.summary.packageName));
  return {
    components: components
      .filter((c) => ids.has(c.componentId) || (c.packageName !== null && names.has(c.packageName)))
      .map(({ kind, usage, tags, ...listed }) => listed),
    packages: packages
      .filter((p) => names.has(p.packageName))
      .map(({ packageName, totalOccurrences, consumerCount }) => ({ packageName, totalOccurrences, consumerCount })),
  };
}

const sorted = (values: Iterable<string>) => [...new Set(values)].sort((a, b) => a.localeCompare(b));

/**
 * The components and packages the top bar's search finds, narrowed to the chosen repos and packages, in its order
 * unless sorted by use. The options are every repo and package the unfiltered results hold, and whatever is chosen.
 */
export function findResults({ components, packages, holdings, query, repos, packageNames, sort }: Lists & {
  holdings: Holdings; query: string; repos: readonly string[]; packageNames: readonly string[]; sort: Sort;
}) {
  const everything = search({ components, packages }, query);
  const repoOptions = sorted([...everything.components.flatMap((row) => Object.keys(reposOf(row.pick, holdings))), ...repos]);
  const packageOptions = sorted([
    ...everything.packages.map((m) => m.summary.packageName),
    ...everything.components.flatMap((row) => row.packageName ?? []),
    ...packageNames,
  ]);

  let lists: Lists = { components, packages };
  if (repos.length) lists = inRepos(lists, holdings, new Set(repos));
  if (packageNames.length) {
    const chosen = new Set(packageNames);
    lists = {
      components: lists.components.filter((c) => c.packageName !== null && chosen.has(c.packageName)),
      packages: lists.packages.filter((p) => chosen.has(p.packageName)),
    };
  }
  const found = repos.length || packageNames.length ? search(lists, query) : everything;
  const byUse = (a: ComponentRow<ComponentSummary>, b: ComponentRow<ComponentSummary>) => b.pick.totalOccurrences - a.pick.totalOccurrences;
  return {
    components: sort === "uses" ? [...found.components].sort(byUse) : found.components,
    packages: found.packages,
    repoOptions,
    packageOptions,
    unfiltered: everything.components.length + everything.packages.length,
  };
}
