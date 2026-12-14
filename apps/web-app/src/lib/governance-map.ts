import type { CohortSeries, GovernanceRecord, GovernanceTracking, RecordAuthors, RecordStat } from "@scoutui/web-shared";
import { resolveGovernance } from "@scoutui/web-shared/client";
import { formatShortDay } from "@/lib/dashboard-format";
import { componentCounts } from "@/lib/identity-search";
import { packageComponentFiltersToParams } from "@/lib/package-facets";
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
/** What's left of a record or a package. */
export type Left = { kind: "no-data" } | { kind: "unseen" } | { kind: "count"; n: number; repos: string[] };
export type PackageGroup =
  | {
      kind: "several";
      packageName: string;
      rows: MapRow[];
      recordCount: number;
      left: Left;
      href: string | null;
      /** The one package every record's replacement is in. */
      replacementPackage: string | null;
      /** Every record is retired. */
      retired: boolean;
      migrated: number | null;
      change: RowChange;
      trend: CohortSeries[];
    }
  | { kind: "one"; packageName: string; row: MapRow; left: Left };
export type RecordMap = { groups: PackageGroup[]; complete: PackageGroup[]; completeRecords: number };
export type LeftText = { kind: "no-data" | "unseen" | "none" | "count"; text: string };

type MapInput = {
  visible: GovernanceRecord[];
  all: GovernanceRecord[];
  stats: Record<string, RecordStat>;
  tracking: GovernanceTracking[];
  sources: { packageName: string; exportName?: string }[];
};

export function rowName(r: GovernanceRecord): string {
  return r.targetExport ?? r.targetPackage;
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

export function leftOf(stat: RecordStat | undefined): Left {
  if (!stat) return { kind: "no-data" };
  if (stat.status === "unseen") return { kind: "unseen" };
  return { kind: "count", n: stat.left, repos: stat.leftIn };
}

function totalOf(rows: MapRow[]): Left {
  const lefts = rows.map((r) => leftOf(r.stat));
  if (lefts.some((l) => l.kind === "no-data")) return { kind: "no-data" };
  const counts = lefts.filter((l): l is Extract<Left, { kind: "count" }> => l.kind === "count");
  if (counts.length === 0) return { kind: "unseen" };
  return {
    kind: "count",
    n: counts.reduce((sum, l) => sum + l.n, 0),
    repos: [...new Set(counts.flatMap((l) => l.repos))].sort(),
  };
}

const sortValue = (left: Left) => (left.kind === "count" ? left.n : left.kind === "unseen" ? 0 : -1);
const packagePath = (name: string) => `/packages/${encodeURIComponent(name)}`;

export function recordHref(record: GovernanceRecord, stat: RecordStat | undefined): string | null {
  const ids = stat?.componentIds ?? [];
  if (ids.length === 0) return null;
  if (record.grain === "package") return packagePath(record.targetPackage);
  if (ids.length === 1) return `/components/${encodeURIComponent(ids[0] as string)}`;
  return hrefWithQuery(
    packagePath(record.targetPackage),
    packageComponentFiltersToParams({ text: record.targetExport ?? "", deprecated: true }),
  );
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
    const [only] = rows;
    const group: PackageGroup =
      rows.length === 1 && only
        ? { kind: "one", packageName, row: only, left }
        : {
            kind: "several",
            packageName,
            rows: shown,
            recordCount: rows.length,
            left,
            href: rows.some((r) => recordHref(r.record, r.stat) !== null) ? packagePath(packageName) : null,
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

const plural = (n: number, one: string, many: string) => `${n.toLocaleString()} ${n === 1 ? one : many}`;

export function leftText(left: Left): LeftText {
  if (left.kind === "no-data") return { kind: "no-data", text: "No data" };
  if (left.kind === "unseen") return { kind: "unseen", text: "Not in any scan" };
  if (left.n === 0) return { kind: "none", text: "None left" };
  return { kind: "count", text: left.n.toLocaleString() };
}

export function progressLabel(p: GroupProgress): string {
  return [
    p.inProgress > 0 ? `${p.inProgress.toLocaleString()} in progress` : null,
    p.complete > 0 ? `${p.complete.toLocaleString()} complete` : null,
    p.unseen > 0 ? `${p.unseen.toLocaleString()} not in any scan` : null,
  ]
    .filter(Boolean)
    .join(" · ");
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
