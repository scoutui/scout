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
import { changeInWords, deltaDirection, formatDelta, formatPct, formatReposAdded, formatShortDay } from "@/lib/dashboard-format";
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

// Where the table is narrow the header hides and each row wraps into lines: the name, where it's going and the repos
// it's used in, then the figures.
const COLUMNS = {
  all: "@3xl:grid @3xl:grid-cols-[minmax(0,8fr)_minmax(0,7fr)_minmax(0,4fr)_4.5rem_4.5rem_8.5rem_1.5rem] @3xl:gap-x-4 @6xl:grid-cols-[minmax(0,8fr)_minmax(0,7fr)_minmax(0,4fr)_4.5rem_4.5rem_8.5rem_7rem] @6xl:gap-x-6",
  repo: "@3xl:grid @3xl:grid-cols-[minmax(0,8fr)_minmax(0,7fr)_4.5rem_4.5rem_8.5rem] @3xl:gap-x-4 @6xl:grid-cols-[minmax(0,8fr)_minmax(0,7fr)_4.5rem_4.5rem_8.5rem_7rem] @6xl:gap-x-6",
} as const;
const GUTTERS = "-mx-4 px-4 @3xl:-mr-3 @3xl:-ml-6 @3xl:pr-3 @3xl:pl-6";
const rowClass = (scope: DashboardScope) =>
  cn(COLUMNS[scope.kind], GUTTERS, "relative flex flex-wrap items-baseline py-2 text-sm @max-3xl:pr-14 @max-3xl:before:order-1 @max-3xl:before:basis-full");
const DETAIL = "min-w-0 @max-3xl:text-xs @max-3xl:text-muted-foreground";
const ONE_LINE = "flex min-w-0 items-baseline gap-x-1.5 @max-3xl:flex-wrap @max-3xl:gap-x-1";
const FIGURE = "tabular-nums @max-3xl:mr-4 @max-3xl:text-xs @3xl:text-right";
const SECOND_LINE = "text-xs text-muted-foreground @max-3xl:hidden";
/** Covers its row, so a click anywhere on the row is a click on it and the focus ring goes round the row. */
const COVERS_ROW = "focus-row after:absolute after:inset-0";
const CHEVRON = "absolute top-2.5 left-0.5 size-4 text-muted-foreground transition-transform motion-reduce:transition-none @max-3xl:hidden";
const PHONE_MARK = "absolute top-2.5 right-4 size-4 text-muted-foreground @3xl:hidden";
const WARN_TEXT_SELECTED = "text-[color-mix(in_oklab,var(--status-warn-text)_85%,var(--foreground))]";

export const editButtonId = (recordId: string) => `edit-record-${recordId}`;

