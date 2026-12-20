import type { ChartType, CohortSelector, ComponentSummary, GovernanceRecord, GovernanceTarget, PackageSummary, RepoSummary, TagRule } from "@scoutui/web-shared";
import { cohortKey, tagMatchesPackage, targetConflict } from "@scoutui/web-shared/client";
import type { PickableComponent } from "@/lib/chart-builder-series";

export type IdentityPick = { packageName: string; exportName?: string };

/**
 * A row a search lists. Each carries `pick`, what choosing it gives the caller, and `added` when the search is for
 * a list that adds several and that row is already added.
 */
export type SearchRow<T = IdentityPick> =
  | {
      kind: "component";
      packageName: string | null;
      exportName: string;
      /** Set when two components can share a package and name, with the path that tells them apart. */
      componentId?: string;
      disambiguator?: string | null;
      /** Defined in a scanned repo rather than imported from a package, with the repo when one repo's scans hold it. */
      local?: boolean;
      repoId?: string | undefined;
      refusal: string | null;
      matched: Array<[number, number]>;
      /** The other names files render it under. */
      writtenNames?: readonly string[] | undefined;
      /** The written name the search finds it by when its own name doesn't match as well, with the parts that matched. */
      written?: { name: string; matched: Array<[number, number]> };
      pick: T;
      added?: boolean;
    }
  /** A tag, with how many of the listed packages it matches. */
  | { kind: "tag"; tagId: string; label: string; packages: number; matched: Array<[number, number]>; pick: T; added?: boolean }
  | { kind: "local"; label: string; components: number; matched: Array<[number, number]>; pick: T; added?: boolean };

/** A component row a search lists. */
export type ComponentRow<T> = Extract<SearchRow<T>, { kind: "component" }>;

export type SearchInput = {
  mode: "source" | "successor";
  sources: GovernanceTarget[];
  query: string;
  /** The package whose components to list. */
  scope: string | null;
  records: GovernanceRecord[];
  /** The record being edited: its own target stays pickable. */
  editingId?: string | undefined;
  /** In successor mode, the record's source: a component is left out of the list, a whole package can't be picked. */
  exclude?: IdentityPick | null | undefined;
  /** In successor mode, a package's components that share a word with this list first. */
  similarTo?: string | null | undefined;
};

export const MAX_COMPONENT_ROWS = 50;
export const LOCAL_COMPONENTS = "Local components";

type Range = [number, number];
type Word = { start: number; text: string };
type Match = { tier: number; matched: Range[] };
/** A component's match, with the written name that matched when its own name doesn't match as well. */
type ComponentMatch = Match & { written?: { name: string; matched: Range[] } };

/** A name's words, lower-cased: split at anything but letters and digits, at capitals and at digits (`NButton` is `n`, `button`). */
function words(name: string): Word[] {
  return [...name.matchAll(/[A-Z]+(?![a-z])|[A-Z]?[a-z]+|[0-9]+/g)].map((m) => ({ start: m.index, text: m[0].toLowerCase() }));
}

/** The term split into parts that start consecutive words, the first word anywhere (`dp` in DialogPopup). */
function wordStarts(term: string, ws: Word[]): Range[] | null {
  const from = (at: number, wi: number): Range[] | null => {
    if (at === term.length) return [];
    const w = ws[wi];
    if (!w) return null;
    for (let k = Math.min(w.text.length, term.length - at); k >= 1; k--) {
      if (w.text.slice(0, k) !== term.slice(at, at + k)) continue;
      const rest = from(at + k, wi + 1);
      if (rest) return [[w.start, w.start + k], ...rest];
    }
    return null;
  };
  for (let wi = 0; wi < ws.length; wi++) {
    const found = from(0, wi);
    if (found) return found;
  }
  return null;
}

/**
 * How one lower-case term matches a name: 0 the whole name, 1 its start, 2 the start
 * of one of its words, 3 the starts of consecutive words, 4 the start of a word in
 * the package, 5 anywhere in either. Null when it doesn't match.
 */
