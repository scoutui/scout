// Client-side faceted filtering for the repo-detail components table. The repo
// page sends every row to the browser on first load, so filtering runs locally.
//
// `FacetState` is kept in the page URL, one param per value (`FACET_PARAMS`).
// Facets combine with AND, and the values within a facet with OR.

import type { ComponentRow } from "@scoutui/web-shared";
import { friendlyKind, type QueryView } from "@scoutui/web-shared/client";
import { hrefWithQuery, type QueryParams } from "@/lib/query-string";

export type OriginValue = "external" | "local";
export type KindValue = QueryView["kind"];
export type OccurrenceOp = ">" | ">=" | "<" | "<=" | "=";

export type FacetState = {
  text: string; // free-text name search (case-insensitive substring on displayName)
  origin: OriginValue | null; // a component is either external or local, so single-select
  kinds: KindValue[]; // OR within
  packages: string[]; // OR within
  tags: string[]; // OR within (a row matches if it carries any selected tag)
  deprecated: boolean | null; // true = only deprecated with uses, false = only not-deprecated, null = any
  changed: boolean; // true = only rows that moved since the last scan (needs the diff's marks; applied by the explorer)
  occurrences: { op: OccurrenceOp; value: number } | null;
  usedIn: string | null; // one package; every count becomes that package's
  hasUnusedProps: boolean | null; // true = only local components with a declared prop never passed, null = any (there is no "only without" control; see deprecated)
};

export function emptyFacets(): FacetState {
  return { text: "", origin: null, kinds: [], packages: [], tags: [], deprecated: null, changed: false, occurrences: null, usedIn: null, hasUnusedProps: null };
}

/** Labels for the kinds this dashboard knows by name. A kind it doesn't know — an unknown
 *  framework's own name, e.g. "svelte" — has no entry here; `kindLabel` capitalises it instead. */
export const KIND_LABEL: Partial<Record<KindValue, string>> = {
  react: "React",
  vue: "Vue",
  wc: "Web component",
  // AEM components are written in HTL, the framework the scan records.
  htl: "AEM",
  "undefined-element": "Undefined element",
};

/** `KIND_LABEL`'s entry for a known kind; an unknown kind (a framework's own name) capitalised. */
export function kindLabel(kind: KindValue): string {
  return KIND_LABEL[kind] ?? (kind.charAt(0).toUpperCase() + kind.slice(1));
}

export const ORIGIN_LABEL: Record<OriginValue, string> = {
  external: "External",
  local: "Local",
};

export const NO_PACKAGE_TITLE = "no import links this component to a package";

export const ORIGIN_DESCRIPTION: Record<OriginValue, string> = {
  external: "From outside this repo",
  local: "Defined in this repo",
};

/** True when any facet is active (i.e. the row set is being narrowed). */
export function isFiltering(f: FacetState): boolean {
  return (
    f.text.trim() !== "" ||
    f.origin !== null ||
    f.kinds.length > 0 ||
    f.packages.length > 0 ||
    f.tags.length > 0 ||
    f.deprecated !== null ||
    f.occurrences !== null ||
    f.usedIn !== null ||
    f.hasUnusedProps !== null ||
    f.changed
  );
}

function occurrenceMatches(n: number, op: OccurrenceOp, v: number): boolean {
  switch (op) {
    case ">": return n > v;
    case ">=": return n >= v;
    case "<": return n < v;
    case "<=": return n <= v;
    case "=": return n === v;
  }
}

/** The written name the search text finds a row by, when its display name doesn't contain the text. */
export function writtenNameMatch(r: Pick<ComponentRow, "displayName" | "writtenNames">, text: string): string | undefined {
  const needle = text.trim().toLowerCase();
  if (!needle || r.displayName.toLowerCase().includes(needle)) return undefined;
  return r.writtenNames?.find((name) => name.toLowerCase().includes(needle));
}

/** A deprecated row with at least one use: what the deprecated chip counts and keeps. */
export function deprecatedInUse(r: ComponentRow): boolean {
  return r.deprecated && r.occurrenceCount > 0;
}

