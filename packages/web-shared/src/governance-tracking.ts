import {
  ChartRangeSchema,
  type ChartRange,
  type CohortSelector,
  type CohortSeries,
  type DashboardConfig,
  type DashboardScope,
  type GovernanceRecord,
} from "./dto.js";
import type { DigestScan } from "./digest.js";
import { changeByRange, chartStart, type ChangeByRange } from "./chart-range.js";
import { cohortKey, projectRepoCoverage, projectSeries, type RepoCoverage, type SeriesCohort } from "./cohorts.js";
import { governanceHash, governedComponentIds, type GovernanceRule } from "./governance.js";
import { newestScanFirst, scanOrderTime } from "./scan-order.js";

/**
 * Per-digest-set memo: `deriveChartResults` derives tracking from one digest array
 * several times (the estate, each repo, and again in `deriveRecordStats`). Keyed
 * on the array's identity, so it only serves a result computed from that exact
 * array, and entries are collected with it. The inner key covers everything else
 * the derivation reads.
 */
const trackingMemo = new WeakMap<object, Map<string, GovernanceTracking[]>>();

/**
 * One governance record projected into a trackable chart definition. Series are
 * display-ready (clipped by the observation-window rule and role-stamped), so
 * rows, sparklines and detail pages never re-derive windowing: a series starts
 * at the first scan where the deprecated side is observed, because earlier
 * points reflect scan coverage, not migration state. Each side counts the
 * components its rule governs in each scan (`governedComponentIds`); the
 * config's cohorts name them: the package for a package-wide side, else one
 * component cohort per component the side governs in some in-scope scan.
 * A migration's successor cohorts, series, coverage and progress cover only
 * the repos that have used the deprecated side in some scan, so a repo that
 * only uses the successor doesn't count; with no such repo, `progress` is null.
 *
 * `change` holds, at each range a chart offers, the change in `remaining` since
 * the day the chart starts at that range (`since`), measured by `changeIn` over
 * the same scans as `series`. No range has one for a chart with no points.
 *
 * `lines` is what the chart of a migration of several old components draws: each
 * old component's own count, most uses left first, then the replacement's, over
 * the same scans as `series`. Each is named by its component, with its package
 * when the old components come from different packages, else with the package
 * in `packageName`. `change` holds each
 * line's change from the day the chart starts at each range. Null for a
 * migration of one old component or package, and for a retirement.
 *
 * `fromCount` is what the chart's heading shows instead of the old components'
 * names when there are more than two: how many, and the package they share
 * (null when they come from different packages). Null for two or fewer, and
 * when a whole package is among them.
 */
export type GovernanceTracking = {
  id: string;
  kind: "migration" | "retirement";
  record: GovernanceRecord;
  recordIds: string[];
  name: string;
  from: GovernanceRule[];
  fromLabel: string;
  fromCount: { components: number; packageName: string | null } | null;
  toLabel: string | null;
  config: DashboardConfig;
  series: CohortSeries[];
  lines: { series: CohortSeries[]; change: ChangeByRange } | null;
  coverage: RepoCoverage;
  active: boolean;
  remaining: number;
  progress: number | null;
  change: Partial<Record<ChartRange, TrackingChange>>;
};

/** A change in what is left since `since`, the day a chart starts, as `changeIn` measures it. */
export type TrackingChange = Change & { since: string };

/**
 * Governance records + digests + scope → tracking entries, sorted most-remaining
 * first. A record needs no other opt-in to be tracked:
 * `superseded` → migration (count-trend pair, progress = successor ÷ pair),
 * `retired` → retirement (single count-trend, remaining + Δ, and no percent
 * without a pair). Superseded records that name the same replacement are one
 * migration of all their components, with the oldest record's id. Records that
 * govern nothing in any in-scope scan are skipped, so under a repo scope only the
 * records that apply to that repo remain.
 */
export function deriveGovernanceTracking(
  records: GovernanceRecord[],
  digests: DigestScan[],
  scope: DashboardScope,
): GovernanceTracking[] {
  return track("merged", records, digests, scope);
}

/** `deriveGovernanceTracking` with one entry per record, never merged. */
export function deriveRecordTracking(
  records: GovernanceRecord[],
  digests: DigestScan[],
  scope: DashboardScope,
): GovernanceTracking[] {
  return track("records", records, digests, scope);
}