function matchTerm(term: string, name: string, packageName: string | null): Match | null {
  const lower = name.toLowerCase();
  if (lower === term) return { tier: 0, matched: [[0, term.length]] };
  if (lower.startsWith(term)) return { tier: 1, matched: [[0, term.length]] };
  const ws = words(name);
  const word = ws.find((w) => w.text.startsWith(term));
  if (word) return { tier: 2, matched: [[word.start, word.start + term.length]] };
  const starts = term.length >= 2 ? wordStarts(term, ws) : null;
  if (starts) return { tier: 3, matched: starts };
  if (packageName !== null && words(packageName).some((w) => w.text.startsWith(term))) return { tier: 4, matched: [] };
  const at = lower.indexOf(term);
  if (at >= 0) return { tier: 5, matched: [[at, at + term.length]] };
  if (packageName?.toLowerCase().includes(term)) return { tier: 5, matched: [] };
  return null;
}

/**
 * How one lower-case term matches a package name: 0 the whole name, 1 its start or
 * the start of its first word after a leading `@`, 2 the start of any other word.
 * From a word's start the term runs on across separators: `example/new-ui` matches
 * `@example/new-ui` at 1, `old-ui` matches `@example/old-ui` at 2. Null when it
 * doesn't match.
 */
function matchPackageTerm(term: string, packageName: string): Match | null {
  const lower = packageName.toLowerCase();
  if (lower === term) return { tier: 0, matched: [[0, term.length]] };
  if (lower.startsWith(term)) return { tier: 1, matched: [[0, term.length]] };
  const word = words(packageName).find((w) => lower.startsWith(term, w.start));
  if (!word) return null;
  return { tier: word.start === 1 && lower.startsWith("@") ? 1 : 2, matched: [[word.start, word.start + term.length]] };
}

/** Every term must match; the weakest decides the tier. */
function matchEvery(terms: string[], matchOne: (term: string) => Match | null): Match | null {
  let tier = 0;
  const ranges: Range[] = [];
  for (const term of terms) {
    const m = matchOne(term);
    if (!m) return null;
    tier = Math.max(tier, m.tier);
    ranges.push(...m.matched);
  }
  return { tier, matched: merge(ranges) };
}

const matchAll = (terms: string[], name: string, packageName: string | null) => matchEvery(terms, (term) => matchTerm(term, name, packageName));

const matchPackage = (terms: string[], packageName: string) => matchEvery(terms, (term) => matchPackageTerm(term, packageName));

/** How a component matches by one name: every term matches that name or its package's, and at least one matches the name. */
function matchName(terms: string[], name: string, packageName: string | null): Match | null {
  const m = matchAll(terms, name, packageName);
  return m && m.matched.length > 0 ? m : null;
}

/**
 * How a component matches: by whichever of its own name and its written names matches best. A written name ranks just
 * after an own name that matches as well.
 */
function matchComponent<T>(terms: string[], row: ComponentRow<T>): ComponentMatch | null {
  const own = matchName(terms, row.exportName, row.packageName);
  const written = (row.writtenNames ?? []).flatMap((name): ComponentMatch[] => {
    const m = matchName(terms, name, row.packageName);
    return m ? [{ tier: m.tier + 0.5, matched: [], written: { name, matched: m.matched } }] : [];
  });
  return [...(own ? [own] : []), ...written].sort((a, b) => a.tier - b.tier)[0] ?? null;
}

/** The ranges sorted by start, overlapping ones joined. */
function merge(ranges: Range[]): Range[] {
  const out: Range[] = [];
  for (const [start, end] of [...ranges].sort((a, b) => a[0] - b[0])) {
    const last = out.at(-1);
    if (last && start <= last[1]) last[1] = Math.max(last[1], end);
    else out.push([start, end]);
  }
  return out;
}

