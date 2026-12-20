import type { CohortSeries, GovernanceRecord, GovernanceTracking, RecordAuthors, RecordStat, StoredRegistry } from "@scoutui/web-shared";
import { resolveGovernance, successorDeprecated } from "@scoutui/web-shared/client";
import { componentHref } from "@/lib/component-href";
import { formatShortDay } from "@/lib/dashboard-format";
import { derivedChartHref } from "@/lib/derived-dashboards";
import { componentCounts } from "@/lib/identity-search";
import { hrefWithQuery } from "@/lib/query-string";
import { oldLines, packageChange, packageTrend, rowChange, type RowChange } from "@/lib/tracking-rows";

export type Successor = { packageName: string; exportName?: string | undefined };
/** A record's own part of the migration or retirement that charts it. */
export type RecordProgress = {
  entry: GovernanceTracking;
  /** The share migrated of the whole move to its replacement, or null for a retirement. */
  migrated: number | null;
  /** The change in the record's own uses left. */
  change: RowChange;
  /** The record's own uses left over time. */
  trend: CohortSeries[];
};
export type MapRow = {
  record: GovernanceRecord;
  stat: RecordStat | undefined;
  progress: RecordProgress | null;
  /** Package records only: components the package has in any scan, or null when no scan has any. */
  componentCount: number | null;
  /** The successor's own successor, when the successor is itself superseded. */
  nextHop: Successor | null;
};
export type GroupProgress = { inProgress: number; complete: number; unseen: number };
/** A repo still using a record's or package's components, and its uses left there: null in results built before they were counted per repo. */
export type RepoLeft = { repoId: string; n: number | null };
/** What's left of a record or a package, and the repos it's left in, most uses left first. */
export type Left = { kind: "no-data" } | { kind: "unseen" } | { kind: "count"; n: number; repos: RepoLeft[] };
export type PackageGroup = {
  packageName: string;
  rows: MapRow[];
  recordCount: number;
  left: Left;
  /** By repo id, the one chart every record is in, in that repo, or else its Migrations tab. */
  repoHrefs: Record<string, string>;
  /** The one package every record's replacement is in. */
  replacementPackage: string | null;
  /** Every record is retired. */
  retired: boolean;
  migrated: number | null;
  change: RowChange;
  trend: CohortSeries[];
};
export type RecordMap = { groups: PackageGroup[]; complete: PackageGroup[]; completeRecords: number };
export type LeftText = { kind: "no-data" | "unseen" | "none" | "count"; text: string };

type MapInput = {
  visible: GovernanceRecord[];
  all: GovernanceRecord[];
  stats: Record<string, RecordStat>;
  tracking: GovernanceTracking[];
  sources: { packageName: string; exportName?: string }[];
};

export function pickLabel(pick: { packageName: string; exportName?: string | undefined }): string {
  return pick.exportName ? `${pick.exportName} · ${pick.packageName}` : pick.packageName;
}

/** Client-side record filter: identity, successor, and reason are the fields a user searches by. A package's whole name in quotes finds only that package's own records. */
export function matchesRecordQuery(record: GovernanceRecord, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  if (/^".+"$/.test(q)) return record.targetPackage.toLowerCase() === q.slice(1, -1);
  const haystack = [
    pickLabel({ packageName: record.targetPackage, exportName: record.targetExport ?? undefined }),
    record.disposition.kind === "superseded" ? pickLabel(record.disposition.by) : record.disposition.reason,
  ]
    .join(" ")
    .toLowerCase();
  return haystack.includes(q);
}

export function rowName(r: GovernanceRecord): string {
  return r.targetExport ?? r.targetPackage;
}

/** The stored stats by record id, without those of records edited since the registry was stored. None without a registry. */
export function currentStats(records: GovernanceRecord[], registry: StoredRegistry | null): Record<string, RecordStat> {
  if (!registry) return {};
  const edited = new Set(records.filter((r) => new Date(r.updatedAt) > new Date(registry.snapshotAt)).map((r) => r.id));
  return Object.fromEntries(Object.entries(registry.stats).filter(([id]) => !edited.has(id)));
}