function track(
  grouping: "merged" | "records",
  records: GovernanceRecord[],
  digests: DigestScan[],
  scope: DashboardScope,
): GovernanceTracking[] {
  const scopeKey = scope.kind === "repo" ? `repo:${scope.repoId}` : "all";
  const innerKey = `${grouping}::${scopeKey}::gov=${governanceHash(records)}`;
  let perDigests = trackingMemo.get(digests);
  const hit = perDigests?.get(innerKey);
  if (hit !== undefined) return hit;

  const groups = grouping === "merged" ? byReplacement(records) : records.map((record) => [record]);
  if (grouping === "merged" && groups.every((group) => group.length === 1)) return track("records", records, digests, scope);
  const scans = scope.kind === "repo" ? digests.filter((d) => d.meta.repo.id === scope.repoId) : digests;
  const out: GovernanceTracking[] = [];
  for (const members of groups) {
    const entry = deriveOne(members, records, scans, scope);
    if (entry) out.push(entry);
  }
  out.sort((a, b) => b.remaining - a.remaining);

  if (!perDigests) {
    perDigests = new Map();
    trackingMemo.set(digests, perDigests);
  }
  perDigests.set(innerKey, out);
  return out;
}

/** Each retired record on its own, and superseded records grouped by the replacement they name, oldest first. */
function byReplacement(records: GovernanceRecord[]): GovernanceRecord[][] {
  const groups = new Map<string, GovernanceRecord[]>();
  for (const record of records) {
    const by = record.disposition.kind === "superseded" ? record.disposition.by : null;
    const key = by ? `by:${by.packageName}\u0000${by.exportName ?? ""}` : `record:${record.id}`;
    groups.set(key, [...(groups.get(key) ?? []), record]);
  }
  return [...groups.values()].map((group) =>
    group.sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id)));
}

/** One side of a tracked entry: the rules that govern something in scope, and the components they govern in each scan, together and by rule. */
type Side<R extends GovernanceRule> = {
  rules: R[];
  label: string;
  ids: Set<string>;
  cohorts: CohortSelector[];
  occurrences: (scan: DigestScan) => number;
  parts: Array<{ rule: R; occurrences: (scan: DigestScan) => number }>;
};

function sideOf<R extends GovernanceRule>(rules: R[], records: GovernanceRecord[], scans: DigestScan[], role?: "successor"): Side<R> {
  const tagged = role ? { role } : {};
  const governing = rules.flatMap((rule) => {
    const governed = new Map(scans.map((s) => [s.meta.scanId, governedComponentIds(rule, s, records)]));
    const ids = new Set([...governed.values()].flatMap((members) => [...members]));
    return ids.size > 0 ? [{ rule, governed, ids }] : [];
  });
  const cohorts = new Map<string, CohortSelector>();
  for (const { rule, ids } of governing) {
    const selectors: CohortSelector[] = rule.grain === "package"
      ? [{ kind: "package", packageName: rule.targetPackage, ...tagged }]
      : [...ids].sort().map((componentId) => ({ kind: "component", componentId, ...tagged }));
    for (const selector of selectors) cohorts.set(cohortKey(selector), selector);
  }
  const countOf = (sets: Array<Map<string, Set<string>>>) => (scan: DigestScan) => {
    const members = sets.map((governed) => governed.get(scan.meta.scanId));
    return scan.components.reduce((n, c) => (members.some((m) => m?.has(c.id)) ? n + c.stats.occurrenceCount : n), 0);
  };
  return {
    rules: governing.map(({ rule }) => rule),
    label: labelOf(governing.map(({ rule }) => rule)),
    ids: new Set(governing.flatMap(({ ids }) => [...ids])),
    cohorts: [...cohorts.values()],
    occurrences: countOf(governing.map(({ governed }) => governed)),
    parts: governing.map(({ rule, governed }) => ({ rule, occurrences: countOf([governed]) })),
  };
}

/** "Button · @acme/ui" for one rule; "Card, CardHeader · @acme/ui" for several in one package. */
function labelOf(rules: GovernanceRule[]): string {
  const own = (rule: GovernanceRule) => (rule.targetExport === null ? rule.targetPackage : `${rule.targetExport} · ${rule.targetPackage}`);
  const [first] = rules;
  if (rules.length === 1 && first) return own(first);
  const packages = new Set(rules.map((rule) => rule.targetPackage));
  if (packages.size > 1 || !first) return rules.map(own).sort().join(", ");
  if (rules.some((rule) => rule.targetExport === null)) return first.targetPackage;
  return `${rules.map((rule) => rule.targetExport ?? "").sort().join(", ")} · ${first.targetPackage}`;
}