/**
 * A used local row with a declared prop whose verdict is unused: what the "has unused props" chip counts and keeps. A
 * row projected before verdicts existed counts its never-passed props instead. An external component never counts:
 * the repo can't drop a prop from a component it doesn't own, so its unused props stay on its own page.
 */
export function hasUnusedProps(r: ComponentRow): boolean {
  return r.scope === "local" && r.occurrenceCount > 0 && unusedCountOf(r.apiUsage) > 0;
}

const unusedCountOf = (apiUsage: ComponentRow["apiUsage"]) => apiUsage?.unusedCount ?? apiUsage?.neverUsedCount ?? 0;

/** A row's unused props as its badge reads: `2 unused props`, or `2 unused · 3 possibly unused`. */
export function unusedPropsText(apiUsage: NonNullable<ComponentRow["apiUsage"]>): string {
  const unused = unusedCountOf(apiUsage);
  const possibly = apiUsage.possiblyUnusedCount ?? 0;
  return possibly > 0 ? `${unused.toLocaleString()} unused · ${possibly.toLocaleString()} possibly unused` : `${unused.toLocaleString()} unused ${unused === 1 ? "prop" : "props"}`;
}

/** Does a row match the facets? `changed` is the explorer's to apply; this never reads it. */
function matchesRow(r: ComponentRow, f: FacetState): boolean {
  const text = f.text.trim().toLowerCase();
  if (text && !r.displayName.toLowerCase().includes(text) && writtenNameMatch(r, text) === undefined) return false;
  if (f.origin && r.scope !== f.origin) return false;
  if (f.kinds.length && !f.kinds.includes(friendlyKind(r.kind))) return false;
  if (f.packages.length && !(r.packageName !== null && f.packages.includes(r.packageName))) return false;
  if (f.tags.length) {
    const rowTags = r.tags ?? [];
    if (!rowTags.some((t) => f.tags.includes(t.value))) return false;
  }
  if (f.deprecated === true && !deprecatedInUse(r)) return false;
  if (f.deprecated === false && r.deprecated) return false;
  if (f.occurrences && !occurrenceMatches(r.occurrenceCount, f.occurrences.op, f.occurrences.value)) return false;
  if (f.hasUnusedProps === true && !hasUnusedProps(r)) return false;
  if (f.hasUnusedProps === false && hasUnusedProps(r)) return false;
  return true;
}

/** Apply the facet state to the full row set. Pure; memoise at the call site.
 *  `usedIn` is the explorer's to apply first, through `rowsUsedIn`; this never reads it. */
export function filterRows(rows: ComponentRow[], f: FacetState): ComponentRow[] {
  return rows.filter((r) => matchesRow(r, f));
}

/** The rows used in `pkg`, each with that package's uses and files. */
export function rowsUsedIn(rows: readonly ComponentRow[], pkg: string): ComponentRow[] {
  return rows.flatMap((r) => {
    const counts = r.usedIn?.[pkg];
    return counts ? [{ ...r, ...counts }] : [];
  });
}

/** Each package the rows are used in, with how many rows the other filters keep there; a selected package stays listed. */
export function usedInOptions(rows: readonly ComponentRow[], f: FacetState): { value: string; count: number }[] {
  const names = new Set(rows.flatMap((r) => Object.keys(r.usedIn ?? {})));
  if (f.usedIn) names.add(f.usedIn);
  return [...names]
    .map((value) => ({ value, count: filterRows(rowsUsedIn(rows, value), { ...f, usedIn: null }).length }))
    .sort((a, b) => b.count - a.count || a.value.localeCompare(b.value));
}

/** What the Filter menu and the status chips offer, each value with its count. */
export type FacetOptions = {
  origin: { external: number; local: number };
  kinds: { value: KindValue; count: number }[];
  packages: { value: string; count: number }[];
  tags: { value: string; color: string; count: number }[];
  deprecatedCount: number;
  /** Rows the changed view shows under the other filters; null when there is no
   *  changed view to offer (a first scan, or no row moved). */
  changedCount: number | null;
  /** The most each chip's count can read under any filters (every deprecated
   *  row with uses, ghosts included; every changed-view row), so a chip can reserve that
   *  width and a count narrowing from 14 to 7 never slides the controls after it. */
  deprecatedMax: number;
  changedMax: number;
  /** Local rows with a declared prop never passed, under the other filters. */
  hasUnusedPropsCount: number;
  /** The most the chip above can read under any filters, ghosts included. */
  hasUnusedPropsMax: number;
};