function nextHopOf(record: GovernanceRecord, stat: RecordStat | undefined, all: GovernanceRecord[]): Successor | null {
  if (record.disposition.kind !== "superseded" || !stat?.successorDeprecated) return null;
  const { packageName, exportName } = record.disposition.by;
  const next = resolveGovernance({ packageName, name: exportName ?? null }, all);
  return next.status === "superseded" ? next.by : null;
}

function progressOf(record: GovernanceRecord, entry: GovernanceTracking | undefined): RecordProgress | null {
  if (!entry) return null;
  const key = `record:${record.id}`;
  const line = entry.lines?.series.find((series) => series.cohortKey === key);
  const change = rowChange(entry);
  return {
    entry,
    migrated: entry.progress,
    change:
      line && change
        ? { delta: entry.lines?.change[entry.config.range ?? "all"]?.[key] ?? null, since: change.since, reposAdded: 0 }
        : change,
    trend: line ? [line] : oldLines(entry),
  };
}

/**
 * The share migrated of several migrations together, or null without one. A migration counts once however many of the
 * rows it covers, and a replacement component already counted in its whole package isn't counted again.
 */
function migratedOf(rows: MapRow[]): number | null {
  const migrations = [...new Set(rows.flatMap((row) => (row.progress ? [row.progress.entry] : [])))].flatMap((entry) => {
    const { disposition } = entry.record;
    if (disposition.kind !== "superseded") return [];
    return [{ by: disposition.by, left: entry.remaining, moved: entry.series.find((s) => s.role === "successor")?.points.at(-1)?.value ?? 0 }];
  });
  const whole = new Set(migrations.flatMap(({ by }) => (by.exportName === undefined ? [by.packageName] : [])));
  const moved = migrations.reduce((n, m) => n + (m.by.exportName !== undefined && whole.has(m.by.packageName) ? 0 : m.moved), 0);
  const left = migrations.reduce((n, m) => n + m.left, 0);
  return moved + left > 0 ? moved / (moved + left) : null;
}

/** The package every row's replacement is in, or null when they differ or one is retired. */
function replacementPackageOf(rows: MapRow[]): string | null {
  const packages = new Set(rows.map(({ record }) => (record.disposition.kind === "superseded" ? record.disposition.by.packageName : null)));
  const [only] = packages;
  return packages.size === 1 ? (only ?? null) : null;
}

function rowMaker(input: MapInput): (record: GovernanceRecord) => MapRow {
  const components = componentCounts(input.sources);
  const entries = new Map(input.tracking.map((entry) => [entry.id, entry]));
  return (record) => {
    const stat = input.stats[record.id];
    return {
      record,
      stat,
      progress: stat?.trackingId ? progressOf(record, entries.get(stat.trackingId)) : null,
      componentCount: record.grain === "package" ? (components.get(record.targetPackage) ?? null) : null,
      nextHop: nextHopOf(record, stat, input.all),
    };
  };
}

const mostLeftFirst = (a: RepoLeft, b: RepoLeft) => (b.n ?? -1) - (a.n ?? -1) || a.repoId.localeCompare(b.repoId);

export function leftOf(stat: RecordStat | undefined): Left {
  if (!stat) return { kind: "no-data" };
  if (stat.status === "unseen") return { kind: "unseen" };
  const repos = stat.leftIn.map((repoId) => ({ repoId, n: stat.leftByRepo?.[repoId] ?? null }));
  return { kind: "count", n: stat.left, repos: repos.sort(mostLeftFirst) };
}

function totalOf(rows: MapRow[]): Left {
  const lefts = rows.map((r) => leftOf(r.stat));
  if (lefts.some((l) => l.kind === "no-data")) return { kind: "no-data" };
  const counts = lefts.filter((l): l is Extract<Left, { kind: "count" }> => l.kind === "count");
  if (counts.length === 0) return { kind: "unseen" };
  const byRepo = new Map<string, number | null>();
  for (const { repoId, n } of counts.flatMap((l) => l.repos)) {
    const sum = byRepo.has(repoId) ? (byRepo.get(repoId) ?? null) : 0;
    byRepo.set(repoId, sum === null || n === null ? null : sum + n);
  }
  return {
    kind: "count",
    n: counts.reduce((sum, l) => sum + l.n, 0),
    repos: [...byRepo].map(([repoId, n]) => ({ repoId, n })).sort(mostLeftFirst),
  };
}