/**
 * Migrations and retirements by the package they move away from, in `scope`: every repo, with the repos still using
 * each, or one repo. Each package is a row of its own that folds its records, and one with every record finished
 * sits behind Show N complete. Each record links to its chart in `scope`. The Change heading names the day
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
  const isOpen = (group: PackageGroup, complete: boolean) => searching || (opened.get(group.packageName) ?? complete);
  const days = changeDays(map.groups, (group) => isOpen(group, false));
  const since = days.length === 1 ? days[0] ?? null : null;
  const changeHeading = since !== null ? `Since ${formatShortDay(since)}` : days.length === 0 ? "Change" : "Change since";

  const recordRow = (row: MapRow, group: PackageGroup) => (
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
    const open = isOpen(group, complete);
    return (
      <tbody key={group.packageName} className="block border-b py-1">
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
      <ChevronRight aria-hidden className={cn(CHEVRON, completeShown && "rotate-90")} />
      {completeShown
        ? `${map.completeRecords.toLocaleString()} complete`
        : `Show ${map.completeRecords.toLocaleString()} complete`}
      <ChevronDown aria-hidden className={cn(PHONE_MARK, completeShown && "rotate-180")} />
    </>
  );
  const completeClass = "relative block text-left text-xs/5 text-muted-foreground py-2";
  const headClass = "text-label text-muted-foreground";

  return (
    <table aria-label="Records" className="block @max-3xl:border-t [&_tbody_:is(a,button)]:scroll-mt-26">
      <thead className={cn(GUTTERS, "pin-under-top-bar z-20 block bg-background @max-3xl:hidden")}>
        <tr className={cn(COLUMNS[scope.kind], "h-9 items-center border-b")}>
          <th scope="col" className={cn(headClass, "text-left")}>Name</th>
          <th scope="col" className={cn(headClass, "text-left")}>Replacement</th>
          {scope.kind === "all" ? <th scope="col" className={cn(headClass, "text-left")}>Used in</th> : null}
          <th scope="col" className={cn(headClass, "text-right")}>Migrated</th>
          <th scope="col" className={cn(headClass, "text-right")}>Uses left</th>
          <th scope="col" className={cn(headClass, "text-right")}>{changeHeading}</th>
          {scope.kind === "all" && onEdit ? <th scope="col"><span className="sr-only">Edit</span></th> : <td className="@max-6xl:hidden" />}
        </tr>
      </thead>
      {map.groups.map((group) => groupBody(group))}
      {map.complete.length > 0 ? (
        <tbody className="block border-b py-1">
          <tr className="block">
            <th scope="row" className="block font-normal">
              {searching ? (
                <div className={cn(GUTTERS, completeClass)}>{completeLabel}</div>
              ) : (
                <button
                  type="button"
                  aria-expanded={completeShown}
                  onClick={onToggleComplete}
                  className={cn(GUTTERS, completeClass, "focus-panel-row w-[calc(100%+2rem)] cursor-pointer transition-colors hover:text-foreground @3xl:w-[calc(100%+2.25rem)]")}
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

/** The days the changes shown count from, each once. */
function changeDays(groups: PackageGroup[], isOpen: (group: PackageGroup) => boolean): string[] {
  const shown = groups.flatMap((group) => [inUse(group.left) ? group.change : null, ...(isOpen(group) ? group.rows.map(rowChangeOf) : [])]);
  return [...new Set(shown.flatMap((change) => (change && change.delta !== null ? [change.since.slice(0, 10)] : [])))];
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
  group: PackageGroup;
  open: boolean;
  dayInHeading: boolean;
  onFold: (() => void) | null;
}) {
  const { packageName, left, replacementPackage } = group;
  const wholePackage = group.recordCount === 1 && group.rows[0]?.record.grain === "package";
  const count = wholePackage ? "Whole package" : countLabel(group.recordCount);
  const used = scope.kind === "all" && inUse(left);
  const name = (
    <span className="flex min-w-0 flex-wrap items-baseline gap-x-2">
      <span className="max-w-full shrink-0 font-medium">
        <PackageName name={packageName} />
      </span>{" "}
      <span className="text-xs text-muted-foreground @max-3xl:hidden">{count}</span>
    </span>
  );
  return (
    <tr className={cn(rowClass(scope), onFold && "transition-colors hover:bg-secondary dark:hover:bg-accent")}>
      <th scope="row" className="min-w-0 text-left font-normal @max-3xl:basis-full">
        {onFold ? (
          <button
            type="button"
            aria-expanded={open}
            aria-label={`Records in ${packageName}`}
            onClick={onFold}
            className={cn(COVERS_ROW, "block w-full min-w-0 cursor-pointer text-left")}
          >
            <ChevronRight aria-hidden className={cn(CHEVRON, open && "rotate-90")} />
            {name}
            <ChevronDown aria-hidden className={cn(PHONE_MARK, "transition-transform motion-reduce:transition-none", open && "rotate-180")} />
          </button>
        ) : (
          name
        )}
      </th>
      <td className={DETAIL}>
        <div className={ONE_LINE}>
          <span className="@3xl:hidden">{count}</span>{" "}
          {replacementPackage ? (
            <>
              <span className="@3xl:hidden">to</span>{" "}
              <span className="min-w-0">
                <PackageName name={replacementPackage} />
              </span>
            </>
          ) : group.retired ? (
            <span className="@max-3xl:lowercase">Retired</span>
          ) : null}
          {used ? <PhoneComma /> : null}
        </div>
      </td>
      {scope.kind === "all" ? <UsedIn left={left} hrefOf={(repoId) => group.repoHrefs[repoId] ?? null} name={packageName} /> : null}
      <Migrated value={inUse(left) ? group.migrated : null} retired={group.retired && left.kind === "count"} />
      <UsesLeft left={left} selected={false} />
      <ChangeCell change={inUse(left) ? group.change : null} showDay={!dayInHeading} />
      <TrendCell scope={scope} id={`package-${packageName}`} trend={group.trend} />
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
  /** The package the row sits under. */
  group: PackageGroup;
  dayInHeading: boolean;
  highlighted: boolean;
  onEdit: (() => void) | null;
}) {
  const { record, stat, componentCount, nextHop, progress } = row;
  const { disposition } = record;
  const name = rowName(record);
  const left = leftOf(stat);
  const used = inUse(left);
  const nameClass = "block max-w-full shrink-0 truncate";
  const wholePackage = record.grain === "package" ? wholePackageLabel(componentCount) : null;
  const successor = disposition.kind === "superseded" ? successorLabel(disposition.by) : null;
  const successorPackage = group.replacementPackage ? null : successor?.packageName;
  return (
    <tr
      id={`record-${record.id}`}
      tabIndex={-1}
      aria-current={highlighted ? "true" : undefined}
      className={cn(
        rowClass(scope),
        "group/row focus-panel-row scroll-mt-24 transition-colors motion-reduce:transition-none @max-3xl:pl-8",
        highlighted
          ? "selected shadow-[inset_0_1px_0_var(--selected-edge),inset_0_-1px_0_var(--selected-edge)]"
          : stat?.trackingId && "hover:bg-secondary dark:hover:bg-accent",
      )}
    >
      <th scope="row" className="min-w-0 text-left font-normal @max-3xl:basis-full @3xl:pl-6">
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
          {wholePackage ? (
            <span className="min-w-0 flex-1 text-xs text-muted-foreground @max-3xl:hidden">
              <span className="block truncate">{wholePackage}</span>
            </span>
          ) : null}
        </div>
      </th>
      <td className={cn(DETAIL, (!successor || stat?.successorDeprecated) && "@max-3xl:basis-full")}>
        <div className={ONE_LINE}>
          {successor ? (
            <>
              <span className="@3xl:hidden">{wholePackage ? "Whole package " : null}to</span>{" "}
              <span className="max-w-full shrink-0 truncate">{successor.name}</span>{" "}
              {successorPackage ? (
                <span className="flex min-w-0 flex-1 items-baseline gap-1 text-xs text-muted-foreground">
                  <span className="@3xl:hidden">·</span> <PackageName name={successorPackage} mutedScope={false} />
                </span>
              ) : null}
            </>
          ) : (
            <>
              {group.retired ? <span className="@3xl:sr-only">Retired</span> : <span className="shrink-0">Retired</span>}
              {wholePackage ? <span className="-ml-1 @3xl:hidden">, whole package</span> : null}
            </>
          )}{" "}
          {disposition.kind === "retired" ? (
            <RetiredReason reason={disposition.reason} />
          ) : scope.kind === "all" && used && !stat?.successorDeprecated ? (
            <PhoneComma />
          ) : null}
        </div>
        {stat?.successorDeprecated ? (
          <div className="flex flex-wrap items-center gap-x-3 text-xs/5">
            <span className={cn("flex items-center gap-1", highlighted ? WARN_TEXT_SELECTED : "text-status-warn-text")}>
              <TriangleAlert aria-hidden strokeWidth={1.5} className="size-3 shrink-0" />
              Replacement deprecated
            </span>
            {nextHop ? <span className="text-muted-foreground wrap-anywhere">{`→ ${pickLabel(nextHop)}`}</span> : null}
          </div>
        ) : null}
      </td>
      {scope.kind === "all" ? <UsedIn left={left} hrefOf={(repoId) => recordRepoHref(record, stat, repoId)} name={name} /> : null}
      <Migrated value={used ? (progress?.migrated ?? null) : null} retired={disposition.kind === "retired" && left.kind === "count"} />
      <UsesLeft left={left} selected={highlighted} />
      <ChangeCell change={used ? (progress?.change ?? null) : null} showDay={!dayInHeading && group.change === null} />
      {scope.kind === "all" ? (
        <td className="-my-1 flex self-center justify-self-end @max-3xl:absolute @max-3xl:my-0 @max-3xl:right-3 @max-3xl:bottom-1.5">
          {onEdit ? (
            <Button
              id={editButtonId(record.id)}
              variant="ghost"
              size="icon-xs"
              onClick={onEdit}
              aria-label={`Edit ${name}`}
              title="Edit"
              className="relative z-10 text-muted-foreground opacity-0 transition-opacity pointer-coarse:after:absolute pointer-coarse:after:-inset-x-2.5 pointer-coarse:after:-inset-y-1.5 group-focus-within/row:opacity-100 group-hover/row:opacity-100 hover:text-foreground motion-reduce:transition-none [@media(hover:none)]:opacity-100"
            >
              <Pencil strokeWidth={1.5} className="size-3.5" />
            </Button>
          ) : null}
        </td>
      ) : null}
    </tr>
  );
}

