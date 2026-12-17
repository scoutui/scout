"use client";
import { useCallback, useState } from "react";
import Link from "next/link";
import { ChevronDown, ChevronRight, Pencil, TriangleAlert } from "lucide-react";
import type { CohortSeries, DashboardScope, GovernanceRecord, GovernanceTracking } from "@scoutui/web-shared";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { DashboardSparkline } from "@/components/dashboards/dashboard-sparkline";
import { RecordSearch } from "@/components/governance/record-search";
import { PackageName } from "@/components/package-name";
import { changeInWords, deltaDirection, formatChangeArrow, formatPct, formatReposAdded, formatShortDay } from "@/lib/dashboard-format";
import { derivedChartHref } from "@/lib/derived-dashboards";
import {
  countLabel,
  groupRecords,
  type Left,
  leftOf,
  leftText,
  type MapRow,
  matchesRecordQuery,
  type PackageGroup,
  pickLabel,
  type RecordMap,
  recordRepoHref,
  type RepoLeft,
  repoRecordStats,
  rowName,
  successorLabel,
  wholePackageLabel,
} from "@/lib/governance-map";
import { type RowChange, SEARCH_PAST } from "@/lib/tracking-rows";
import { cn } from "@/lib/utils";

// Where the table is narrow the header hides and each row wraps into lines: the name, where it's going, then the figures.
const COLUMNS = {
  all: "@3xl:grid @3xl:grid-cols-[minmax(0,5fr)_minmax(0,5fr)_minmax(0,4fr)_4.5rem_4.5rem_7.5rem_1.5rem] @3xl:gap-x-4 @3xl:pr-4 @3xl:pl-8 @6xl:grid-cols-[minmax(0,5fr)_minmax(0,5fr)_minmax(0,4fr)_4.5rem_4.5rem_7.5rem_112px_1.5rem] @6xl:gap-x-6",
  repo: "@3xl:grid @3xl:grid-cols-[minmax(0,5fr)_minmax(0,6fr)_4.5rem_4.5rem_7.5rem] @3xl:gap-x-4 @3xl:pr-4 @3xl:pl-8 @6xl:grid-cols-[minmax(0,5fr)_minmax(0,6fr)_4.5rem_4.5rem_7.5rem_112px] @6xl:gap-x-6",
} as const;
const rowClass = (scope: DashboardScope) => cn(COLUMNS[scope.kind], "relative flex flex-wrap items-baseline gap-x-4 gap-y-1 px-4 @max-3xl:pr-14");
const FULL_LINE = "min-w-0 @max-3xl:basis-full";
const ONE_LINE = "flex min-w-0 items-baseline gap-x-1.5 @max-3xl:flex-wrap";
const FIGURE = "text-sm tabular-nums @3xl:text-right";
const SECOND_LINE = "mt-0.5 text-xs text-muted-foreground @max-3xl:hidden";
/** Covers its row, so a click anywhere on the row is a click on it and the focus ring goes round the row. */
const COVERS_ROW =
  "after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:rounded-[calc(var(--radius)-1px)] focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-ring";
const CHEVRON = "size-3.5 shrink-0 text-muted-foreground transition-transform duration-150 ease-out motion-reduce:transition-none";
const PHONE_MARK = "absolute top-5 right-5 size-4 text-muted-foreground @3xl:hidden";
const WARN_TEXT_SELECTED = "text-[color-mix(in_oklab,var(--status-warn-text)_85%,var(--foreground))]";

export const rowsOf = (group: PackageGroup) => (group.kind === "one" ? [group.row] : group.rows);
export const editButtonId = (recordId: string) => `edit-record-${recordId}`;

type SeveralRecords = Extract<PackageGroup, { kind: "several" }>;

/**
 * Migrations and retirements by the package they move away from, in `scope`: every repo, with the repos still using
 * each, or one repo. A package of several records is a row of its own that folds them, and one with every record
 * finished sits behind Show N complete. Each record links to its chart in `scope`. The Change heading names the day
 * the changes count from when every row shown shares it, and otherwise each row names its own.
 */
