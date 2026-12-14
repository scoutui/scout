"use client";
import { type FormEvent, useCallback, useEffect, useId, useMemo, useRef, useState, useTransition } from "react";
import { flushSync } from "react-dom";
import Link from "next/link";
import {
  ChevronDown,
  ChevronRight,
  ChevronUp,
  CircleCheck,
  ComponentIcon,
  Eye,
  PackageIcon,
  Pencil,
  Plus,
  Trash2,
  TriangleAlert,
  X,
} from "lucide-react";
import type { Dialog as DialogPrimitive } from "@base-ui/react/dialog";
import type {
  CohortSeries,
  Disposition,
  GovernanceInput,
  GovernanceRecord,
  GovernanceTarget,
  GovernanceTracking,
  RecordAuthors,
  RecordStat,
} from "@scoutui/web-shared";
import { type GovernanceField, invalidGovernanceFields } from "@scoutui/web-shared/client";
import { deleteGovernance, saveGovernance } from "@/app/migrations/governance-actions";
import { Button, buttonVariants } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { GroupedSearch, type RowSlot } from "@/components/grouped-search";
import { DashboardSparkline } from "@/components/dashboards/dashboard-sparkline";
import { SlashBreaks } from "@/components/dashboards/cohort-label";
import { Delta } from "@/components/dashboards/tracking-list";
import { RecordSearch } from "@/components/governance/record-search";
import { actionErrorMessage } from "@/lib/action-error";
import { formatPct, formatReposAdded, formatShortDay } from "@/lib/dashboard-format";
import { derivedChartHref } from "@/lib/derived-dashboards";
import { componentCounts, type GroupedResult, type IdentityPick, searchTargets } from "@/lib/identity-search";
import { readModelTitle, type SkippedState } from "@/lib/read-model-state";
import {
  authorLine,
  countLabel,
  groupRecords,
  type Left,
  leftOf,
  leftText,
  type MapRow,
  type PackageGroup,
  type RecordMap,
  recordCountLabel,
  recordHref,
  rowName,
  successorLabel,
  wholePackageLabel,
} from "@/lib/governance-map";
import { type RowChange, SEARCH_PAST } from "@/lib/tracking-rows";
import { cn } from "@/lib/utils";
import { PageHeader } from "@/components/ui/page-header";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function pickLabel(pick: { packageName: string; exportName?: string | undefined }): string {
  return pick.exportName ? `${pick.exportName} · ${pick.packageName}` : pick.packageName;
}

/** Client-side record filter: identity, successor, and reason are the fields a user searches by. */
export function matchesRecordQuery(record: GovernanceRecord, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  const haystack = [
    pickLabel({ packageName: record.targetPackage, exportName: record.targetExport ?? undefined }),
    record.disposition.kind === "superseded" ? pickLabel(record.disposition.by) : record.disposition.reason,
  ]
    .join(" ")
    .toLowerCase();
  return haystack.includes(q);
}

const DISPOSITION_KINDS = ["superseded", "retired"] as const;
type DispositionKind = (typeof DISPOSITION_KINDS)[number];

const KIND_CHOICE: Record<DispositionKind, { label: string; description: string }> = {
  superseded: { label: "Move to a replacement", description: "Each use points to what to use instead." },
  retired: { label: "Retire it", description: "There's no replacement. Say why, so teams know what to do." },
};

// ---------------------------------------------------------------------------
// Empty form state factory
// ---------------------------------------------------------------------------

interface FormState {
  id?: string;
  grain: "package" | "component";
  targetPackage: string;
  targetExport: string;
  dispositionKind: DispositionKind;
  supersededByPackage: string;
  supersededByExport: string;
  retiredReason: string;
}

function emptyForm(): FormState {
  return {
    grain: "component",
    targetPackage: "",
    targetExport: "",
    dispositionKind: "superseded",
    supersededByPackage: "",
    supersededByExport: "",
    retiredReason: "",
  };
}

function recordToForm(r: GovernanceRecord): FormState {
  const base: FormState = {
    id: r.id,
    grain: r.grain,
    targetPackage: r.targetPackage,
    targetExport: r.targetExport ?? "",
    dispositionKind: r.disposition.kind,
    supersededByPackage: "",
    supersededByExport: "",
    retiredReason: "",
  };
  if (r.disposition.kind === "superseded") {
    base.supersededByPackage = r.disposition.by.packageName;
    base.supersededByExport = r.disposition.by.exportName ?? "";
  } else if (r.disposition.kind === "retired") {
    base.retiredReason = r.disposition.reason;
  }
  return base;
}

function formToInput(f: FormState): GovernanceInput {
  const disposition: Disposition =
    f.dispositionKind === "superseded"
      ? {
          kind: "superseded",
          by: {
            packageName: f.supersededByPackage,
            ...(f.supersededByExport ? { exportName: f.supersededByExport } : {}),
          },
        }
      : { kind: "retired", reason: f.retiredReason };
  return {
    ...(f.id ? { id: f.id } : {}),
    grain: f.grain,
    targetPackage: f.targetPackage,
    targetExport: f.grain === "component" && f.targetExport ? f.targetExport : null,
    disposition,
  };
}

// ---------------------------------------------------------------------------
// Validation: per field, so each error is announced next to its field
// ---------------------------------------------------------------------------

type FieldErrors = {
  source?: string | undefined;
  supersededBy?: string | undefined;
  reason?: string | undefined;
};

const FIELD_ERROR: Record<GovernanceField, [keyof FieldErrors, string]> = {
  targetPackage: ["source", "Choose a package or component."],
  targetExport: ["source", "Choose a component."],
  successor: ["supersededBy", "Choose a replacement."],
  reason: ["reason", "Enter a reason."],
};

function validateForm(f: FormState): FieldErrors {
  const errors: FieldErrors = {};
  for (const field of invalidGovernanceFields(formToInput(f))) {
    const [slot, message] = FIELD_ERROR[field];
    errors[slot] = message;
  }
  return errors;
}

function FieldError({ id, message }: { id: string; message: string | undefined }) {
  if (!message) return null;
  return (
    <p id={id} role="alert" className="text-xs text-destructive">
      {message}
    </p>
  );
}

// ---------------------------------------------------------------------------
// Main component
// ---------------------------------------------------------------------------

