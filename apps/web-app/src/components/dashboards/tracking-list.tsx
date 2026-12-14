"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import type { CohortSeries, DashboardScope, GovernanceTracking, TrackingChange } from "@scoutui/web-shared";
import { SearchInput } from "@/components/ui/search-input";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { DashboardSparkline } from "@/components/dashboards/dashboard-sparkline";
import { deltaDirection, formatChange, formatPct, formatReposAdded, formatShortDay } from "@/lib/dashboard-format";
import { derivedChartHref } from "@/lib/derived-dashboards";
import { cn } from "@/lib/utils";

const SEARCH_PAST = 10;
const GRID =
  "sm:grid sm:grid-cols-[minmax(0,1fr)_5rem_5rem_7.5rem] sm:items-center sm:gap-x-4 xl:grid-cols-[minmax(0,1fr)_5rem_5rem_7.5rem_112px]";
const ROW = "focus-panel-row block px-4 py-2.5 transition-colors hover:bg-secondary dark:hover:bg-accent";

type Side = "progress" | "complete";
type Group = {
  packageName: string;
  entries: GovernanceTracking[];
  whole: GovernanceTracking | null;
  left: number;
  change: RowChange;
  trend: CohortSeries[];
};
/** A row's change in uses left since `since`, or null when it has no single day to count from. */
type RowChange = { delta: number | null; since: string; reposAdded: number } | null;

/**
 * Every migration and retirement in `scope`, grouped by the package it moves away from, each row opening its chart
 * in that scope. A package with several entries starts folded, and opening it lists every one. In progress and Complete switch between unfinished and finished entries, past 10
 * entries a search finds a component or package on the side showing, and while the page scrolls the column headings
 * and an open package's row stay under the top bar. Each row's change counts from the first day on its sparkline: the
 * heading names that day when every row shown with a change shares it, and otherwise each row names its own. In one
 * repo the list has no heading: the tab it's on names it.
 */
export function TrackingList({ entries, scope }: { entries: GovernanceTracking[]; scope: DashboardScope }) {
  const inProgress = entries.filter((entry) => entry.active);
  const complete = entries.filter((entry) => !entry.active);
  const [side, setSide] = useState<Side>(inProgress.length > 0 ? "progress" : "complete");
  const [query, setQuery] = useState("");
  const [opened, setOpened] = useState<ReadonlySet<string>>(new Set());
  const scrollTo = useRef<HTMLElement | null>(null);
  useEffect(() => {
    scrollTo.current?.scrollIntoView({ block: "start" });
    scrollTo.current = null;
  });
  if (entries.length === 0) return null;

  const q = query.trim().toLowerCase();
  const matching = (list: GovernanceTracking[]) => (q ? list.filter((entry) => matches(entry, q)) : list);
  const progressMatches = matching(inProgress);
  const completeMatches = matching(complete);
  const groups = groupByPackage(entries, side === "progress" ? progressMatches : completeMatches, side);
  const shown = side === "progress" ? progressMatches.length : completeMatches.length;
  const fold = (packageName: string, row: HTMLElement | null, group: HTMLElement | null) => {
    const key = `${side}:${packageName}`;
    if (opened.has(key) && row && group && group.getBoundingClientRect().top < row.getBoundingClientRect().top) scrollTo.current = row;
    setOpened((previous) => {
      const next = new Set(previous);
      if (!next.delete(key)) next.add(key);
      return next;
    });
  };
  const count = (n: number) => <span className="tabular-nums text-muted-foreground">{n.toLocaleString()}</span>;
  const isOpen = (group: Group) => q !== "" || opened.has(`${side}:${group.packageName}`);
  const shownChanges = groups.flatMap((group) =>
    group.whole ? [rowChange(group.whole)] : [group.change, ...(isOpen(group) ? group.entries.map(rowChange) : [])],
  );
  const days = new Set(shownChanges.flatMap((change) => (change && change.delta !== null ? [change.since.slice(0, 10)] : [])));
  const [sharedDay] = days;
  const since = days.size === 1 && sharedDay !== undefined ? sharedDay : null;

  return (
    <section className="mb-6">
      {scope.kind === "all" ? <h2 className="mb-2 text-sm text-muted-foreground">Migrations and retirements</h2> : null}
      <div className="panel overflow-clip">
        {complete.length > 0 || entries.length > SEARCH_PAST ? (
          <div className="flex flex-wrap items-center gap-2 border-b px-3 py-2.5">
            {complete.length > 0 ? (
              <ToggleGroup
                value={[side]}
                onValueChange={(value) => {
                  if (value[0] === "progress" || value[0] === "complete") setSide(value[0]);
                }}
                variant="outline"
                multiple={false}
                aria-label="Status"
              >
                <ToggleGroupItem value="progress">In progress {count(progressMatches.length)}</ToggleGroupItem>
                <ToggleGroupItem value="complete">Complete {count(completeMatches.length)}</ToggleGroupItem>
              </ToggleGroup>
            ) : null}
            {entries.length > SEARCH_PAST ? (
              <SearchInput
                type="search"
                aria-label="Search components and packages"
                value={query}
                onValueChange={setQuery}
                placeholder="Search components and packages…"
                className="max-w-md flex-1 basis-56"
              />
            ) : null}
          </div>
        ) : null}
        {side === "progress" && groups.length > 0 ? (
          <div className={cn(GRID, "pin-under-top-bar z-20 hidden h-9 border-b bg-muted px-4 text-label text-muted-foreground sm:grid")}>
            <span className="ps-6">Name</span>
            <span className="text-end">Migrated</span>
            <span className="text-end">Uses left</span>
            <span className="text-end">{since === null ? "Change" : `Since ${formatShortDay(since)}`}</span>
            <span className="hidden xl:block" />
          </div>
        ) : null}
        <div className="divide-y">
          {groups.map((group) =>
            group.whole ? (
              <EntryRow key={group.packageName} entry={group.whole} scope={scope} side={side} sinceInHeading={since !== null} whole />
            ) : (
              <PackageGroup
                key={group.packageName}
                group={group}
                scope={scope}
                side={side}
                sinceInHeading={since !== null}
                open={isOpen(group)}
                onFold={q === "" ? fold : null}
              />
            ),
          )}
        </div>
        {q && shown === 0 ? (
          <p className="px-3 py-8 text-center text-sm text-muted-foreground">
            Nothing matches <span className="font-mono">{query.trim()}</span>.
          </p>
        ) : null}
      </div>
    </section>
  );
}