export function MigrationTable({
  scope,
  map,
  highlightId,
  searching,
  opened,
  completeOpen,
  onFold,
  onToggleComplete,
  onEdit,
}: {
  scope: DashboardScope;
  map: RecordMap;
  highlightId: string | null;
  /** While a search runs, every group shows open and nothing folds. */
  searching: boolean;
  opened: ReadonlyMap<string, boolean>;
  completeOpen: boolean;
  onFold: (packageName: string, open: boolean) => void;
  onToggleComplete: () => void;
  onEdit: ((record: GovernanceRecord) => void) | null;
}) {
  const completeShown = searching || completeOpen;
  const isOpen = (group: SeveralRecords, complete: boolean) => searching || (opened.get(group.packageName) ?? complete);
  const since = sharedDay(map.groups, (group) => isOpen(group, false));

  const recordRow = (row: MapRow, group: SeveralRecords | null) => (
    <RecordRow
      key={row.record.id}
      scope={scope}
      row={row}
      group={group}
      dayInHeading={since !== null}
      highlighted={row.record.id === highlightId}
      onEdit={onEdit ? () => onEdit(row.record) : null}
    />
  );

  /** A complete package starts open. */
  const groupBody = (group: PackageGroup, complete = false) => {
    if (group.kind === "one") {
      return (
        <tbody key={group.packageName} className="block">
          {recordRow(group.row, null)}
        </tbody>
      );
    }
    const open = isOpen(group, complete);
    return (
      <tbody key={group.packageName} className={cn("block", open && "@3xl:pb-2")}>
        <PackageRow
          scope={scope}
          group={group}
          open={open}
          dayInHeading={since !== null}
          onFold={searching ? null : () => onFold(group.packageName, !open)}
        />
        {open ? group.rows.map((row) => recordRow(row, group)) : null}
      </tbody>
    );
  };

  const completeLabel = (
    <>
      <ChevronRight
        aria-hidden
        strokeWidth={1.5}
        className={cn(CHEVRON, "group-hover/toggle:text-foreground", completeShown && "rotate-90")}
      />
      <span className="text-xs font-medium text-muted-foreground group-hover/toggle:text-foreground">
        {completeShown
          ? `${map.completeRecords.toLocaleString()} complete`
          : `Show ${map.completeRecords.toLocaleString()} complete`}
      </span>
    </>
  );
  const headClass = "text-label text-muted-foreground";

  return (
    <table aria-label="Records" className="panel block overflow-clip [&>tbody+tbody]:border-t">
      <thead className="pin-under-top-bar z-20 block @max-3xl:hidden">
        <tr className={cn(COLUMNS[scope.kind], "h-9 items-center border-b border-border bg-muted")}>
          <th scope="col" className={cn(headClass, "text-left")}>Name</th>
          <th scope="col" className={cn(headClass, "text-left")}>Replacement</th>
          {scope.kind === "all" ? <th scope="col" className={cn(headClass, "text-left")}>Used in</th> : null}
          <th scope="col" className={cn(headClass, "text-right")}>Migrated</th>
          <th scope="col" className={cn(headClass, "text-right")}>Uses left</th>
          <th scope="col" className={cn(headClass, "text-right")}>{since === null ? "Change" : `Since ${formatShortDay(since)}`}</th>
          <td className="@max-6xl:hidden" />
          {scope.kind === "all" ? <th scope="col">{onEdit ? <span className="sr-only">Edit</span> : null}</th> : null}
        </tr>
      </thead>
      {map.groups.map((group) => groupBody(group))}
      {map.complete.length > 0 ? (
        <tbody className="block">
          <tr className="flex min-h-11">
            <th scope="row" className="flex-1 text-left font-normal">
              {searching ? (
                <div className="flex min-h-11 items-center gap-1.5 px-3">{completeLabel}</div>
              ) : (
                <button
                  type="button"
                  aria-expanded={completeShown}
                  onClick={onToggleComplete}
                  className="group/toggle focus-panel-row flex size-full min-h-11 cursor-pointer items-center gap-1.5 px-3 text-left"
                >
                  {completeLabel}
                </button>
              )}
            </th>
          </tr>
        </tbody>
      ) : null}
      {completeShown ? map.complete.map((group) => groupBody(group, true)) : null}
    </table>
  );
}

/** The day every change shown counts from, or null when two count from different days. */
function sharedDay(groups: PackageGroup[], isOpen: (group: SeveralRecords) => boolean): string | null {
  const shown = groups.flatMap((group) =>
    group.kind === "one"
      ? [rowChangeOf(group.row)]
      : [inUse(group.left) ? group.change : null, ...(isOpen(group) ? group.rows.map(rowChangeOf) : [])],
  );
  const days = new Set(shown.flatMap((change) => (change && change.delta !== null ? [change.since.slice(0, 10)] : [])));
  const [day] = days;
  return days.size === 1 && day !== undefined ? day : null;
}