/** Why a target can't take a new record, or null when it can. */
function refusal(pick: IdentityPick, records: GovernanceRecord[], editingId: string | undefined): string | null {
  const conflict = targetConflict(
    { grain: pick.exportName === undefined ? "package" : "component", targetPackage: pick.packageName, targetExport: pick.exportName ?? null },
    records,
    editingId,
  );
  if (conflict?.kind === "target_governed") return "Already recorded";
  if (conflict?.kind === "package_grain_overlap") return "Whole package recorded";
  if (conflict?.kind === "component_grain_overlap") {
    const n = conflict.existingIds.length;
    return `${n} component${n === 1 ? "" : "s"} already recorded`;
  }
  return null;
}

/**
 * A component a search can list: its row, its uses in each repo's latest scan, and when the newest scan holding it
 * was made, or null while a latest scan holds it.
 */
export type Candidate<T> = { row: ComponentRow<T>; occurrences: number; lastSeenAt: string | null };

type Ranked<T> = Candidate<T> & { tier: number };

/**
 * Components in use first, then by match, refused ones after the rest that match as well. Then those only older
 * scans hold, the most recently held first, then the most used, then by name and by package.
 */
const byRank = <T>(a: Ranked<T>, b: Ranked<T>) =>
  Number(a.lastSeenAt !== null) - Number(b.lastSeenAt !== null)
  || a.tier - b.tier
  || Number(a.row.refusal !== null) - Number(b.row.refusal !== null)
  || (b.lastSeenAt ?? "").localeCompare(a.lastSeenAt ?? "")
  || b.occurrences - a.occurrences
  || a.row.exportName.localeCompare(b.row.exportName)
  || (a.row.packageName ?? "").localeCompare(b.row.packageName ?? "");

/** The candidates `match` matches, best first, each row with the parts of its name, or of a written name, that matched. */
function rank<T>(candidates: Candidate<T>[], match: (row: ComponentRow<T>) => ComponentMatch | null): Ranked<T>[] {
  return candidates.flatMap((c): Ranked<T>[] => {
    const m = match(c.row);
    return m ? [{ ...c, row: { ...c.row, matched: m.matched, ...(m.written ? { written: m.written } : {}) }, tier: m.tier }] : [];
  }).sort(byRank);
}

/** How many components each package has among the targets. */
export function componentCounts(sources: { packageName: string; exportName?: string | undefined }[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const s of sources) {
    if (s.exportName !== undefined) counts.set(s.packageName, (counts.get(s.packageName) ?? 0) + 1);
  }
  return counts;
}

/** An open package lists this many of its most used components until Show all. */
export const FIRST_COMPONENTS = 5;

/** A package a search lists, with the components it lists under it. */
export type SearchGroup<T> = {
  packageName: string;
  /** How many components the package holds. */
  components: number;
  /** How many of them are in use, for a search that shows that instead. */
  inUse?: number;
  /** How many of its components the search matches by a name of theirs, or null when only the package's name matches. */
  matched: number | null;
  /** The components it lists while open: those matches, or else its FIRST_COMPONENTS most used. */
  rows: ComponentRow<T>[];
  /** Whether it offers the rest of its components: when the search matches its name and it holds more than `rows`. */
  more: boolean;
  /** Why the whole package can't be picked, or null when it can. */
  refusal: string | null;
};

/**
 * A search's components grouped by package, and those no package holds. `total` counts the components the search
 * lists when the list stops at `MAX_COMPONENT_ROWS`, otherwise null.
 */
export type GroupedRows<T> = { groups: SearchGroup<T>[]; unpackaged: ComponentRow<T>[]; total: number | null };

/**
 * A grouped search's result. With a package, `rows` are that package's components, the most used first; otherwise
 * they are the rows listed before the packages, of the kinds `R` names.
 */
export type GroupedResult<T, R = never> = GroupedRows<T> & { rows: Array<ComponentRow<T> | R> };

const queryTerms = (query: string) => query.trim().toLowerCase().split(/\s+/).filter(Boolean);

/**
 * Each package's candidates, how many it holds, and the order packages list in by use: those a latest scan holds
 * first, the most used first, then those only older scans hold, the most recently held first.
 */