function PackageGroup({
  group,
  scope,
  side,
  sinceInHeading,
  open,
  onFold,
}: {
  group: Group;
  scope: DashboardScope;
  side: Side;
  sinceInHeading: boolean;
  open: boolean;
  onFold: ((packageName: string, row: HTMLElement | null, group: HTMLElement | null) => void) | null;
}) {
  const groupRef = useRef<HTMLDivElement>(null);
  const rowRef = useRef<HTMLDivElement>(null);
  const name = (
    <>
      <ChevronRight
        aria-hidden
        className={cn("mt-0.5 size-3.5 shrink-0 text-muted-foreground transition-transform motion-reduce:transition-none", open && "rotate-90")}
      />
      <span className="font-mono text-sm font-medium wrap-anywhere">{group.packageName}</span>
    </>
  );
  return (
    <div ref={groupRef} data-slot="package">
      <div
        ref={rowRef}
        data-slot="package-row"
        className={cn(
          "pin-under-top-bar z-10 px-4 py-2.5",
          side === "progress" && cn(GRID, "sm:[--pin-below:2.25rem]"),
          open && "border-b bg-[color-mix(in_oklch,var(--muted)_40%,var(--card))]",
        )}
      >
        <div className="min-w-0">
          {onFold ? (
            <button
              type="button"
              aria-expanded={open}
              onClick={() => onFold(group.packageName, rowRef.current, groupRef.current)}
              className="focus-inset -m-1 flex min-w-0 cursor-pointer items-start gap-1.5 rounded-sm p-1 text-start"
            >
              {name}
            </button>
          ) : (
            <div className="flex min-w-0 items-start gap-1.5">{name}</div>
          )}
          {side === "progress" ? (
            <div className="mt-1 flex flex-wrap gap-x-3 ps-5 text-xs tabular-nums text-muted-foreground sm:sr-only">
              <span>
                <span className="font-medium text-foreground">{group.left.toLocaleString()}</span> left
              </span>
              {group.change ? <Change change={group.change} inline /> : null}
            </div>
          ) : null}
        </div>
        {side === "progress" ? (
          <>
            <span className="hidden sm:block" />
            <span aria-hidden className="hidden text-end text-sm font-medium tabular-nums sm:block">{group.left.toLocaleString()}</span>
            <span aria-hidden data-slot="change" className="hidden text-end text-xs sm:block">
              {group.change ? <Change change={group.change} since={!sinceInHeading} /> : null}
            </span>
            <span className="hidden xl:block">
              <DashboardSparkline
                uid={`package-${group.packageName}`}
                config={{ scope, cohorts: [], chartType: "trend", metric: "count" }}
                view={{ kind: "series", series: group.trend, coverage: { total: 0, repoIds: [], points: [] } }}
              />
            </span>
          </>
        ) : null}
      </div>
      {open ? (
        <div className="divide-y">
          {group.entries.map((entry) => (
            <EntryRow key={entry.id} entry={entry} scope={scope} side={side} sinceInHeading={sinceInHeading} />
          ))}
        </div>
      ) : null}
    </div>
  );
}