const inUse = (left: Left) => left.kind === "count" && left.n > 0;
const rowChangeOf = (row: MapRow): RowChange => (inUse(leftOf(row.stat)) ? (row.progress?.change ?? null) : null);

function PackageRow({
  scope,
  group,
  open,
  dayInHeading,
  onFold,
}: {
  scope: DashboardScope;
  group: SeveralRecords;
  open: boolean;
  dayInHeading: boolean;
  onFold: (() => void) | null;
}) {
  const { packageName, left, replacementPackage } = group;
  const name = (
    <span className="block text-xs font-medium">
      <PackageName name={packageName} />
    </span>
  );
  return (
    <tr className={cn(rowClass(scope), "py-4 @3xl:py-3", onFold && "transition-colors hover:bg-secondary dark:hover:bg-accent")}>
      <th scope="row" className={cn(FULL_LINE, "text-left font-normal")}>
        {onFold ? (
          <button
            type="button"
            aria-expanded={open}
            aria-label={`Records in ${packageName}`}
            onClick={onFold}
            className={cn(COVERS_ROW, "block w-full min-w-0 cursor-pointer text-left")}
          >
            <ChevronRight
              aria-hidden
              strokeWidth={1.5}
              className={cn(CHEVRON, "absolute top-4.5 left-3 @max-3xl:hidden", open && "rotate-90")}
            />
            {name}
            <ChevronDown aria-hidden className={cn(PHONE_MARK, "transition-transform motion-reduce:transition-none", open && "rotate-180")} />
          </button>
        ) : (
          name
        )}
      </th>
      <td className={cn(FULL_LINE, "text-sm @max-3xl:text-muted-foreground")}>
        <div className={ONE_LINE}>
          <span className="@3xl:hidden">{countLabel(group.recordCount)}</span>{" "}
          {replacementPackage ? (
            <>
              <span className="@3xl:hidden">to</span>{" "}
              <span className="min-w-0 text-xs">
                <PackageName name={replacementPackage} />
              </span>
            </>
          ) : group.retired ? (
            <span className="@max-3xl:lowercase">Retired</span>
          ) : null}
        </div>
      </td>
      {scope.kind === "all" ? <UsedIn left={left} hrefOf={(repoId) => group.repoHrefs[repoId] ?? null} name={packageName} /> : null}
      <Migrated value={inUse(left) ? group.migrated : null} retired={group.retired && left.kind === "count"} />
      <UsesLeft left={left} selected={false} />
      <ChangeCell change={inUse(left) ? group.change : null} showDay={!dayInHeading} />
      <TrendCell scope={scope} id={`package-${packageName}`} trend={group.trend} />
      {scope.kind === "all" ? <td className="@max-3xl:hidden" /> : null}
    </tr>
  );
}