/** How many components the rules name, and the package they share, when there are more than two and none is a whole package. */
function countOf(rules: GovernanceRule[]): GovernanceTracking["fromCount"] {
  if (rules.length <= 2 || rules.some((rule) => rule.targetExport === null)) return null;
  const [first, ...rest] = rules;
  return { components: rules.length, packageName: first && rest.every((rule) => rule.targetPackage === first.targetPackage) ? first.targetPackage : null };
}

/** The rules as plain rules, by package and then component. */
function rulesOf(rules: GovernanceRule[]): GovernanceRule[] {
  return rules
    .map(({ grain, targetPackage, targetExport }) => ({ grain, targetPackage, targetExport }))
    .sort((a, b) => a.targetPackage.localeCompare(b.targetPackage) || (a.targetExport ?? "").localeCompare(b.targetExport ?? ""));
}

function deriveOne(
  members: GovernanceRecord[],
  records: GovernanceRecord[],
  scans: DigestScan[],
  scope: DashboardScope,
): GovernanceTracking | null {
  // The deprecated side follows each record's grain: a component-grain record
  // charts its component, not its whole package.
  const from = sideOf(members, records, scans);
  const [record] = from.rules;
  if (!record) return null;
  const fromLabel = from.label;
  const fromCount = countOf(from.rules);
  const shortFrom = fromCount ? `${fromCount.components} components` : fromLabel.split(", ").map((part) => part.split(" · ")[0]).join(", ");
  const deprecated: SeriesCohort = { key: `deprecated:${record.id}`, label: fromLabel, color: "", role: "deprecated", occurrences: from.occurrences };

  if (record.disposition.kind === "retired") {
    const config: DashboardConfig = { scope, cohorts: from.cohorts, chartType: "trend", metric: "count" };
    const { series: counts, coverage } = clipToObservation(projectSeries(scans, [deprecated], "count"), projectRepoCoverage(scans));
    const remaining = at(counts[0], 1);
    return {
      id: `retirement:${record.id}`,
      kind: "retirement",
      record,
      recordIds: from.rules.map((r) => r.id),
      name: `Retirement: ${shortFrom}`,
      from: rulesOf(from.rules),
      fromLabel,
      fromCount,
      toLabel: null,
      config,
      series: counts,
      lines: null,
      coverage,
      active: remaining > 0,
      remaining,
      progress: null,
      change: changeSinceStart(counts, scans, from.occurrences),
    };
  }

  // Both sides count only in the repos that have used the deprecated side in some scan.
  const used = reposWithUses(scans, from.occurrences);
  const counting = scans.filter((s) => used.has(s.meta.repo.id));
  // Successor side: the component or package `by` names, matched like the deprecated side; 0 uses until a counting scan holds it.
  const by = record.disposition.by;
  const successorRule: GovernanceRule = by.exportName === undefined
    ? { grain: "package", targetPackage: by.packageName, targetExport: null }
    : { grain: "component", targetPackage: by.packageName, targetExport: by.exportName };
  const to = sideOf([successorRule], records, counting, "successor");
  const toLabel = labelOf([successorRule]);
  const successor: SeriesCohort = { key: `successor:${record.id}`, label: toLabel, color: "", role: "successor", occurrences: to.occurrences };

  // A migration charts two counts over time, like a retirement; its share is a
  // snapshot carried by the row readout.
  const config: DashboardConfig = { scope, cohorts: [...from.cohorts, ...to.cohorts], chartType: "trend", metric: "count" };
  const shared = new Set(from.rules.map((rule) => rule.targetPackage)).size === 1;
  const parts: SeriesCohort[] = from.parts.length > 1
    ? from.parts.map(({ rule, occurrences }) => ({
      key: `record:${rule.id}`,
      label: shared ? (rule.targetExport ?? rule.targetPackage) : labelOf([rule]),
      color: "",
      role: "deprecated",
      ...(shared ? { packageName: rule.targetPackage } : {}),
      occurrences,
    }))
    : [];
  // Counts are both the display series and the maths (progress = successor ÷ pair).
  const { series: projected, coverage } = clipToObservation(projectSeries(counting, [deprecated, successor, ...parts], "count"), projectRepoCoverage(counting));
  const counts = projected.slice(0, 2);
  const [dep, succ] = counts;
  const lineSeries = [...projected.slice(2).sort((a, b) => at(b, 1) - at(a, 1) || a.label.localeCompare(b.label)), ...counts.slice(1)];
  const lines = parts.length === 0 ? null : {
    series: lineSeries,
    change: changeByRange(lineSeries, (start) => Object.fromEntries([...parts, successor].map((c) => [c.key, changeIn(counting, c.occurrences, start).delta]))),
  };
  const remaining = at(dep, 1);
  const progress = pairShare(at(dep, 1), at(succ, 1));
  return {
    id: `migration:${record.id}`,
    kind: "migration",
    record,
    recordIds: from.rules.map((r) => r.id),
    name: `Migration: ${shortFrom} → ${toLabel.split(" · ")[0] ?? toLabel}`,
    from: rulesOf(from.rules),
    fromLabel,
    fromCount,
    toLabel,
    config,
    series: counts,
    lines,
    coverage,
    active: remaining > 0,
    remaining,
    progress,
    change: changeSinceStart(counts, counting, from.occurrences),
  };
}