const sortValue = (left: Left) => (left.kind === "count" ? left.n : left.kind === "unseen" ? 0 : -1);

/** The id of the migration or retirement page for `record`, which leads to the chart it's in. */
const chartIdOf = (record: GovernanceRecord) => `${record.disposition.kind === "superseded" ? "migration" : "retirement"}:${record.id}`;

/**
 * Where a repo using `record` leads: its one component's page in that repo, or else the chart it's in, in that repo.
 * Null for a record no chart charts.
 */
export function recordRepoHref(record: GovernanceRecord, stat: RecordStat | undefined, repoId: string): string | null {
  if (!stat?.trackingId) return null;
  const [only] = stat.componentIds;
  if (record.grain === "component" && stat.componentIds.length === 1 && only) return componentHref(repoId, only);
  return derivedChartHref(chartIdOf(record), { kind: "repo", repoId });
}

/**
 * By repo, the chart every one of `rows` is in, in that repo, by a record that repo uses; the repo's Migrations tab
 * when they're in several.
 */
function repoHrefsOf(rows: MapRow[]): Record<string, string> {
  const charts = new Set(rows.map((r) => r.stat?.trackingId ?? null));
  const [only] = charts;
  const shared = charts.size === 1 && only !== null;
  const hrefs: Record<string, string> = {};
  for (const { record, stat } of rows) {
    for (const repoId of stat?.leftIn ?? []) {
      hrefs[repoId] ??= shared
        ? derivedChartHref(chartIdOf(record), { kind: "repo", repoId })
        : hrefWithQuery(`/repos/${encodeURIComponent(repoId)}`, [["tab", "migrations"]]);
    }
  }
  return hrefs;
}

/**
 * The records `tracking`, one repo's migrations and retirements, charts, each with its state in that repo: its uses
 * left there, by its own line in a migration of several components, and the entry that charts it there.
 */
export function repoRecordStats(
  records: GovernanceRecord[],
  tracking: GovernanceTracking[],
  repoId: string,
): { records: GovernanceRecord[]; stats: Record<string, RecordStat> } {
  const stats: Record<string, RecordStat> = {};
  for (const entry of tracking) {
    for (const id of entry.recordIds) {
      const record = records.find((r) => r.id === id);
      if (!record) continue;
      const line = entry.lines?.series.find((series) => series.cohortKey === `record:${id}`);
      const left = line ? (line.points.at(-1)?.value ?? 0) : entry.remaining;
      stats[id] = {
        status: left > 0 ? "active" : "complete",
        left,
        leftIn: left > 0 ? [repoId] : [],
        leftByRepo: left > 0 ? { [repoId]: left } : {},
        componentIds: [],
        trackingId: entry.id,
        successorDeprecated: successorDeprecated(record, records),
      };
    }
  }
  return { records: records.filter((r) => r.id in stats), stats };
}