function RecordRow({
  scope,
  row,
  group,
  dayInHeading,
  highlighted,
  onEdit,
}: {
  scope: DashboardScope;
  row: MapRow;
  /** The package the row sits under, or null for a package's only record. */
  group: SeveralRecords | null;
  dayInHeading: boolean;
  highlighted: boolean;
  onEdit: (() => void) | null;
}) {
  const { record, stat, componentCount, nextHop, progress } = row;
  const { disposition } = record;
  const name = rowName(record);
  const left = leftOf(stat);
  const used = inUse(left);
  const nameClass = cn("block max-w-full shrink-0 truncate font-mono text-xs", !group && "font-medium");
  const wholePackage = record.grain === "package" ? wholePackageLabel(componentCount) : null;
  const under = wholePackage ?? (group ? null : record.targetPackage);
  const successor = disposition.kind === "superseded" ? successorLabel(disposition.by) : null;
  const successorPackage = group?.replacementPackage ? null : successor?.packageName;
  return (
    <tr
      id={`record-${record.id}`}
      tabIndex={-1}
      aria-current={highlighted ? "true" : undefined}
      className={cn(
        rowClass(scope),
        "group/row focus-panel-row scroll-mt-24 py-4 transition-colors duration-150 ease-out motion-reduce:transition-none",
        group ? "@max-3xl:ml-4 @max-3xl:border-t @3xl:py-2" : "@3xl:py-3",
        highlighted
          ? "selected shadow-[inset_0_1px_0_var(--selected-edge),inset_0_-1px_0_var(--selected-edge)]"
          : stat?.trackingId && "hover:bg-secondary dark:hover:bg-accent",
      )}
    >
      <th scope="row" className={cn(FULL_LINE, "text-left font-normal", group && "@3xl:pl-5")}>
        <div className="flex min-w-0 items-baseline gap-2">
          {stat?.trackingId ? (
            <Link href={derivedChartHref(stat.trackingId, scope)} className={cn(nameClass, COVERS_ROW)}>
              {name}
              <span className="sr-only">, trend</span>
              <ChevronRight aria-hidden className={PHONE_MARK} />
            </Link>
          ) : (
            <span className={nameClass}>{name}</span>
          )}{" "}
          {under ? (
            <span className="min-w-0 flex-1 text-xs text-muted-foreground @max-3xl:hidden">
              {wholePackage ? <span className="block truncate">{wholePackage}</span> : <PackageName name={under} mutedScope={false} />}
            </span>
          ) : null}
        </div>
      </th>
      <td className={cn(FULL_LINE, "text-sm @max-3xl:text-muted-foreground")}>
        <div className={ONE_LINE}>
          {successor ? (
            <>
              <span className="@3xl:hidden">{wholePackage ? "Whole package " : under ? `from ${under} ` : null}to</span>{" "}
              <span className="max-w-full shrink-0 truncate font-mono text-xs">{successor.name}</span>{" "}
              {successorPackage ? (
                <span className="flex min-w-0 flex-1 items-baseline gap-1 text-xs text-muted-foreground">
                  <span className="@3xl:hidden">·</span> <PackageName name={successorPackage} mutedScope={false} />
                </span>
              ) : null}
            </>
          ) : (
            <>
              {group?.retired ? <span className="@3xl:sr-only">Retired</span> : <span className="shrink-0">Retired</span>}
              {under ? <span className="@3xl:hidden">{wholePackage ? ", whole package" : ` from ${under}`}</span> : null}
            </>
          )}{" "}
          {disposition.kind === "retired" ? (
            <RetiredReason reason={disposition.reason} />
          ) : null}
        </div>
        {stat?.successorDeprecated ? (
          <div className="mt-0.5 flex flex-wrap items-center gap-x-3 text-xs">
            <span className={cn("flex items-center gap-1", highlighted ? WARN_TEXT_SELECTED : "text-status-warn-text")}>
              <TriangleAlert aria-hidden strokeWidth={1.5} className="size-3 shrink-0" />
              Replacement deprecated
            </span>
            {nextHop ? <span className="font-mono text-muted-foreground wrap-anywhere">{`→ ${pickLabel(nextHop)}`}</span> : null}
          </div>
        ) : null}
      </td>
      {scope.kind === "all" ? <UsedIn left={left} hrefOf={(repoId) => recordRepoHref(record, stat, repoId)} name={name} /> : null}
      <Migrated value={used ? (progress?.migrated ?? null) : null} retired={disposition.kind === "retired" && left.kind === "count"} />
      <UsesLeft left={left} selected={highlighted} />
      <ChangeCell change={used ? (progress?.change ?? null) : null} showDay={!dayInHeading && (group === null || group.change === null)} />
      <TrendCell scope={scope} id={record.id} trend={group === null && progress ? progress.trend : []} />
      {scope.kind === "all" ? (
        <td className="@max-3xl:absolute @max-3xl:right-4 @max-3xl:bottom-3 @3xl:self-center @3xl:justify-self-end">
          {onEdit ? (
            <Button
              id={editButtonId(record.id)}
              variant="ghost"
              size="icon-xs"
              onClick={onEdit}
              aria-label={`Edit ${name}`}
              title="Edit"
              className="relative z-10 text-muted-foreground opacity-0 transition-opacity duration-150 ease-out pointer-coarse:after:absolute pointer-coarse:after:-inset-2.5 group-focus-within/row:opacity-100 group-hover/row:opacity-100 hover:text-foreground motion-reduce:transition-none [@media(hover:none)]:opacity-100"
            >
              <Pencil strokeWidth={1.5} className="size-3.5" />
            </Button>
          ) : null}
        </td>
      ) : null}
    </tr>
  );
}

/** The share migrated, in ink; a muted dash for a retirement, which has none. */
function Migrated({ value, retired }: { value: number | null; retired: boolean }) {
  return (
    <td className={cn(FIGURE, "@max-3xl:order-2", value === null && "@max-3xl:hidden")}>
      {value !== null ? (
        <>
          {formatPct(value)}
          <span className="text-muted-foreground @3xl:hidden"> migrated</span>
        </>
      ) : retired ? (
        <span aria-hidden className="text-muted-foreground">–</span>
      ) : null}
    </td>
  );
}