type Change = { delta: number | null; reposAdded: number };

function scansByRepo(scans: DigestScan[]): DigestScan[][] {
  const byRepo = new Map<string, DigestScan[]>();
  for (const scan of scans) {
    const repoScans = byRepo.get(scan.meta.repo.id) ?? [];
    repoScans.push(scan);
    byRepo.set(scan.meta.repo.id, repoScans);
  }
  return [...byRepo.values()].map((repoScans) => repoScans.sort((a, b) => newestScanFirst(a.meta, b.meta)));
}

/** The repos with at least one scan where the count is above 0. */
function reposWithUses(scans: DigestScan[], countOf: (scan: DigestScan) => number): Set<string> {
  const used = new Set<string>();
  for (const scan of scans) {
    if (!used.has(scan.meta.repo.id) && countOf(scan) > 0) used.add(scan.meta.repo.id);
  }
  return used;
}

/** The change in a count per scan since the day the chart of `series` starts at each range (`chartStart`), measured by `changeIn`. */
function changeSinceStart(series: CohortSeries[], scans: DigestScan[], countOf: (scan: DigestScan) => number): GovernanceTracking["change"] {
  return Object.fromEntries(
    ChartRangeSchema.options.flatMap((range) => {
      const start = chartStart(series, range);
      return start === null ? [] : [[range, { ...changeIn(scans, countOf, start), since: new Date(start).toISOString() }]];
    }),
  );
}

/**
 * The change in a count per scan since `start`, in epoch ms: each repo's latest scan compared with its latest scan on
 * or before `start` (its first scan when it joined after it), added up across repos. `reposAdded` counts the repos
 * that joined after `start` and still have the count, when some repo was scanned before it. Null until some repo with
 * the count has two scans.
 */
export function changeIn(scans: DigestScan[], countOf: (scan: DigestScan) => number, start: number): Change {
  const counts = new Map(scans.map((scan) => [scan.meta.scanId, countOf(scan)]));
  const occurrences = (scan: DigestScan) => counts.get(scan.meta.scanId) ?? 0;
  const used = reposWithUses(scans, occurrences);
  const before = (scan: DigestScan) => Date.parse(scanOrderTime(scan.meta)) <= start;
  const noneBefore = !scans.some(before);
  let delta = 0;
  let reposAdded = 0;
  let reading = false;
  for (const repoScans of scansByRepo(scans)) {
    const latest = repoScans[0] as DigestScan;
    if (!used.has(latest.meta.repo.id)) continue;
    const first = repoScans[repoScans.length - 1] as DigestScan;
    const baseline = repoScans.find(before) ?? first;
    reading ||= repoScans.length >= 2;
    delta += occurrences(latest) - occurrences(baseline);
    if (!noneBefore && !before(first) && occurrences(latest) > 0) reposAdded++;
  }
  return { delta: reading ? delta : null, reposAdded };
}

/** Observation-window rule: drop leading timestamps where the deprecated series is 0, from the series and their coverage. */
function clipToObservation(series: CohortSeries[], coverage: RepoCoverage): { series: CohortSeries[]; coverage: RepoCoverage } {
  const deprecated = series.find((s) => s.role === "deprecated") ?? series[0];
  const firstObserved = deprecated?.points.findIndex((p) => p.value > 0) ?? 0;
  if (firstObserved <= 0) return { series, coverage };
  return {
    series: series.map((s) => ({ ...s, points: s.points.slice(firstObserved) })),
    coverage: { ...coverage, points: coverage.points.slice(firstObserved) },
  };
}

function at(series: CohortSeries | undefined, back: number): number {
  const points = series?.points ?? [];
  return points[points.length - back]?.value ?? 0;
}

function pairShare(dep: number, succ: number): number | null {
  return dep + succ > 0 ? succ / (dep + succ) : null;
}