/**
 * Faceted counts: each count is the rows matching all the other active filters
 * (search text, occurrences and the statuses included). A facet ignores its own
 * selections, so a second package stays offered at its real count while every
 * other filter narrows the list. Counts are rows, through `matchesRow`.
 *
 * Every value the page knows (live rows and removed ghosts) is listed, zero
 * counts included, and so is any selected value it doesn't know: the menu can
 * tell "this repo has no tags" from "no tag matches the other filters", and a
 * selection stays visible at 0 so it can be unticked, even one missing from the
 * changed view's smaller set. Hiding zeros is the menu's job.
 *
 * `all` is every live row. `changed` is the changed view's candidates (marked
 * rows plus the removed ghosts), null when there is no changed view. Counts run
 * over `changed` when the changed view is on, otherwise over `all`. The chip counts
 * `changed` under every other filter, since the explorer applies `changed`
 * itself.
 */
export function facetOptions(
  all: readonly ComponentRow[],
  changed: readonly ComponentRow[] | null,
  f: FacetState,
): FacetOptions {
  const base = f.changed && changed !== null ? changed : all;
  const inBase = new Set(base.map((r) => r.componentId));
  const liveIds = new Set(all.map((r) => r.componentId));
  const known = changed === null ? all : [...all, ...changed.filter((r) => !liveIds.has(r.componentId))];
  const withoutOrigin: FacetState = { ...f, origin: null };
  const withoutKinds: FacetState = { ...f, kinds: [] };
  const withoutPackages: FacetState = { ...f, packages: [] };
  const withoutTags: FacetState = { ...f, tags: [] };
  const withoutDeprecated: FacetState = { ...f, deprecated: null };
  const withoutUnusedProps: FacetState = { ...f, hasUnusedProps: null };

  const origin = { external: 0, local: 0 };
  const kindCounts = new Map<KindValue, number>(f.kinds.map((k) => [k, 0]));
  const pkgCounts = new Map<string, number>(f.packages.map((p) => [p, 0]));
  const tagCounts = new Map<string, { color: string; count: number }>(f.tags.map((t) => [t, { color: "", count: 0 }]));
  let deprecatedCount = 0;
  let hasUnusedPropsCount = 0;

  for (const r of known) {
    const counted = inBase.has(r.componentId);
    origin[r.scope] += counted && matchesRow(r, withoutOrigin) ? 1 : 0;
    const kind = friendlyKind(r.kind);
    kindCounts.set(kind, (kindCounts.get(kind) ?? 0) + (counted && matchesRow(r, withoutKinds) ? 1 : 0));
    if (r.packageName) {
      pkgCounts.set(r.packageName, (pkgCounts.get(r.packageName) ?? 0) + (counted && matchesRow(r, withoutPackages) ? 1 : 0));
    }
    const inTags = counted && matchesRow(r, withoutTags) ? 1 : 0;
    for (const [value, color] of new Map((r.tags ?? []).map((t) => [t.value, t.color]))) {
      tagCounts.set(value, { color, count: (tagCounts.get(value)?.count ?? 0) + inTags });
    }
    if (counted && deprecatedInUse(r) && matchesRow(r, withoutDeprecated)) deprecatedCount++;
    if (counted && hasUnusedProps(r) && matchesRow(r, withoutUnusedProps)) hasUnusedPropsCount++;
  }

  const kinds = [...kindCounts.entries()]
    .map(([value, count]) => ({ value, count }))
    .sort((a, b) => b.count - a.count || a.value.localeCompare(b.value));
  const packages = [...pkgCounts.entries()]
    .map(([value, count]) => ({ value, count }))
    .sort((a, b) => b.count - a.count || a.value.localeCompare(b.value));
  const tags = [...tagCounts.entries()]
    .map(([value, { color, count }]) => ({ value, color, count }))
    .sort((a, b) => b.count - a.count || a.value.localeCompare(b.value));
  const changedCount = changed === null ? null : changed.filter((r) => matchesRow(r, f)).length;

  return {
    origin,
    kinds,
    packages,
    tags,
    deprecatedCount,
    changedCount,
    deprecatedMax: known.filter(deprecatedInUse).length,
    changedMax: changed?.length ?? 0,
    hasUnusedPropsCount,
    hasUnusedPropsMax: known.filter(hasUnusedProps).length,
  };
}