function UsesLeft({ left, selected }: { left: Left; selected: boolean }) {
  const text = leftText(left);
  const tone = {
    count: undefined,
    none: selected ? "text-[color-mix(in_oklab,var(--status-ok)_85%,var(--foreground))]" : "text-status-ok",
    unseen: selected ? WARN_TEXT_SELECTED : "text-status-warn-text",
    "no-data": "text-muted-foreground",
  }[text.kind];
  return (
    // Words wider than the column run back over the empty Migrated cell.
    <td className={cn(FIGURE, "whitespace-nowrap @max-3xl:order-1 @3xl:flex @3xl:justify-end", tone)}>
      {text.text}
      {text.kind === "count" ? <span className="text-muted-foreground @3xl:hidden"> left</span> : null}
    </td>
  );
}

/** How the uses left have changed, as an arrow and a number, after the day it counts from when `showDay`. */
function ChangeCell({ change, showDay }: { change: RowChange; showDay: boolean }) {
  const read = change !== null && change.delta !== null ? { ...change, delta: change.delta } : null;
  const reposAdded = read ? formatReposAdded(read.reposAdded) : null;
  return (
    <td className={cn(FIGURE, "@max-3xl:order-3", read === null && "@max-3xl:hidden")}>
      {read ? (
        <>
          <span className="inline-flex items-baseline gap-3 whitespace-nowrap">
            {showDay ? <span aria-hidden className="text-xs text-muted-foreground @max-3xl:hidden">{formatShortDay(read.since)} </span> : null}
            <Delta delta={read.delta} since={read.since} />
          </span>
          {reposAdded ? <div className={SECOND_LINE}>{reposAdded}</div> : null}
        </>
      ) : null}
    </td>
  );
}