/** Ends what a row says of its replacement where the repos it's used in follow on the same line. */
function PhoneComma() {
  return <span aria-hidden className="-ml-1 mr-1 @3xl:hidden">,</span>;
}

/** The share migrated, in ink; a muted dash for a retirement, which has none. */
function Migrated({ value, retired }: { value: number | null; retired: boolean }) {
  return (
    <td className={cn(FIGURE, "@max-3xl:order-3 @max-3xl:text-muted-foreground", value === null && "@max-3xl:hidden")}>
      {value !== null ? (
        <>
          {formatPct(value)}
          <span className="@3xl:hidden"> migrated</span>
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
    <td className={cn(FIGURE, "whitespace-nowrap @max-3xl:order-2 @3xl:flex @3xl:justify-end", text.kind === "count" && "@max-3xl:font-medium", tone)}>
      {text.text}
      {text.kind === "count" ? <span className="font-normal text-muted-foreground @3xl:hidden"> left</span> : null}
    </td>
  );
}

/** How the uses left have changed, as a signed number, after the day it counts from when `showDay`. Stacked, with no
 *  heading above it, it always says that day. */
function ChangeCell({ change, showDay }: { change: RowChange; showDay: boolean }) {
  const read = change !== null && change.delta !== null ? { ...change, delta: change.delta } : null;
  const reposAdded = read ? formatReposAdded(read.reposAdded) : null;
  return (
    <td className={cn(FIGURE, "@max-3xl:order-4", read === null && "@max-3xl:hidden")}>
      {read ? (
        <>
          <span className="inline-flex items-baseline gap-3 whitespace-nowrap">
            {showDay ? <span aria-hidden className="text-xs text-muted-foreground @max-3xl:hidden">{formatShortDay(read.since)} </span> : null}
            <Delta delta={read.delta} since={read.since} />
            <span aria-hidden className="-ml-2 text-xs text-muted-foreground @3xl:hidden">since {formatShortDay(read.since)}</span>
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

/** A change in uses left as a signed number, in colour: more is backward, fewer forward. Read out in words. */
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
        {formatDelta(delta, "count")}
      </span>
      <span className="sr-only">{`${changeInWords(delta)} since ${formatShortDay(since)}`}</span>
    </>
  );
}

function TrendCell({ scope, id, trend }: { scope: DashboardScope; id: string; trend: CohortSeries[] }) {
  return (
    <td className="-my-1.5 self-center @max-6xl:hidden">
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
 * The repo with the most uses left, then how many other repos have some, which lists every one with its uses left.
 * Each repo links to `hrefOf` it. Nothing when no repo has any left.
 */
function UsedIn({ left, hrefOf, name }: { left: Left; hrefOf: (repoId: string) => string | null; name: string }) {
  const repos = left.kind === "count" ? left.repos : [];
  const [top] = repos;
  return (
    <td className={cn("min-w-0 text-xs text-muted-foreground", !top && "@max-3xl:hidden")}>
      {top ? (
        <div className="flex min-w-0 items-baseline gap-1.5 @max-3xl:gap-1">
          <span className="@3xl:hidden">in</span>{" "}
          <RepoName repo={top} href={hrefOf(top.repoId)} className="relative z-10 min-w-0" count={false} />{" "}
          {repos.length > 1 ? (
            <Popover>
              <PopoverTrigger
                aria-label={`${(repos.length - 1).toLocaleString()} more ${repos.length === 2 ? "repo" : "repos"} using ${name}`}
                className="relative z-10 shrink-0 cursor-pointer rounded-sm px-1 tabular-nums hover:bg-accent hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring data-popup-open:bg-accent data-popup-open:text-foreground"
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
      <span className={cn("truncate", underline && "underline-offset-4 group-hover/repo:underline group-focus-visible/repo:underline")}>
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