// --- URL params ---------------------------------------------------------------

/** The params the components table keeps its facets in. */
export const FACET_PARAMS = ["q", "origin", "kind", "package", "tag", "deprecated", "uses", "used-in", "changed", "unused-props"];

const OCCURRENCE_WORDS: Record<OccurrenceOp, string> = { ">=": "gte:", ">": "gt:", "<=": "lte:", "<": "lt:", "=": "" };
const OCCURRENCE_RE = /^(gte:|gt:|lte:|lt:)?(\d+)$/;

/**
 * The param the components table keeps its selected row in, apart from the facets: a component id, written with
 * history.replaceState like them, so selecting rows adds no history entries.
 */
export const SELECTED_PARAM = "selected";

/** A link to a repo's components table with one component's row selected, under no filters. */
export function selectedRowHref(repoId: string, componentId: string): string {
  return hrefWithQuery(`/repos/${encodeURIComponent(repoId)}`, [[SELECTED_PARAM, componentId]]);
}

/** A link to a repo's components table filtered to one package. */
export function packageFilterHref(repoId: string, packageName: string): string {
  return hrefWithQuery(`/repos/${encodeURIComponent(repoId)}`, facetsToParams({ ...emptyFacets(), packages: [packageName] }));
}

export function facetsToParams(f: FacetState): QueryParams {
  const params: [string, string][] = [];
  // Untrimmed, so a trailing space survives while the user is still typing; matching trims.
  if (f.text.trim() !== "") params.push(["q", f.text]);
  if (f.origin) params.push(["origin", f.origin]);
  for (const kind of f.kinds) params.push(["kind", kind]);
  for (const pkg of f.packages) params.push(["package", pkg]);
  for (const tag of f.tags) params.push(["tag", tag]);
  if (f.deprecated !== null) params.push(["deprecated", String(f.deprecated)]);
  if (f.occurrences) params.push(["uses", `${OCCURRENCE_WORDS[f.occurrences.op]}${f.occurrences.value}`]);
  if (f.usedIn) params.push(["used-in", f.usedIn]);
  if (f.changed) params.push(["changed", "true"]);
  if (f.hasUnusedProps !== null) params.push(["unused-props", String(f.hasUnusedProps)]);
  return params;
}

/** Facet state from the URL. Values it doesn't know are skipped, so a hand-edited link reads as far as it can.
 *  `kind` is open: any non-empty value is kept, including a framework this dashboard doesn't recognise by
 *  name (its filter still works through `friendlyKind`, which names an unknown kind the same way). */
export function paramsToFacets(params: URLSearchParams): FacetState {
  const f = emptyFacets();
  f.text = params.get("q") ?? "";
  const origin = params.get("origin");
  if (origin === "external" || origin === "local") f.origin = origin;
  f.kinds = [...new Set(params.getAll("kind"))].filter(Boolean);
  f.packages = [...new Set(params.getAll("package"))].filter(Boolean);
  f.tags = [...new Set(params.getAll("tag"))].filter(Boolean);
  const deprecated = params.get("deprecated");
  if (deprecated === "true" || deprecated === "false") f.deprecated = deprecated === "true";
  f.usedIn = params.get("used-in") || null;
  f.changed = params.get("changed") === "true";
  const unusedProps = params.get("unused-props");
  if (unusedProps === "true" || unusedProps === "false") f.hasUnusedProps = unusedProps === "true";
  const om = OCCURRENCE_RE.exec(params.get("uses") ?? "");
  if (om) {
    const op = (Object.keys(OCCURRENCE_WORDS) as OccurrenceOp[]).find((k) => OCCURRENCE_WORDS[k] === (om[1] ?? ""));
    if (op) f.occurrences = { op, value: Number(om[2]) };
  }
  return f;
}