/** A retirement's reason over at most two lines. One that doesn't fit opens in full in a popover on click. */
function RetiredReason({ reason }: { reason: string }) {
  const [cut, setCut] = useState(false);
  const measure = useCallback((element: HTMLElement | null) => {
    if (element === null) return;
    const observer = new ResizeObserver(() => setCut(element.scrollHeight > element.clientHeight));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  const text = (
    <span key={reason} ref={measure} className="line-clamp-2">
      {reason}
    </span>
  );
  const box = "min-w-0 flex-1 text-xs text-muted-foreground @max-3xl:basis-full";
  if (!cut) return <span className={box}>{text}</span>;
  return (
    <Popover>
      <PopoverTrigger
        className={cn(
          box,
          "relative z-10 cursor-pointer rounded-sm text-left hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring data-popup-open:text-foreground",
        )}
      >
        {text}
      </PopoverTrigger>
      <PopoverContent align="start" aria-label="Reason" className="w-auto max-w-96 text-xs">
        {reason}
      </PopoverContent>
    </Popover>
  );
}

/** A change in uses left as an arrow and a number, in colour: more is backward, fewer forward. Read out in words. */
function Delta({ delta, since }: { delta: number; since: string }) {
  const direction = deltaDirection(delta);
  return (
    <>
      <span
        aria-hidden
        className={cn(
          "tabular-nums",
          direction === "backward" ? "font-medium text-status-err" : direction === "forward" ? "font-medium text-status-ok" : "text-muted-foreground",
        )}
      >
        {formatChangeArrow(delta)}
      </span>
      <span className="sr-only">{`${changeInWords(delta)} since ${formatShortDay(since)}`}</span>
    </>
  );
}

function TrendCell({ scope, id, trend }: { scope: DashboardScope; id: string; trend: CohortSeries[] }) {
  return (
    <td className="self-center @max-6xl:hidden">
      {trend.length > 0 ? (
        <DashboardSparkline
          uid={id}
          config={{ scope, cohorts: [], chartType: "trend", metric: "count" }}
          view={{ kind: "series", series: trend, coverage: { total: 0, repoIds: [], points: [] } }}
        />
      ) : null}
    </td>
  );
}

/**
 * The repo with the most uses left and its count, then how many other repos have some, which lists every one. Each
 * repo links to `hrefOf` it. Nothing when no repo has any left.
 */
function UsedIn({ left, hrefOf, name }: { left: Left; hrefOf: (repoId: string) => string | null; name: string }) {
  const repos = left.kind === "count" ? left.repos : [];
  const [top] = repos;
  return (
    <td className={cn("min-w-0 text-xs", top ? "@max-3xl:basis-full" : "@max-3xl:hidden")}>
      {top ? (
        <div className="flex min-w-0 items-baseline gap-1.5">
          <span className="text-muted-foreground @3xl:hidden">in</span>{" "}
          <RepoName repo={top} href={hrefOf(top.repoId)} className="relative z-10 min-w-0" count={false} />{" "}
          {repos.length > 1 ? (
            <Popover>
              <PopoverTrigger
                aria-label={`${(repos.length - 1).toLocaleString()} more ${repos.length === 2 ? "repo" : "repos"} using ${name}`}
                className="relative z-10 shrink-0 cursor-pointer rounded-sm px-1 tabular-nums text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring data-popup-open:bg-accent data-popup-open:text-foreground"
              >
                +{(repos.length - 1).toLocaleString()}
              </PopoverTrigger>
              <PopoverContent align="start" aria-label={`Repos using ${name}`} className="w-auto max-w-80 min-w-56 gap-0 p-1">
                <ul className="max-h-72 overflow-y-auto">
                  {repos.map((repo) => (
                    <li key={repo.repoId}>
                      <RepoName
                        repo={repo}
                        href={hrefOf(repo.repoId)}
                        className="justify-between gap-4 rounded-sm px-2 py-1.5 text-xs hover:bg-accent focus-visible:bg-accent focus-visible:outline-none"
                        underline={false}
                      />
                    </li>
                  ))}
                </ul>
              </PopoverContent>
            </Popover>
          ) : null}
        </div>
      ) : null}
    </td>
  );
}

/**
 * A repo's id and, with `count` and when known, its uses left, linked to `href` when there is one. With `underline`,
 * the id alone is underlined while the link is hovered or focused.
 */
function RepoName({
  repo,
  href,
  className,
  underline = true,
  count = true,
}: { repo: RepoLeft; href: string | null; className: string; underline?: boolean; count?: boolean }) {
  const content = (
    <>
      <span className={cn("truncate font-mono", underline && "underline-offset-4 group-hover/repo:underline group-focus-visible/repo:underline")}>
        {repo.repoId}
      </span>{" "}
      {!count || repo.n === null ? null : (
        <span className="shrink-0 tabular-nums text-muted-foreground">
          {repo.n.toLocaleString()}
          <span className="sr-only">{repo.n === 1 ? " use left" : " uses left"}</span>
        </span>
      )}
    </>
  );
  return href ? (
    <Link href={href} className={cn("group/repo flex items-baseline gap-1.5", className)}>
      {content}
    </Link>
  ) : (
    <span className={cn("flex items-baseline gap-1.5", className)}>{content}</span>
  );
}

/** Every migration and retirement one repo's scans have, from what charts them there, with a search past 10 records. */
export function RepoMigrationTable({ repoId, records, tracking }: { repoId: string; records: GovernanceRecord[]; tracking: GovernanceTracking[] }) {
  const [query, setQuery] = useState("");
  const [opened, setOpened] = useState<ReadonlyMap<string, boolean>>(new Map());
  const [completeOpen, setCompleteOpen] = useState(false);
  const inRepo = repoRecordStats(records, tracking, repoId);
  const matches = inRepo.records.filter((r) => matchesRecordQuery(r, query));
  const searching = query.trim() !== "";
  const map = groupRecords({ visible: matches, all: inRepo.records, stats: inRepo.stats, tracking, sources: [] });
  return (
    <div className="@container space-y-3">
      {inRepo.records.length > SEARCH_PAST || query !== "" ? <RecordSearch value={query} onChange={setQuery} count={matches.length} /> : null}
      {searching && matches.length === 0 ? (
        <p className="py-8 text-center text-sm text-muted-foreground">No records match “{query.trim()}”.</p>
      ) : null}
      {map.groups.length > 0 || map.complete.length > 0 ? (
        <MigrationTable
          scope={{ kind: "repo", repoId }}
          map={map}
          highlightId={null}
          searching={searching}
          opened={opened}
          completeOpen={completeOpen}
          onFold={(packageName, open) => setOpened((prev) => new Map(prev).set(packageName, open))}
          onToggleComplete={() => setCompleteOpen((open) => !open)}
          onEdit={null}
        />
      ) : null}
    </div>
  );
}