function packageUse<T>(candidates: Candidate<T>[]) {
  const byPackage = new Map<string | null, Candidate<T>[]>();
  const uses = new Map<string, number>();
  // When the newest scan holding a package's components was made; "" once a latest scan holds one.
  const lastSeen = new Map<string, string>();
  for (const c of candidates) {
    const packageName = c.row.packageName;
    const own = byPackage.get(packageName);
    if (own) own.push(c);
    else byPackage.set(packageName, [c]);
    if (packageName === null) continue;
    uses.set(packageName, (uses.get(packageName) ?? 0) + c.occurrences);
    const seen = lastSeen.get(packageName);
    lastSeen.set(packageName, seen === "" || c.lastSeenAt === null ? "" : seen === undefined || c.lastSeenAt > seen ? c.lastSeenAt : seen);
  }
  const goneSince = (packageName: string) => lastSeen.get(packageName) ?? "";
  const byUse = (a: string, b: string) =>
    Number(goneSince(a) !== "") - Number(goneSince(b) !== "")
    || (uses.get(b) ?? 0) - (uses.get(a) ?? 0)
    || goneSince(b).localeCompare(goneSince(a))
    || a.localeCompare(b);
  return { byPackage, count: (packageName: string) => byPackage.get(packageName)?.length ?? 0, byUse };
}

const everyOne = (): Match => ({ tier: 0, matched: [] });

/** Every component a package holds, the most used first. */
export function listPackage<T>(candidates: Candidate<T>[], packageName: string): ComponentRow<T>[] {
  return rank(candidates.filter((c) => c.row.packageName === packageName), everyOne).map((r) => r.row);
}

/**
 * A search over components, grouped by package. With nothing typed, it lists every package in `packages` by use,
 * closed: with no components under it. Otherwise a package is listed when every word matches its name, or when it
 * holds components the search matches: every word matches one name of the component's, its own or a written one, or its
 * package's name, and at least one matches the component's. A package listed for its components lists those, best
 * first; one listed only for its name lists its FIRST_COMPONENTS most used. Packages list by their best match across
 * their name and their components, then by use. Components no package holds follow. Past `MAX_COMPONENT_ROWS`
 * components across the list, it stops. `refuseWhole` says why a package can't be picked whole.
 */
export function groupByPackage<T>(input: {
  candidates: Candidate<T>[];
  packages: Iterable<string>;
  query: string;
  refuseWhole?: ((packageName: string) => string | null) | undefined;
}): GroupedRows<T> {
  const terms = queryTerms(input.query);
  const { byPackage, count, byUse } = packageUse(input.candidates);
  const refusedWhole = (packageName: string) => input.refuseWhole?.(packageName) ?? null;
  if (terms.length === 0) {
    const groups = [...new Set(input.packages)].sort(byUse).map((packageName): SearchGroup<T> => ({
      packageName, components: count(packageName), matched: null, rows: [], more: false, refusal: refusedWhole(packageName),
    }));
    return { groups, unpackaged: [], total: null };
  }

  const found = new Map<string | null, Ranked<T>[]>();
  for (const r of rank(input.candidates, (row) => matchComponent(terms, row))) {
    const own = found.get(r.row.packageName);
    if (own) own.push(r);
    else found.set(r.row.packageName, [r]);
  }
  const named = new Map<string, number>();
  for (const name of new Set([...input.packages, ...byPackage.keys()])) {
    if (name === null) continue;
    const m = matchPackage(terms, name);
    if (m) named.set(name, m.tier);
  }

  const best = (name: string) => Math.min(named.get(name) ?? Number.POSITIVE_INFINITY, ...(found.get(name) ?? []).map((r) => r.tier));
  const listed = [...new Set([...named.keys(), ...[...found.keys()].filter((name) => name !== null)])]
    .sort((a, b) => best(a) - best(b) || byUse(a, b))
    .map((name) => {
      const matches = found.get(name);
      const rows = (matches ?? rank(byPackage.get(name) ?? [], everyOne).slice(0, FIRST_COMPONENTS)).map((r) => r.row);
      return { packageName: name, components: count(name), matched: matches?.length ?? null, rows, named: named.has(name) };
    });
  const loose = (found.get(null) ?? []).map((r) => r.row);

  const all = listed.reduce((n, g) => n + g.rows.length, loose.length);
  let room = MAX_COMPONENT_ROWS;
  const take = (rows: ComponentRow<T>[]) => {
    const kept = rows.slice(0, room);
    room -= kept.length;
    return kept;
  };
  const groups: SearchGroup<T>[] = [];
  for (const { named: byName, ...group } of listed) {
    if (room === 0 && group.rows.length > 0) break;
    const rows = take(group.rows);
    groups.push({ ...group, rows, more: byName && group.components > rows.length, refusal: refusedWhole(group.packageName) });
  }
  const unpackaged = take(loose);
  return { groups, unpackaged, total: all > MAX_COMPONENT_ROWS ? all : null };
}