function EntryRow({
  entry,
  scope,
  side,
  sinceInHeading,
  whole = false,
}: {
  entry: GovernanceTracking;
  scope: DashboardScope;
  side: Side;
  sinceInHeading: boolean;
  whole?: boolean;
}) {
  const href = derivedChartHref(entry.id, scope);
  const names = (
    <div className={cn("min-w-0", whole ? "ps-5" : "ps-6")}>
      <div className={cn("font-mono text-sm wrap-anywhere", whole && "font-medium")}>{whole ? entry.fromLabel : rowName(entry)}</div>
      <div className="mt-0.5 text-xs text-muted-foreground wrap-anywhere">
        {entry.toLabel ? (
          <>
            to <span className="font-mono text-sm">{entry.toLabel}</span>
          </>
        ) : (
          "Retired"
        )}
      </div>
    </div>
  );
  const sparkline = <DashboardSparkline uid={entry.id} config={entry.config} view={{ kind: "series", series: entry.series, coverage: entry.coverage }} />;
  if (side === "complete") {
    return (
      <Link href={href} className={cn(ROW, "flex items-center gap-4")}>
        <div className="min-w-0 flex-1">{names}</div>
        <span className="hidden sm:block">{sparkline}</span>
      </Link>
    );
  }
  const migrated = entry.kind === "migration" ? (entry.progress === null ? "—" : formatPct(entry.progress)) : null;
  const tone = entry.progress === null ? "text-muted-foreground" : entry.progress > 0 ? "text-status-ok" : undefined;
  const change = rowChange(entry);
  return (
    <Link href={href} className={cn(ROW, GRID)}>
      <div className="min-w-0">
        {names}
        <div className={cn("mt-1 flex flex-wrap gap-x-3 text-xs tabular-nums text-muted-foreground sm:sr-only", whole ? "ps-5" : "ps-6")}>
          {migrated ? (
            <span>
              <span className={cn("font-medium text-foreground", tone)}>{migrated}</span> migrated
            </span>
          ) : null}
          <span>
            <span className="font-medium text-foreground">{entry.remaining.toLocaleString()}</span> left
          </span>
          {change ? <Change change={change} inline /> : null}
        </div>
      </div>
      <span aria-hidden className={cn("hidden text-end text-sm tabular-nums sm:block", tone)}>{migrated}</span>
      <span aria-hidden className="hidden text-end text-sm tabular-nums sm:block">{entry.remaining.toLocaleString()}</span>
      <span aria-hidden data-slot="change" className="hidden text-end text-xs sm:block">{change ? <Change change={change} since={!sinceInHeading} /> : null}</span>
      <span className="hidden xl:block">{sparkline}</span>
    </Link>
  );
}

/**
 * A row's change in uses left, in colour, then the day it counts from, when `since` or `inline`, and the repos added.
 * In a cell each follows on its own line; `inline` runs them into the line under a row's name: "10 fewer since 31 Jul".
 */