export function groupRecords(input: MapInput): RecordMap {
  const toRow = rowMaker(input);
  const visible = new Set(input.visible.map((r) => r.id));
  const byPackage = new Map<string, MapRow[]>();
  for (const record of input.all) {
    const rows = byPackage.get(record.targetPackage) ?? [];
    rows.push(toRow(record));
    byPackage.set(record.targetPackage, rows);
  }

  const byLeft = (a: MapRow, b: MapRow) =>
    sortValue(leftOf(b.stat)) - sortValue(leftOf(a.stat)) || rowName(a.record).localeCompare(rowName(b.record));
  const groups: PackageGroup[] = [];
  const complete: PackageGroup[] = [];
  let completeRecords = 0;
  for (const [packageName, rows] of byPackage) {
    rows.sort(byLeft);
    const shown = rows.filter((r) => visible.has(r.record.id));
    if (shown.length === 0) continue;
    const left = totalOf(rows);
    const group: PackageGroup = {
      packageName,
      rows: shown,
      recordCount: rows.length,
      left,
      repoHrefs: repoHrefsOf(rows),
      replacementPackage: replacementPackageOf(rows),
      retired: rows.every((r) => r.record.disposition.kind === "retired"),
      migrated: left.kind === "no-data" ? null : migratedOf(rows),
      change: left.kind === "no-data" ? null : packageChange(rows.map((r) => r.progress?.change ?? null)),
      trend: left.kind === "no-data" ? [] : packageTrend(packageName, rows.flatMap((r) => r.progress?.trend ?? [])),
    };
    if (rows.every((r) => r.stat?.status === "complete")) {
      complete.push(group);
      completeRecords += shown.length;
    } else {
      groups.push(group);
    }
  }

  const byTotal = (a: PackageGroup, b: PackageGroup) =>
    sortValue(b.left) - sortValue(a.left) || a.packageName.localeCompare(b.packageName);
  return { groups: groups.sort(byTotal), complete: complete.sort(byTotal), completeRecords };
}

const packageQuery = (packageName: string) => `"${packageName}"`;

/** The Migrations page filtered to `packageName`'s own records. */
export function packageRecordsHref(packageName: string): string {
  return hrefWithQuery("/migrations", [["q", packageQuery(packageName)]]);
}

/** How many records `packageName` has and their uses left, such as "5 migrations, 659 uses left", as the page `packageRecordsHref` opens totals them. Null when it has none. */
export function packageRecordsLine(packageName: string, records: GovernanceRecord[], registry: StoredRegistry | null): string | null {
  const visible = records.filter((r) => matchesRecordQuery(r, packageQuery(packageName)));
  const { groups, complete } = groupRecords({ visible, all: records, stats: currentStats(records, registry), tracking: [], sources: [] });
  const [group] = [...groups, ...complete];
  if (!group) return null;
  const count = plural(group.recordCount, "migration", "migrations");
  if (group.left.kind !== "count") return count;
  return `${count}, ${group.left.n === 0 ? "none left" : `${plural(group.left.n, "use", "uses")} left`}`;
}

const plural = (n: number, one: string, many: string) => `${n.toLocaleString()} ${n === 1 ? one : many}`;

export function leftText(left: Left): LeftText {
  if (left.kind === "no-data") return { kind: "no-data", text: "No data" };
  if (left.kind === "unseen") return { kind: "unseen", text: "Not in any scan" };
  if (left.n === 0) return { kind: "none", text: "None left" };
  return { kind: "count", text: left.n.toLocaleString() };
}

/** The records in each state, one label per state that has any. */
export function progressLabels(p: GroupProgress): string[] {
  return [
    ...(p.inProgress > 0 ? [`${p.inProgress.toLocaleString()} in progress`] : []),
    ...(p.complete > 0 ? [`${p.complete.toLocaleString()} complete`] : []),
    ...(p.unseen > 0 ? [`${p.unseen.toLocaleString()} not in any scan`] : []),
  ];
}

export function countLabel(n: number): string {
  return plural(n, "component", "components");
}

export function recordCountLabel(n: number): string {
  return plural(n, "record", "records");
}

export function wholePackageLabel(componentCount: number | null): string {
  return componentCount === null ? "Whole package" : `Whole package · ${countLabel(componentCount)}`;
}

export function successorLabel(s: Successor): { name: string; packageName: string | null } {
  return s.exportName ? { name: s.exportName, packageName: s.packageName } : { name: s.packageName, packageName: null };
}

export function authorLine(record: GovernanceRecord, authors: RecordAuthors | undefined, now = new Date()): string {
  const created = formatShortDay(record.createdAt, now.getUTCFullYear());
  const added = authors?.createdBy ? `Added by ${authors.createdBy} on ${created}` : `Added ${created}`;
  if (Date.parse(record.updatedAt) <= Date.parse(record.createdAt)) return added;
  const updated = formatShortDay(record.updatedAt, now.getUTCFullYear());
  const changed = authors?.updatedBy ? `changed by ${authors.updatedBy} on ${updated}` : `changed ${updated}`;
  return `${added} · ${changed}`;
}