const sameTarget = (a: IdentityPick, b: IdentityPick) =>
  a.packageName === b.packageName && (a.exportName ?? null) === (b.exportName ?? null);

function sharesWord(a: string, b: string): boolean {
  const other = new Set(words(b).map((w) => w.text));
  return words(a).some((w) => other.has(w.text));
}

/**
 * Governance's search over packages and components, grouped by package as `groupByPackage` groups them, or with
 * `scope`, that package's components. In source mode, a target that can't take a new record, whole package or
 * component, carries why. In successor mode, the record's source is left out, or when it's a whole package, can't be
 * picked whole, and a package's components that share a word with `similarTo` list first.
 */
export function searchTargets(input: SearchInput): GroupedResult<IdentityPick> {
  const refuse = (pick: IdentityPick) =>
    input.mode === "source" ? refusal(pick, input.records, input.editingId) : input.exclude && sameTarget(pick, input.exclude) ? "Being replaced" : null;
  const candidates = input.sources.flatMap((s): Candidate<IdentityPick>[] => {
    if (s.exportName === undefined) return [];
    const pick = { packageName: s.packageName, exportName: s.exportName };
    if (input.mode === "successor" && input.exclude && sameTarget(pick, input.exclude)) return [];
    const row: ComponentRow<IdentityPick> = {
      kind: "component", packageName: s.packageName, exportName: s.exportName, local: s.local === true, refusal: refuse(pick), matched: [], pick,
    };
    return [{ row, occurrences: s.occurrences, lastSeenAt: null }];
  });
  if (input.scope !== null) {
    const listed = listPackage(candidates, input.scope);
    const similarTo = input.mode === "successor" ? input.similarTo : null;
    const similar = similarTo ? listed.filter((r) => sharesWord(r.exportName, similarTo)) : [];
    return { rows: [...similar, ...listed.filter((r) => !similar.includes(r))], groups: [], unpackaged: [], total: null };
  }
  const packages = input.sources.map((s) => s.packageName);
  return { rows: [], ...groupByPackage({ candidates, packages, query: input.query, refuseWhole: (packageName) => refuse({ packageName }) }) };
}

export type SeriesSearchInput = {
  tags: Array<{ id: string; label: string; rule: TagRule }>;
  components: PickableComponent[];
  packages: string[];
  query: string;
  /** The package whose components to list. */
  scope: string | null;
  /** The `cohortKey` of each series the chart has. */
  added: ReadonlySet<string>;
};

export type SeriesSearchResult = GroupedResult<CohortSelector, Extract<SearchRow<CohortSelector>, { kind: "tag" | "local" }>>;

/** Each component as a row that picks it as a series. */
function seriesCandidates(components: PickableComponent[], added: ReadonlySet<string>): Candidate<CohortSelector>[] {
  return components.map((c) => {
    const pick: CohortSelector = { kind: "component", componentId: c.componentId };
    const row: ComponentRow<CohortSelector> = {
      kind: "component", packageName: c.packageName, exportName: c.displayName, componentId: c.componentId,
      disambiguator: c.disambiguator, writtenNames: c.writtenNames, local: c.local, repoId: c.repoId, refusal: null, matched: [], pick, added: added.has(cohortKey(pick)),
    };
    return { row, occurrences: c.occurrences, lastSeenAt: c.lastSeenAt };
  });
}