function Change({ change, since = false, inline = false }: { change: NonNullable<RowChange>; since?: boolean; inline?: boolean }) {
  const direction = deltaDirection(change.delta);
  const reading = change.delta !== null;
  const reposAdded = reading ? formatReposAdded(change.reposAdded) : null;
  const delta = (
    <span
      className={cn(
        "tabular-nums",
        direction === "backward" ? "font-medium text-status-err" : direction === "forward" ? "font-medium text-status-ok" : "text-muted-foreground",
      )}
    >
      {formatChange(change.delta)}
    </span>
  );
  if (inline) {
    return (
      <>
        <span>
          {delta}
          {reading ? ` since ${formatShortDay(change.since)}` : null}
        </span>
        {reposAdded ? <span>{reposAdded}</span> : null}
      </>
    );
  }
  return (
    <>
      {delta}
      {since && reading ? <span className="block text-muted-foreground">since {formatShortDay(change.since)}</span> : null}
      {reposAdded ? <span className="block text-muted-foreground">{reposAdded}</span> : null}
    </>
  );
}

/** An entry's change at the range its sparkline draws. */
function rowChange(entry: GovernanceTracking): RowChange {
  const change: TrackingChange | undefined = entry.change[entry.config.range ?? "all"];
  return change ?? null;
}

/** The components an entry covers, without their package when they share one. */
function rowName(entry: GovernanceTracking): string {
  const [first] = entry.from;
  if (!first || entry.from.some((rule) => rule.targetPackage !== first.targetPackage)) return entry.fromLabel;
  if (entry.from.some((rule) => rule.targetExport === null)) return first.targetPackage;
  return entry.from.map((rule) => rule.targetExport).join(", ");
}

function matches(entry: GovernanceTracking, q: string): boolean {
  return [entry.fromLabel, entry.toLabel ?? ""].some((text) => text.toLowerCase().includes(q));
}

/**
 * The packages with an entry in `shown`, each with those entries. A package's uses left, change and trend add up
 * every entry in it, finished ones too, and it has a change only when theirs count from the same day. A package with
 * one entry is that entry.
 */
function groupByPackage(all: GovernanceTracking[], shown: GovernanceTracking[], side: Side): Group[] {
  const byPackage = new Map<string, GovernanceTracking[]>();
  for (const entry of all) byPackage.set(entry.record.targetPackage, [...(byPackage.get(entry.record.targetPackage) ?? []), entry]);
  const byName = (a: GovernanceTracking, b: GovernanceTracking) => rowName(a).localeCompare(rowName(b));
  const groups: Group[] = [];
  for (const [packageName, members] of byPackage) {
    const entries = shown.filter((entry) => entry.record.targetPackage === packageName);
    if (entries.length === 0) continue;
    entries.sort(side === "progress" ? (a, b) => b.remaining - a.remaining || byName(a, b) : byName);
    const [only] = members;
    groups.push({
      packageName,
      entries,
      whole: members.length === 1 && only ? only : null,
      left: members.reduce((n, entry) => n + entry.remaining, 0),
      change: packageChange(members.map(rowChange)),
      trend: packageTrend(packageName, members),
    });
  }
  return groups.sort(
    side === "progress" ? (a, b) => b.left - a.left || a.packageName.localeCompare(b.packageName) : (a, b) => a.packageName.localeCompare(b.packageName),
  );
}

/** The entries' changes added up, when every one with a reading counts from the same day; null when two don't. */
function packageChange(changes: RowChange[]): RowChange {
  const read = changes.flatMap((change) => (change !== null && change.delta !== null ? [{ ...change, delta: change.delta }] : []));
  const [first] = read;
  if (!first) return { delta: null, since: "", reposAdded: 0 };
  if (read.some((change) => change.since.slice(0, 10) !== first.since.slice(0, 10))) return null;
  return { delta: read.reduce((n, change) => n + change.delta, 0), since: first.since, reposAdded: 0 };
}

/** The entries' uses left added up at every point any of them has, each holding its last value until its next. */
function packageTrend(packageName: string, entries: GovernanceTracking[]): CohortSeries[] {
  const lines = entries.flatMap((entry) => entry.series.filter((series) => series.role === "deprecated"));
  const times = [...new Set(lines.flatMap((series) => series.points.map((point) => point.t)))].sort();
  const valueAt = (series: CohortSeries, t: string) => series.points.reduce((value, point) => (point.t <= t ? point.value : value), 0);
  return [
    {
      cohortKey: `package:${packageName}`,
      label: packageName,
      color: "",
      role: "deprecated",
      points: times.map((t) => ({ t, value: lines.reduce((n, series) => n + valueAt(series, t), 0) })),
    },
  ];
}