interface GovernanceManagerProps {
  /** False shows the records and counts without Add record or Edit. */
  canEdit: boolean;
  records: GovernanceRecord[];
  sources: GovernanceTarget[];
  stats: Record<string, RecordStat>;
  /** The migrations and retirements the records make, across every repo. */
  tracking: GovernanceTracking[];
  summary: string | null;
  authors: Record<string, RecordAuthors>;
  notice: React.ReactNode;
  /** The stored results' state while there are none to read `sources` from. */
  sourcesUnavailable?: SkippedState | null | undefined;
}

export function GovernanceManager({ canEdit, records, sources, stats, tracking, summary, authors, notice, sourcesUnavailable }: GovernanceManagerProps) {
  /** The record dialog: whether it's open, the record it edits (none for a new record), and a key that starts each opening afresh. */
  const [dialog, setDialog] = useState<{ open: boolean; record: GovernanceRecord | undefined; key: number }>({
    open: false,
    record: undefined,
    key: 0,
  });
  const [query, setQuery] = useState("");
  /**
   * Packages the user opened (true) or folded (false). The rest start folded, or open under Show N complete.
   * A search shows its matches open without changing this.
   */
  const [opened, setOpened] = useState<ReadonlyMap<string, boolean>>(new Map());
  const [completeOpen, setCompleteOpen] = useState(false);
  const [highlightId, setHighlightId] = useState<string | null>(null);
  /** The record to scroll to and focus once its row is on the page. */
  const revealId = useRef<string | null>(null);
  const recordsRef = useRef(records);
  const addRecordRef = useRef<HTMLButtonElement>(null);
  /** Where focus goes once the dialog closes: the button that opened it, Add record, or nowhere when a revealed record takes it. */
  const focusOnClose = useRef<"opener" | "add" | null>("opener");
  /** The record to reveal once the dialog has closed. */
  const revealOnClose = useRef<string | null>(null);

  const searching = query.trim() !== "";
  const matches = records.filter((r) => matchesRecordQuery(r, query));
  const map = groupRecords({ visible: matches, all: records, stats, tracking, sources });

  // Opens what hides the highlighted or revealed record, its package or the complete section, once it's in the list.
  useEffect(() => {
    const id = highlightId ?? revealId.current;
    if (!id) return;
    const complete = map.complete.find((g) => rowsOf(g).some((r) => r.record.id === id));
    const group = complete ?? map.groups.find((g) => rowsOf(g).some((r) => r.record.id === id));
    if (!group) return;
    if (complete) setCompleteOpen(true);
    setOpened((prev) => (prev.get(group.packageName) ? prev : new Map(prev).set(group.packageName, true)));
  });

  // Scrolls to the record and focuses its name once its row is on the page.
  useEffect(() => {
    const id = revealId.current;
    if (!id) return;
    const row = document.getElementById(`record-${id}`);
    if (!row) return;
    revealId.current = null;
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    row.scrollIntoView({ block: "center", behavior: reduceMotion ? "instant" : "smooth" });
    (row.querySelector<HTMLElement>("th a") ?? row).focus({ preventScroll: true });
  });

  useEffect(() => {
    recordsRef.current = records;
  });

  useEffect(() => {
    function arrive() {
      const id = /^#record-(.+)$/.exec(window.location.hash)?.[1];
      if (!id || !recordsRef.current.some((r) => r.id === id)) return;
      setQuery("");
      revealId.current = id;
      setHighlightId(id);
    }
    arrive();
    window.addEventListener("hashchange", arrive);
    return () => window.removeEventListener("hashchange", arrive);
  }, []);

  useEffect(() => {
    if (!highlightId) return;
    const clear = () => setHighlightId(null);
    document.addEventListener("pointerdown", clear);
    document.addEventListener("keydown", clear);
    return () => {
      document.removeEventListener("pointerdown", clear);
      document.removeEventListener("keydown", clear);
    };
  }, [highlightId]);

  function openDialog(record?: GovernanceRecord) {
    setDialog((d) => ({ open: true, record, key: d.key + 1 }));
  }

  function closeDialog(focus: "opener" | "add" | null, reveal: string | null = null) {
    focusOnClose.current = focus;
    revealOnClose.current = reveal;
    setDialog((d) => ({ ...d, open: false }));
  }

  /** Reveals the saved or conflicting record once the dialog has gone, so its scroll lock can't undo the scroll. */
  function dialogClosed() {
    const id = revealOnClose.current;
    revealOnClose.current = null;
    if (id) showRecord(id);
  }

  function focusAfterDialog() {
    if (focusOnClose.current === null) return false;
    const edit = focusOnClose.current === "opener" && dialog.record ? document.getElementById(editButtonId(dialog.record.id)) : null;
    return edit ?? addRecordRef.current ?? true;
  }

  function showRecord(id: string) {
    setQuery("");
    revealId.current = id;
    setHighlightId(id);
  }

  function search(value: string) {
    setQuery(value);
    setHighlightId(null);
    revealId.current = null;
  }

  function setPackageOpen(packageName: string, open: boolean) {
    setOpened((prev) => new Map(prev).set(packageName, open));
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Migrations"
        className="space-y-3"
        meta={records.length > 0 ? <p>{[recordCountLabel(records.length), summary].filter(Boolean).join(" · ")}</p> : null}
        actions={canEdit ? (
          <Button ref={addRecordRef} size="sm" onClick={() => openDialog()}>
            <Plus />
            Add record
          </Button>
        ) : null}
      >
        {canEdit ? null : (
          <div className="flex min-w-0 items-start gap-2 rounded-md border border-border bg-accent/40 px-3 py-2 text-xs">
            <Eye aria-hidden className="mt-px size-3.5 shrink-0 text-muted-foreground" />
            <div className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2 gap-y-0.5">
              <p className="font-medium text-foreground">View only</p>
              <p className="text-muted-foreground">Only Editors can add or change records.</p>
            </div>
          </div>
        )}
        {notice}
      </PageHeader>

      {records.length === 0 ? (
        <div className="space-y-1 py-4">
          <p className="text-sm text-muted-foreground">
            No records yet.
          </p>
        </div>
      ) : (
        <div className="@container space-y-3">
          {records.length > SEARCH_PAST || query !== "" ? (
            <RecordSearch value={query} onChange={search} count={matches.length} />
          ) : null}

          {searching && matches.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">
              No records match “{query.trim()}”.
            </p>
          ) : null}

          {map.groups.length > 0 || map.complete.length > 0 ? (
            <RecordTable
              map={map}
              highlightId={highlightId}
              searching={searching}
              opened={opened}
              completeOpen={completeOpen}
              onFold={setPackageOpen}
              onToggleComplete={() => setCompleteOpen((open) => !open)}
              onEdit={canEdit ? openDialog : null}
            />
          ) : null}
        </div>
      )}

      {canEdit ? (
        <RecordDialog
          key={dialog.key}
          open={dialog.open}
          record={dialog.record}
          byline={dialog.record ? authorLine(dialog.record, authors[dialog.record.id]) : null}
          sources={sources}
          emptyText={sourcesUnavailable ? readModelTitle(sourcesUnavailable) : "Nothing scanned yet"}
          records={records}
          finalFocus={focusAfterDialog}
          onClose={() => closeDialog("opener")}
          onDeleted={() => closeDialog("add")}
          onSaved={(id) => closeDialog(null, id)}
          onJumpToRecord={(id) => closeDialog(null, id)}
          onClosed={dialogClosed}
        />
      ) : null}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Records table
// ---------------------------------------------------------------------------

// Where the table is narrow the header hides and each row wraps into lines: the name, where it's going, then the figures.
const COLUMNS =
  "@3xl:grid @3xl:grid-cols-[minmax(0,5fr)_minmax(0,6fr)_4.5rem_4.5rem_7.5rem_1.5rem] @3xl:gap-x-4 @3xl:pr-4 @3xl:pl-8 @6xl:grid-cols-[minmax(0,5fr)_minmax(0,6fr)_4.5rem_4.5rem_7.5rem_112px_1.5rem] @6xl:gap-x-6";
const ROW = cn(COLUMNS, "relative flex flex-wrap items-baseline gap-x-4 gap-y-1 px-4 @max-3xl:pr-14");
const FULL_LINE = "min-w-0 @max-3xl:basis-full";
const FIGURE = "text-sm tabular-nums @3xl:text-right";
const SECOND_LINE = "mt-0.5 text-xs text-muted-foreground @max-3xl:hidden";
/** Covers its row, so a click anywhere on the row is a click on it and the focus ring goes round the row. */
const COVERS_ROW =
  "after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:rounded-[calc(var(--radius)-1px)] focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-ring";
const CHEVRON = "size-3.5 shrink-0 text-muted-foreground transition-transform duration-150 ease-out motion-reduce:transition-none";
const PHONE_MARK = "absolute top-5 right-5 size-4 text-muted-foreground @3xl:hidden";

const rowsOf = (group: PackageGroup) => (group.kind === "one" ? [group.row] : group.rows);
const editButtonId = (recordId: string) => `edit-record-${recordId}`;

function RecordTable({
  map,
  highlightId,
  searching,
  opened,
  completeOpen,
  onFold,
  onToggleComplete,
  onEdit,
}: {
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

  const recordRow = (row: MapRow, group: SeveralRecords | null) => (
    <RecordRow
      key={row.record.id}
      row={row}
      group={group}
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
    const open = searching || (opened.get(group.packageName) ?? complete);
    return (
      <tbody key={group.packageName} className={cn("block", open && "@3xl:pb-2")}>
        <PackageRow
          group={group}
          open={open}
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
        <tr className={cn(COLUMNS, "h-9 items-center border-b border-border bg-muted")}>
          <th scope="col" className={cn(headClass, "text-left")}>Name</th>
          <th scope="col" className={cn(headClass, "text-left")}>Replacement</th>
          <th scope="col" className={cn(headClass, "text-right")}>Migrated</th>
          <th scope="col" className={cn(headClass, "text-right")}>Uses left</th>
          <th scope="col" className={cn(headClass, "text-right")}>Change</th>
          <td className="@max-6xl:hidden" />
          <th scope="col">{onEdit ? <span className="sr-only">Edit</span> : null}</th>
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

type SeveralRecords = Extract<PackageGroup, { kind: "several" }>;

function PackageRow({ group, open, onFold }: { group: SeveralRecords; open: boolean; onFold: (() => void) | null }) {
  const { packageName, left, replacementPackage } = group;
  const name = <span className="font-mono text-xs font-medium wrap-anywhere">{packageName}</span>;
  const components = countLabel(group.recordCount);
  const usedIn = <UsedIn left={left} href={group.href} name={packageName} />;
  return (
    <tr className={cn(ROW, "py-4 @3xl:py-3", onFold && "transition-colors hover:bg-secondary dark:hover:bg-accent")}>
      <th scope="row" className={cn(FULL_LINE, "text-left font-normal")}>
        {onFold ? (
          <button
            type="button"
            aria-expanded={open}
            aria-label={`Records in ${packageName}`}
            onClick={onFold}
            className={cn(COVERS_ROW, "cursor-pointer text-left")}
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
        <div className={SECOND_LINE}>
          {components} {usedIn}
        </div>
      </th>
      <td className={cn(FULL_LINE, "text-sm @max-3xl:text-muted-foreground")}>
        <span className="@3xl:hidden">{components} </span>
        {replacementPackage ? (
          <>
            <span className="@3xl:hidden">to </span>
            <span className="font-mono text-xs">{replacementPackage}</span>
          </>
        ) : group.retired ? (
          <span className="@max-3xl:lowercase">Retired</span>
        ) : null}
        <span className="@3xl:hidden"> {usedIn}</span>
      </td>
      <Migrated value={left.kind === "count" && left.n > 0 ? group.migrated : null} />
      <UsesLeft left={left} selected={false} />
      <ChangeCell change={left.kind === "count" && left.n > 0 ? group.change : null} since />
      <TrendCell id={`package-${packageName}`} trend={group.trend} />
      <td className="@max-3xl:hidden" />
    </tr>
  );
}

function RecordRow({
  row,
  group,
  highlighted,
  onEdit,
}: {
  row: MapRow;
  /** The package the row sits under, or null for a package's only record. */
  group: SeveralRecords | null;
  highlighted: boolean;
  onEdit: (() => void) | null;
}) {
  const { record, stat, componentCount, nextHop, progress } = row;
  const { disposition } = record;
  const name = rowName(record);
  const left = leftOf(stat);
  const inUse = left.kind === "count" && left.n > 0;
  const nameClass = cn("font-mono text-xs wrap-anywhere", !group && "font-medium");
  const wholePackage = record.grain === "package" ? wholePackageLabel(componentCount) : null;
  const under = wholePackage ?? (group ? null : record.targetPackage);
  const usedIn = <UsedIn left={left} href={recordHref(record, stat)} name={name} />;
  const successor = disposition.kind === "superseded" ? successorLabel(disposition.by) : null;
  const successorPackage = group?.replacementPackage ? null : successor?.packageName;
  return (
    <tr
      id={`record-${record.id}`}
      tabIndex={-1}
      aria-current={highlighted ? "true" : undefined}
      className={cn(
        ROW,
        "group/row focus-panel-row scroll-mt-24 py-4 transition-colors duration-150 ease-out motion-reduce:transition-none",
        group ? "@max-3xl:ml-4 @max-3xl:border-t @3xl:py-2" : "@3xl:py-3",
        highlighted
          ? "selected shadow-[inset_0_1px_0_var(--selected-edge),inset_0_-1px_0_var(--selected-edge)]"
          : stat?.trackingId && "hover:bg-secondary dark:hover:bg-accent",
      )}
    >
      <th scope="row" className={cn(FULL_LINE, "text-left font-normal", group && "@3xl:pl-5")}>
        {stat?.trackingId ? (
          <Link href={derivedChartHref(stat.trackingId, ALL_REPOS)} className={cn(nameClass, COVERS_ROW)}>
            {name}
            <span className="sr-only">, trend</span>
            <ChevronRight aria-hidden className={PHONE_MARK} />
          </Link>
        ) : (
          <span className={nameClass}>{name}</span>
        )}
        <div className={SECOND_LINE}>
          {under} {usedIn}
        </div>
      </th>
      <td className={cn(FULL_LINE, "text-sm @max-3xl:text-muted-foreground")}>
        {successor ? (
          <>
            <span className="@3xl:hidden">
              {wholePackage ? "Whole package " : under ? `from ${under} ` : null}to{" "}
            </span>
            <span className="font-mono text-xs wrap-anywhere">{successor.name}</span>
            {successorPackage ? (
              <span className="text-xs text-muted-foreground @3xl:mt-0.5 @3xl:block">
                <span className="@3xl:hidden"> · </span>
                {successorPackage}
              </span>
            ) : null}
          </>
        ) : (
          <>
            {group?.retired ? <span className="@3xl:sr-only">Retired</span> : "Retired"}
            {under ? <span className="@3xl:hidden">{wholePackage ? ", whole package" : ` from ${under}`}</span> : null}
          </>
        )}
        <span className="@3xl:hidden"> {usedIn}</span>
        {disposition.kind === "retired" ? (
          <span className="mt-0.5 line-clamp-2 text-xs text-muted-foreground wrap-anywhere group-focus-within/row:line-clamp-none group-hover/row:line-clamp-none [@media(hover:none)]:line-clamp-none">
            {disposition.reason}
          </span>
        ) : null}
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
      <Migrated value={inUse ? (progress?.migrated ?? null) : null} />
      <UsesLeft left={left} selected={highlighted} />
      <ChangeCell change={inUse ? (progress?.change ?? null) : null} since={group === null || group.change === null} />
      <TrendCell id={record.id} trend={group === null && progress ? progress.trend : []} />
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
    </tr>
  );
}

const ALL_REPOS = { kind: "all" } as const;
const WARN_TEXT_SELECTED = "text-[color-mix(in_oklab,var(--status-warn-text)_85%,var(--foreground))]";

function Migrated({ value }: { value: number | null }) {
  return (
    <td className={cn(FIGURE, "@max-3xl:order-2", value === null && "@max-3xl:hidden")}>
      {value === null ? null : (
        <>
          {formatPct(value)}
          <span className="text-muted-foreground @3xl:hidden"> migrated</span>
        </>
      )}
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

/** How the uses left have changed. In columns, `since` names the day the change counts from. */
function ChangeCell({ change, since }: { change: RowChange; since: boolean }) {
  const read = change !== null && change.delta !== null ? change : null;
  const reposAdded = read ? formatReposAdded(read.reposAdded) : null;
  return (
    <td className={cn(FIGURE, "@max-3xl:order-3", read === null && "@max-3xl:hidden")}>
      {read ? (
        <>
          <Delta delta={read.delta} />
          {since ? <div className={SECOND_LINE}>since {formatShortDay(read.since)}</div> : null}
          {reposAdded ? <div className={SECOND_LINE}>{reposAdded}</div> : null}
        </>
      ) : null}
    </td>
  );
}

function TrendCell({ id, trend }: { id: string; trend: CohortSeries[] }) {
  return (
    <td className="self-center @max-6xl:hidden">
      {trend.length > 0 ? (
        <DashboardSparkline
          uid={id}
          config={{ scope: ALL_REPOS, cohorts: [], chartType: "trend", metric: "count" }}
          view={{ kind: "series", series: trend, coverage: { total: 0, repoIds: [], points: [] } }}
        />
      ) : null}
    </td>
  );
}

/** "in acme/web" or "in 2 repos", the repos linked to where it's used. Nothing when no repo has any left. */
function UsedIn({ left, href, name }: { left: Left; href: string | null; name: string }) {
  if (left.kind !== "count" || left.repos.length === 0) return null;
  const [repo] = left.repos;
  const where =
    left.repos.length === 1 && repo ? (
      <span className="font-mono text-xs wrap-anywhere"><SlashBreaks text={repo} /></span>
    ) : (
      `${left.repos.length.toLocaleString()} repos`
    );
  return (
    <>
      in{" "}
      {href ? (
        <Link href={href} className="relative z-10 rounded-sm underline-offset-4 hover:text-foreground hover:underline focus-visible:underline">
          {where}
          <span className="sr-only">, where {name} is used</span>
        </Link>
      ) : (
        where
      )}
    </>
  );
}

// ---------------------------------------------------------------------------
// Add / Edit dialog
// ---------------------------------------------------------------------------

/** What the reach line under Source says for a whole-package record. */
function reachLine(packageName: string, components: number): string {
  if (components === 0) return `Marks every component in ${packageName} as deprecated.`;
  if (components === 1) return `Marks the only component in ${packageName} as deprecated.`;
  return `Marks all ${components.toLocaleString()} components in ${packageName} as deprecated.`;
}

/** A record Create added, as the list of this dialog's records shows it. `n` counts from 1. */
type Added = { n: number; name: string; packageName: string | null; by: { name: string; packageName: string | null } | null };

function addedOf(f: FormState, n: number): Added {
  const component = f.grain === "component" && f.targetExport !== "";
  return {
    n,
    name: component ? f.targetExport : f.targetPackage,
    packageName: component ? f.targetPackage : null,
    by:
      f.dispositionKind === "superseded"
        ? successorLabel({ packageName: f.supersededByPackage, exportName: f.supersededByExport || undefined })
        : null,
  };
}

/** The fields someone fills in. A new record's choice of what teams do isn't worth asking about on its own; an edited record's is. */
const FILLED_FIELDS = ["targetPackage", "targetExport", "supersededByPackage", "supersededByExport", "retiredReason"] as const;

function unsaved(form: FormState, baseline: FormState): boolean {
  return (
    FILLED_FIELDS.some((field) => form[field] !== baseline[field]) ||
    (form.id !== undefined && form.dispositionKind !== baseline.dispositionKind)
  );
}

const KEEP_EDITING = "Keep editing";
const DISCARD = "Discard";

/** Holds a footer button's place at the width of the widest label it shows, so the discard prompt moves nothing under the pointer. */
function ButtonSlot({ labels, children }: { labels: string[]; children: React.ReactNode }) {
  return (
    <span className="grid *:col-start-1 *:row-start-1">
      {labels.map((label) => (
        <span key={label} aria-hidden className={cn(buttonVariants({ size: "sm" }), "invisible")}>
          {label}
        </span>
      ))}
      {children}
    </span>
  );
}

/** A row in a search for a record's source or replacement: picks it, or with a refusal, shows why it can't and does nothing. */
function PickRow({ refusal, onPick, slot }: { refusal: string | null; onPick: () => void; slot: RowSlot }) {
  return (
    <button
      type="button"
      aria-disabled={refusal !== null || undefined}
      onClick={refusal === null ? onPick : undefined}
      className={cn(
        "focus-panel-row flex min-h-8 min-w-0 flex-1 items-center gap-2.5 px-2.5 py-1.5 text-start text-xs",
        refusal === null ? "cursor-pointer" : "cursor-default text-muted-foreground",
        slot.className,
      )}
    >
      <span aria-hidden className="flex w-3.5 shrink-0 justify-center">
        {slot.icon}
      </span>
      {refusal === null ? (
        slot.children
      ) : (
        <span className="grid min-w-0 flex-1 gap-px">
          {slot.children}
          <span className="font-sans">{refusal}</span>
        </span>
      )}
    </button>
  );
}

/** A search for a record's source or replacement, listed in the dialog under its field. */
function TargetSearch({
  id,
  search,
  placeholder,
  emptyText,
  listBeforeTyping,
  pinnedClassName,
  error,
  onPick,
}: {
  id: string;
  search: (query: string, packageName: string | null) => GroupedResult<IdentityPick>;
  placeholder: string;
  emptyText: string;
  /** False hides the list until something is typed. */
  listBeforeTyping?: boolean;
  /** The background the search box keeps while it stays at the top of the dialog's scrolling body. */
  pinnedClassName: string;
  /** The id of the field's error, while it shows one. */
  error: string | undefined;
  onPick: (pick: IdentityPick) => void;
}) {
  return (
    <GroupedSearch
      inputId={id}
      placeholder={placeholder}
      describedBy={error}
      invalid={error !== undefined}
      search={search}
      emptyText={emptyText}
      listBeforeTyping={listBeforeTyping}
      listClassName="overflow-y-visible"
      searchClassName={cn("sticky -top-5 z-10 -mb-3 pb-3", pinnedClassName)}
      renderPackage={(group, slot) => <PickRow refusal={group.refusal} onPick={() => onPick({ packageName: group.packageName })} slot={slot} />}
      renderComponent={(row, slot) => <PickRow refusal={row.refusal} onPick={() => onPick(row.pick)} slot={slot} />}
    />
  );
}

/** The picked package or component, with Change to search again. */
function PickCard({
  labelId,
  changeId,
  pick,
  components,
  onChange,
}: {
  /** The id of the field's label, which names the card. */
  labelId: string;
  changeId?: string | undefined;
  pick: IdentityPick;
  /** For a whole package, how many of its components were scanned. */
  components: number | null;
  onChange: () => void;
}) {
  const name = pick.exportName ?? pick.packageName;
  const Icon = pick.exportName ? ComponentIcon : PackageIcon;
  return (
    <fieldset aria-labelledby={labelId} className="flex min-w-0 items-center gap-3 rounded-lg border bg-muted py-2.5 pr-2.5 pl-3">
      <span aria-hidden className="flex size-8 shrink-0 items-center justify-center rounded-md bg-accent text-muted-foreground">
        <Icon strokeWidth={1.5} className="size-4" />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span title={name} className="truncate font-mono text-sm">
          {name}
        </span>
        {pick.exportName ? (
          <span className="flex min-w-0 text-xs text-muted-foreground">
            <span title={pick.packageName} className="truncate font-mono">
              {pick.packageName}
            </span>
            <span className="shrink-0 whitespace-pre"> · Component</span>
          </span>
        ) : (
          <span className="truncate text-xs text-muted-foreground">{wholePackageLabel(components)}</span>
        )}
      </span>
      <Button id={changeId} variant="outline" size="sm" onClick={onChange}>
        Change
      </Button>
    </fieldset>
  );
}

function RecordDialog({
  open,
  record,
  byline,
  sources,
  emptyText,
  records,
  finalFocus,
  onClose,
  onDeleted,
  onSaved,
  onJumpToRecord,
  onClosed,
}: {
  open: boolean;
  /** The record to edit, or none for a new record. */
  record: GovernanceRecord | undefined;
  /** Who added and last changed the record being edited. */
  byline: string | null;
  sources: GovernanceTarget[];
  /** What the pickers say when `sources` is empty. */
  emptyText: string;
  records: GovernanceRecord[];
  /** Where focus goes once the dialog has closed. */
  finalFocus: () => HTMLElement | boolean;
  /** Closes without saving anything more. */
  onClose: () => void;
  onDeleted: () => void;
  /** An edit was saved; the dialog closes. */
  onSaved: (id: string) => void;
  onJumpToRecord: (id: string) => void;
  /** The dialog has finished closing. */
  onClosed: () => void;
}) {
  const isEdit = record !== undefined;
  const [form, setForm] = useState<FormState>(() => (record ? recordToForm(record) : emptyForm()));
  /** The form as it opened, or as Create last cleared it. Closing asks first when the form differs. */
  const [baseline, setBaseline] = useState(form);
  const [error, setError] = useState<string | null>(null);
  const [conflictId, setConflictId] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [confirmingDiscard, setConfirmingDiscard] = useState(false);
  const [added, setAdded] = useState<Added[]>([]);
  const [addedShown, setAddedShown] = useState(false);
  const [pending, startTransition] = useTransition();
  /** The element to focus once it's on the page. */
  const focusNext = useRef<(() => HTMLElement | null) | null>(null);
  /** What had focus when the discard prompt opened, for Keep editing to return to. */
  const focusBeforePrompt = useRef<HTMLElement | null>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const keepEditingRef = useRef<HTMLButtonElement>(null);
  const deleteRef = useRef<HTMLButtonElement>(null);
  const addedListRef = useRef<HTMLUListElement>(null);
  const addedId = useId();
  const promptId = useId();
  const dirty = unsaved(form, baseline);
  const counts = useMemo(() => componentCounts(sources), [sources]);
  const last = added.at(-1);

  useEffect(() => {
    const element = focusNext.current?.();
    if (!element) return;
    focusNext.current = null;
    element.focus();
  });

  // The newest record is at the bottom of the list, next to the line that names it.
  useEffect(() => {
    const list = addedListRef.current;
    if (addedShown && list) list.scrollTop = list.scrollHeight;
  }, [addedShown]);

  function patch(update: Partial<FormState>) {
    setForm((prev) => ({ ...prev, ...update }));
  }

  // The pick sets the grain: a package pick makes a package-grain record, an
  // export pick a component-grain one.
  function handleSourcePick(pick: IdentityPick) {
    patch({
      grain: pick.exportName ? "component" : "package",
      targetPackage: pick.packageName,
      targetExport: pick.exportName ?? "",
    });
    setFieldErrors((e) => ({ ...e, source: undefined }));
    focusNext.current = () => document.querySelector<HTMLInputElement>('input[name="gov-disposition"]:checked');
  }

  /** Clears the source and goes back to its search, keeping the other answers. */
  function changeSource() {
    patch({ targetPackage: "", targetExport: "" });
    focusNext.current = () => document.getElementById("gov-source");
  }

  function handleReplacementPick(pick: IdentityPick) {
    patch({ supersededByPackage: pick.packageName, supersededByExport: pick.exportName ?? "" });
    setFieldErrors((e) => ({ ...e, supersededBy: undefined }));
    focusNext.current = () => document.getElementById("gov-by-change");
  }

  /** Clears the replacement and goes back to its search, keeping the other answers. */
  function changeReplacement() {
    patch({ supersededByPackage: "", supersededByExport: "" });
    focusNext.current = () => document.getElementById("gov-by");
  }

  function askToDiscard() {
    focusBeforePrompt.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setConfirmingDiscard(true);
    setConfirmingDelete(false);
    setAddedShown(false);
    focusNext.current = () => keepEditingRef.current;
  }

  function keepEditing() {
    const back = focusBeforePrompt.current;
    focusBeforePrompt.current = null;
    setConfirmingDiscard(false);
    focusNext.current = () => (back?.isConnected && back !== document.body ? back : cancelRef.current);
  }

  /** Closes, unless a field used the Esc press or the form has unsaved changes, which asks first. */
  function requestClose(details?: DialogPrimitive.Root.ChangeEventDetails) {
    const escPress = details?.reason === "escape-key";
    if (escPress && details.event.defaultPrevented) {
      details.cancel();
      return;
    }
    if (escPress && confirmingDiscard) {
      details.cancel();
      keepEditing();
      return;
    }
    if (pending || dirty) {
      details?.cancel();
      if (!pending) askToDiscard();
      return;
    }
    onClose();
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    if (pending || confirmingDiscard) return;
    const errors = validateForm(form);
    flushSync(() => setFieldErrors(errors));
    if (Object.keys(errors).length > 0) {
      e.currentTarget.querySelector('[role="alert"]')?.scrollIntoView({ block: "nearest", behavior: "instant" });
      return;
    }
    setError(null);
    setConflictId(null);
    startTransition(async () => {
      const res = await saveGovernance(formToInput(form));
      if (res.ok) {
        if (isEdit) {
          onSaved(res.id);
          return;
        }
        const next = { ...emptyForm(), dispositionKind: form.dispositionKind };
        setAdded((prev) => [...prev, addedOf(form, prev.length + 1)]);
        setForm(next);
        setBaseline(next);
        focusNext.current = () => document.getElementById("gov-source");
        return;
      }
      setError(actionErrorMessage(res.error, "save this record", "Couldn't save the record. Try again."));
      const c = res.conflict;
      setConflictId(
        c?.kind === "target_governed" || c?.kind === "package_grain_overlap" ? c.existingId : null,
      );
    });
  }

  function remove() {
    const id = form.id;
    if (!id) return;
    setError(null);
    setConflictId(null);
    startTransition(async () => {
      const res = await deleteGovernance(id);
      if (res.ok) onDeleted();
      else setError(actionErrorMessage(res.error, "delete this record", "Couldn't delete the record. Try again."));
    });
  }

  const sourcePick = useMemo<IdentityPick | null>(
    () =>
      form.targetPackage
        ? {
            packageName: form.targetPackage,
            ...(form.grain === "component" && form.targetExport ? { exportName: form.targetExport } : {}),
          }
        : null,
    [form.grain, form.targetPackage, form.targetExport],
  );

  const supersededByPick = useMemo<IdentityPick | null>(
    () =>
      form.supersededByPackage
        ? {
            packageName: form.supersededByPackage,
            ...(form.supersededByExport ? { exportName: form.supersededByExport } : {}),
          }
        : null,
    [form.supersededByPackage, form.supersededByExport],
  );

  const searchSources = useCallback(
    (query: string, scope: string | null) => searchTargets({ mode: "source", sources, query, scope, records, editingId: form.id }),
    [sources, records, form.id],
  );
  const similarTo = form.grain === "component" ? form.targetExport || null : null;
  const searchReplacements = useCallback(
    (query: string, scope: string | null) =>
      searchTargets({ mode: "successor", sources, query, scope, records, exclude: sourcePick, similarTo }),
    [sources, records, sourcePick, similarTo],
  );

  // A new record starts at its source; an edit at the field of what teams do instead.
  const firstField = !isEdit
    ? "gov-source"
    : form.dispositionKind === "retired"
      ? "gov-reason"
      : supersededByPick
        ? "gov-by-change"
        : "gov-by";

  const replacementField = (
    <div className="flex min-w-0 flex-col gap-1.5">
      {supersededByPick ? (
        <>
          <span id="gov-by-label" className="text-xs text-muted-foreground">
            Replacement
          </span>
          <PickCard
            labelId="gov-by-label"
            changeId="gov-by-change"
            pick={supersededByPick}
            components={counts.get(supersededByPick.packageName) ?? null}
            onChange={changeReplacement}
          />
        </>
      ) : (
        <>
          <label id="gov-by-label" htmlFor="gov-by" className="text-xs text-muted-foreground">
            Replacement
          </label>
          <FieldError id="gov-by-error" message={fieldErrors.supersededBy} />
          <TargetSearch
            id="gov-by"
            search={searchReplacements}
            placeholder="Search for a replacement…"
            emptyText={emptyText}
            listBeforeTyping={false}
            pinnedClassName="bg-(--selected)"
            error={fieldErrors.supersededBy ? "gov-by-error" : undefined}
            onPick={handleReplacementPick}
          />
        </>
      )}
    </div>
  );

  const reasonField = (
    <div className="flex min-w-0 flex-col gap-1.5">
      <label htmlFor="gov-reason" className="text-xs text-muted-foreground">
        Reason
      </label>
      <Input
        id="gov-reason"
        value={form.retiredReason}
        onChange={(e) => {
          patch({ retiredReason: e.target.value });
          setFieldErrors((err) => ({ ...err, reason: undefined }));
        }}
        aria-describedby={fieldErrors.reason ? "gov-reason-error gov-reason-hint" : "gov-reason-hint"}
        aria-invalid={fieldErrors.reason ? true : undefined}
      />
      <FieldError id="gov-reason-error" message={fieldErrors.reason} />
      <p id="gov-reason-hint" className="text-xs text-muted-foreground">
        Shown on the record.
      </p>
    </div>
  );

  return (
    <Dialog
      open={open}
      onOpenChange={(next, details) => {
        if (!next) requestClose(details);
      }}
      onOpenChangeComplete={(next) => {
        if (!next) onClosed();
      }}
      disablePointerDismissal
    >
      <DialogContent
        initialFocus={() => document.getElementById(firstField)}
        finalFocus={finalFocus}
        className="top-(--dialog-top) flex max-h-[calc(100dvh-2*var(--dialog-top))] max-w-160 translate-y-0 flex-col p-0 [--dialog-top:clamp(1rem,8dvh,4.5rem)]"
      >
        <div className="flex items-start justify-between gap-4 px-6 pt-6">
          <div className="min-w-0 space-y-1.5">
            <DialogTitle>{isEdit ? "Edit record" : "New record"}</DialogTitle>
            <DialogDescription>{isEdit ? byline : "Its uses show as deprecated in every repo."}</DialogDescription>
          </div>
          <DialogClose
            render={
              <Button variant="ghost" size="icon-sm" aria-label="Close" className="-mt-1 -mr-2 text-muted-foreground hover:text-foreground" />
            }
          >
            <X strokeWidth={1.5} />
          </DialogClose>
        </div>

        <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
          <div className="min-h-0 flex-1 scroll-pt-16 space-y-5 overflow-y-auto overscroll-contain px-6 pt-5 pb-6">
            {/* Source: the pick decides the grain */}
            <div className="flex flex-col gap-2">
              {sourcePick ? (
                <>
                  <span id="gov-source-label" className="text-label text-muted-foreground">
                    Package or component
                  </span>
                  <PickCard
                    labelId="gov-source-label"
                    pick={sourcePick}
                    components={counts.get(sourcePick.packageName) ?? null}
                    onChange={changeSource}
                  />
                </>
              ) : (
                <>
                  <label id="gov-source-label" htmlFor="gov-source" className="text-label text-muted-foreground">
                    Package or component
                  </label>
                  <FieldError id="gov-source-error" message={fieldErrors.source} />
                  <TargetSearch
                    id="gov-source"
                    search={searchSources}
                    placeholder="Search packages and components…"
                    emptyText={emptyText}
                    pinnedClassName="bg-popover"
                    error={fieldErrors.source ? "gov-source-error" : undefined}
                    onPick={handleSourcePick}
                  />
                </>
              )}
              {form.grain === "package" && form.targetPackage ? (
                <p className="text-xs text-muted-foreground">
                  {reachLine(form.targetPackage, counts.get(form.targetPackage) ?? 0)}
                </p>
              ) : null}
            </div>

            {sourcePick ? (
              <fieldset className="min-w-0">
                <legend className="mb-2 text-label text-muted-foreground">What should teams do instead?</legend>
                <div className="divide-y overflow-clip rounded-lg border">
                  {DISPOSITION_KINDS.map((kind) => {
                    const checked = form.dispositionKind === kind;
                    return (
                      <div key={kind} className={cn("first:rounded-t-[calc(var(--radius)-1px)] last:rounded-b-[calc(var(--radius)-1px)]", checked && "selected shadow-[inset_0_0_0_1px_var(--selected-edge)]")}>
                        <label className="relative flex cursor-pointer items-start gap-3 p-3.5">
                          <input
                            type="radio"
                            name="gov-disposition"
                            value={kind}
                            checked={checked}
                            onChange={() => patch({ dispositionKind: kind })}
                            aria-labelledby={`gov-kind-${kind}`}
                            aria-describedby={`gov-kind-${kind}-hint`}
                            className="peer sr-only"
                          />
                          <span
                            aria-hidden
                            className={cn(
                              "mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full border-[1.5px] peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ring",
                              checked ? "border-foreground" : "border-control",
                            )}
                          >
                            {checked ? <span className="size-2 rounded-full bg-foreground" /> : null}
                          </span>
                          <span className="flex min-w-0 flex-col gap-0.5">
                            <span id={`gov-kind-${kind}`} className="text-sm font-medium">
                              {KIND_CHOICE[kind].label}
                            </span>
                            <span id={`gov-kind-${kind}-hint`} className="text-xs text-muted-foreground">
                              {KIND_CHOICE[kind].description}
                            </span>
                          </span>
                        </label>
                        {checked ? (
                          <div className="pr-3.5 pb-4 pl-10.5">{kind === "superseded" ? replacementField : reasonField}</div>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              </fieldset>
            ) : null}

            {/* Server errors only; field errors render next to their fields. */}
            {error && (
              <div role="alert" className="space-y-1 text-xs text-destructive">
                <p>{error}</p>
                {conflictId ? (
                  <a
                    href={`#record-${conflictId}`}
                    onClick={(e) => {
                      e.preventDefault();
                      onJumpToRecord(conflictId);
                    }}
                    className="inline-block rounded-sm underline underline-offset-4"
                  >
                    Go to the existing record
                  </a>
                ) : null}
              </div>
            )}
          </div>

          <div className="relative flex flex-wrap items-center gap-3 border-t px-6 py-3">
            {added.length > 0 ? (
              <ul
                ref={addedListRef}
                id={addedId}
                aria-label="Added in this session"
                hidden={!addedShown || confirmingDiscard}
                className="absolute inset-x-0 bottom-full max-h-34 space-y-0.5 overflow-y-auto border-t bg-popover px-6 py-2"
              >
                {added.map((a) => (
                  <li key={a.n} className="flex min-h-7 items-center gap-2 text-xs text-muted-foreground">
                    <CircleCheck aria-hidden strokeWidth={1.5} className="size-3.5 shrink-0 text-status-ok" />
                    <span className="min-w-0 truncate">
                      <span className="font-mono text-foreground">{a.name}</span>
                      {a.packageName ? <span className="font-mono">{` ${a.packageName}`}</span> : null}
                      {a.by ? (
                        <>
                          {" → "}
                          <span className="font-mono text-foreground">{a.by.name}</span>
                          {a.by.packageName ? <span className="font-mono">{` ${a.by.packageName}`}</span> : null}
                        </>
                      ) : (
                        " · Retired"
                      )}
                    </span>
                  </li>
                ))}
              </ul>
            ) : null}

            <div className="flex min-h-7 min-w-0 flex-1 items-center gap-2">
              {confirmingDiscard ? (
                <p id={promptId} className="text-xs font-medium">
                  {isEdit ? "Discard changes?" : "Discard this record?"}
                </p>
              ) : isEdit ? (
                <>
                  {confirmingDelete ? (
                    <span id="gov-delete-prompt" className="text-xs">
                      Delete this record?
                    </span>
                  ) : null}
                  <Button
                    ref={deleteRef}
                    variant={confirmingDelete ? "destructive" : "ghost"}
                    size="sm"
                    onClick={confirmingDelete ? remove : () => setConfirmingDelete(true)}
                    disabled={pending}
                    aria-describedby={confirmingDelete ? "gov-delete-prompt" : undefined}
                    className={confirmingDelete ? undefined : "-ml-2.5 text-muted-foreground hover:text-destructive"}
                  >
                    {confirmingDelete ? null : <Trash2 />}
                    Delete
                  </Button>
                  {confirmingDelete ? (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setConfirmingDelete(false);
                        deleteRef.current?.focus();
                      }}
                      disabled={pending}
                    >
                      Cancel
                    </Button>
                  ) : null}
                </>
              ) : (
                <>
                  <output className="flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
                    {last ? (
                      <>
                        <CircleCheck aria-hidden strokeWidth={1.5} className="size-3.5 shrink-0 text-status-ok" />
                        <span className="min-w-0 truncate">
                          <span className="text-foreground">{`${added.length} added`}</span>
                          {" · last "}
                          <span className="font-mono text-foreground">{last.name}</span>
                        </span>
                      </>
                    ) : null}
                  </output>
                  {added.length > 0 ? (
                    <Button
                      variant="outline"
                      size="xs"
                      aria-expanded={addedShown}
                      aria-controls={addedId}
                      onClick={() => setAddedShown((shown) => !shown)}
                    >
                      {addedShown ? "Hide" : "Show"}
                      {addedShown ? <ChevronDown aria-hidden /> : <ChevronUp aria-hidden />}
                    </Button>
                  ) : null}
                </>
              )}
            </div>

            <div className="ml-auto flex items-center gap-2">
              <ButtonSlot labels={[KEEP_EDITING]}>
                {confirmingDiscard ? (
                  <Button ref={keepEditingRef} variant="ghost" size="sm" onClick={keepEditing} aria-describedby={promptId}>
                    {KEEP_EDITING}
                  </Button>
                ) : (
                  <Button
                    ref={cancelRef}
                    variant="ghost"
                    size="sm"
                    onClick={() => requestClose()}
                    disabled={pending}
                    className="justify-self-end"
                  >
                    {added.length > 0 ? "Done" : "Cancel"}
                  </Button>
                )}
              </ButtonSlot>
              <ButtonSlot labels={[isEdit ? "Save" : "Create record", DISCARD]}>
                {confirmingDiscard ? (
                  <Button variant="destructive" size="sm" onClick={onClose}>
                    {DISCARD}
                  </Button>
                ) : (
                  <Button type="submit" size="sm" disabled={pending}>
                    {isEdit ? "Save" : "Create record"}
                  </Button>
                )}
              </ButtonSlot>
            </div>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