/** The chart builder's search over components, grouped by package, as `groupByPackage` groups them, with how many of each package's are in use. */
export function groupSeries(input: Pick<SeriesSearchInput, "components" | "packages" | "query" | "added">): GroupedRows<CohortSelector> {
  const result = groupByPackage({ candidates: seriesCandidates(input.components, input.added), packages: input.packages, query: input.query });
  const inUse = new Map<string | null, number>();
  for (const c of input.components) if (c.occurrences > 0) inUse.set(c.packageName, (inUse.get(c.packageName) ?? 0) + 1);
  return { ...result, groups: result.groups.map((g) => ({ ...g, inUse: inUse.get(g.packageName) ?? 0 })) };
}

/**
 * The chart builder's search, each row picking a series. It lists the tags and the Local components row the search
 * matches, every one with nothing typed, then its components grouped by package as `groupSeries` gives them. With
 * `scope`, it lists every component in that package, the most used first. Components only older scans hold follow
 * every one in use, the most recently held first.
 */
export function searchSeries(input: SeriesSearchInput): SeriesSearchResult {
  if (input.scope !== null) {
    return { rows: listPackage(seriesCandidates(input.components, input.added), input.scope), groups: [], unpackaged: [], total: null };
  }
  const terms = queryTerms(input.query);
  const isAdded = (sel: CohortSelector) => input.added.has(cohortKey(sel));
  const match = (name: string) => (terms.length === 0 ? everyOne() : matchAll(terms, name, null));

  const rows: SeriesSearchResult["rows"] = [];
  for (const tag of input.tags) {
    const m = match(tag.label);
    if (!m) continue;
    const pick: CohortSelector = { kind: "tag", tagId: tag.id };
    const packages = input.packages.filter((p) => tagMatchesPackage(tag, p)).length;
    rows.push({ kind: "tag", tagId: tag.id, label: tag.label, packages, matched: m.matched, pick, added: isAdded(pick) });
  }
  const local = match(LOCAL_COMPONENTS);
  if (local) {
    const pick: CohortSelector = { kind: "local" };
    const components = input.components.filter((c) => c.local).length;
    rows.push({ kind: "local", label: LOCAL_COMPONENTS, components, matched: local.matched, pick, added: isAdded(pick) });
  }
  return { rows, ...groupSeries(input) };
}

/** A repo a search lists, with the parts of its id that matched. */
export type RepoRow = { kind: "repo"; repoId: string; matched: Array<[number, number]> };

/** The repos whose ids the search matches, in the order given, every one with nothing typed; nothing grouped by package. */
export function searchRepos(repoIds: string[], query: string): GroupedResult<never, RepoRow> {
  const terms = queryTerms(query);
  const rows = repoIds.flatMap((repoId): RepoRow[] => {
    const m = terms.length === 0 ? everyOne() : matchAll(terms, repoId, null);
    return m ? [{ kind: "repo", repoId, matched: m.matched }] : [];
  });
  return { rows, groups: [], unpackaged: [], total: null };
}

/** A package, repo or chart the top bar's search lists, with the parts of its name that matched. */
export type SummaryMatch<S> = { summary: S; matched: Array<[number, number]> };

/** A package or component by name, with a component's package. */
type Named = { name: string; packageName: string | null };
export type ChartSummary = { id: string; name: string; chartType: ChartType };
/** A migration record: what it covers, what replaces that or null when it's retired, and the id of the page that charts it. */
export type RecordSummary = Named & { id: string; replacement: Named | null; trackingId: string | null };
/** What `/api/search` answers: the saved charts and migration records the person asking can see. */
export type SavedLists = { charts: ChartSummary[]; records: RecordSummary[] };
/** A record the top bar's search lists, with the parts of its replacement's name that matched too. */
export type RecordMatch = SummaryMatch<RecordSummary> & { replacementMatched: Array<[number, number]> };

/** What the top bar's search finds of each kind, best first: every match, each component row picking its summary. */
export type EverythingResult = {
  components: ComponentRow<ComponentSummary>[];
  packages: SummaryMatch<PackageSummary>[];
  repos: SummaryMatch<RepoSummary>[];
  records: RecordMatch[];
  charts: SummaryMatch<ChartSummary>[];
};

/** The summaries `match` matches, the best match first, then in `tie`'s order. */
function matching<S, M extends Match>(summaries: S[], match: (summary: S) => M | null, tie: (a: S, b: S) => number): Array<M & { summary: S }> {
  return summaries
    .flatMap((summary) => {
      const m = match(summary);
      return m ? [{ ...m, summary }] : [];
    })
    .sort((a, b) => a.tier - b.tier || tie(a.summary, b.summary));
}

/**
 * A record matches when every term matches what it covers or what replaces it: the name or its package's. One that
 * needs its replacement to match ranks after every one that doesn't.
 */
function matchRecord(terms: string[], { name, packageName, replacement }: RecordSummary) {
  const own = (term: string) => matchTerm(term, name, packageName);
  const replacing = (term: string) => {
    const m = replacement && matchTerm(term, replacement.name, replacement.packageName);
    return m && { ...m, tier: m.tier + 6 };
  };
  const m = matchEvery(terms, (term) => own(term) ?? replacing(term));
  const ranges = (matchOne: typeof own) => merge(terms.flatMap((term) => matchOne(term)?.matched ?? []));
  return m && { tier: m.tier, matched: ranges(own), replacementMatched: ranges(replacing) };
}

/**
 * The top bar's search, which lists nothing with nothing typed. Components match and rank as `groupByPackage` matches
 * and ranks them. A package matches when every word matches its name, as there, the best match first, then the most
 * used. Repos match as `searchRepos` matches them, in the order given. Records match as `matchRecord` matches them, the
 * best match first, then by name and package. Charts match by name, the best match first, then by name.
 */
export function searchEverything(input: {
  components: ComponentSummary[];
  packages: PackageSummary[];
  repos: RepoSummary[];
  records: RecordSummary[];
  charts: ChartSummary[];
  query: string;
}): EverythingResult {
  const terms = queryTerms(input.query);
  if (terms.length === 0) return { components: [], packages: [], repos: [], records: [], charts: [] };
  const candidates = input.components.map((c): Candidate<ComponentSummary> => ({
    row: {
      kind: "component", packageName: c.packageName, exportName: c.displayName, componentId: c.componentId, disambiguator: c.disambiguator,
      writtenNames: c.writtenNames, local: c.scope === "local", repoId: c.repoId ?? undefined, refusal: null, matched: [], pick: c,
    },
    occurrences: c.totalOccurrences,
    lastSeenAt: null,
  }));
  const components = rank(candidates, (row) => matchComponent(terms, row)).map((r) => r.row);
  const packages = matching(input.packages, (p) => matchPackage(terms, p.packageName),
    (a, b) => b.totalOccurrences - a.totalOccurrences || a.packageName.localeCompare(b.packageName));
  const repoById = new Map(input.repos.map((r) => [r.repoId, r]));
  const repos = searchRepos([...repoById.keys()], input.query).rows.flatMap((row) => {
    const summary = row.kind === "repo" ? repoById.get(row.repoId) : undefined;
    return summary ? [{ summary, matched: row.matched }] : [];
  });
  const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name);
  const records = matching(input.records, (r) => matchRecord(terms, r), (a, b) => byName(a, b) || (a.packageName ?? "").localeCompare(b.packageName ?? ""));
  const charts = matching(input.charts, (c) => matchAll(terms, c.name, null), byName);
  return { components, packages, repos, records, charts };
}
