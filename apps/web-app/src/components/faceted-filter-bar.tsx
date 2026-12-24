"use client";

import { useLayoutEffect, useRef, useState } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronDown, ChevronRight, ListFilter, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { SearchInput } from "@/components/ui/search-input";
import { StatusFilterChip } from "@/components/status-filter-chip";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { paletteToken } from "@/lib/chart-palette";
import { cn } from "@/lib/utils";

export type FacetValue = { value: string; label?: string; description?: string; count: number; color?: string };

/** A facet whose picker is a list of values to tick. */
export type ListFacet = {
  key: string;
  label: string;
  /** Each value with its count under the other filters. */
  values: FacetValue[];
  selected: readonly string[];
  onSelect: (selected: string[]) => void;
  /** Ticking a value replaces the selection instead of adding to it. */
  single?: boolean;
  mono?: boolean;
  /** The list's search box placeholder; the box shows past eight values. */
  searchPlaceholder?: string;
  /** Shown when the facet has no values at all, as distinct from none left under the other filters. */
  empty?: React.ReactNode;
  /** One value narrows nothing, so the facet leaves the menu while the other
   *  filters leave it one value. A selection keeps it, so it can be unticked. */
  dropsWithOneValue?: boolean;
};

/** A facet with its own picker. */
export type CustomFacet = { key: string; label: string; picker: React.ReactNode; active: number };

export type Facet = ListFacet | CustomFacet;

export type FilterPill = {
  key: string;
  field: string;
  value: string;
  mono?: boolean;
  color?: string | undefined;
  onRemove: () => void;
};

/** A status the bar toggles outside the Filters menu. */
export type StatusToggle = Omit<React.ComponentProps<typeof StatusFilterChip>, "quiet" | "name" | "className"> & { key: string };

const isList = (f: Facet): f is ListFacet => "values" in f;
const activeCount = (f: Facet): number => (isList(f) ? f.selected.length : f.active);

/**
 * The faceted filter bar the repo page and the Packages page share, on one
 * row: name filter, the Filters menu, the statuses that are on, then at the
 * row's end the count line, the statuses that are off and the view's controls.
 * Every other active filter gets a pill below. Each page supplies its facets
 * and pills; the name filter's own pill is added here.
 */
export function FacetedFilterBar({
  search,
  statuses,
  facets,
  count,
  pills,
  onClearAll,
  sort,
  actions,
  flush = false,
  inBar = false,
}: {
  search: { value: string; onChange: (text: string) => void; label: string; placeholder: string };
  statuses: StatusToggle[];
  facets: Facet[];
  /** Nothing leaves the line out. */
  count?: React.ReactNode;
  pills: FilterPill[];
  onClearAll: () => void;
  /** The sort control for when the table's headings are hidden; it sits beside Filters. */
  sort?: React.ReactNode;
  /** Controls at the row's end that act on the view rather than filter it. */
  actions?: React.ReactNode;
  /** For a bar that sits straight on the page, above a `flush` table. */
  flush?: boolean;
  /** For a bar shown in a `ContextBar`: from `xl` its controls share that row, and its pills take one of their own. */
  inBar?: boolean;
}) {
  const allPills: FilterPill[] = search.value.trim()
    ? [{ key: "text", field: "name", value: search.value.trim(), mono: true, onRemove: () => search.onChange("") }, ...pills]
    : pills;

  // Pressing a status moves its button between the two ends of the row, so
  // focus is put back on it.
  const row = useRef<HTMLDivElement>(null);
  const moved = useRef<{ key: string; active: boolean } | null>(null);
  useLayoutEffect(() => {
    const from = moved.current;
    if (from === null) return;
    const status = statuses.find((s) => s.key === from.key);
    if (status?.active === from.active) return;
    moved.current = null;
    row.current?.querySelector<HTMLElement>(`[data-status="${from.key}"]`)?.focus({ preventScroll: true });
  });
  const statusButton = ({ key, onToggle, ...status }: StatusToggle) => (
    <StatusFilterChip
      key={key}
      {...status}
      quiet
      name={key}
      onToggle={() => {
        moved.current = { key, active: status.active };
        onToggle();
      }}
    />
  );
  const off = statuses.filter((s) => !s.active);

  // Below sm the count takes its own line. It ends the pills row while pills
  // show, and the controls row otherwise.
  const countLine = count ? (
    <span className="shrink-0 basis-full text-xs text-muted-foreground tabular-nums sm:ms-auto sm:basis-auto">{count}</span>
  ) : null;

  return (
    <div className={inBar ? "contents" : cn("flex flex-col gap-2", !flush && "border-b px-3 py-2.5")}>
      {/* Wraps on a phone: the statuses that are off take their own line. */}
      <div ref={row} className={cn("flex flex-wrap items-center gap-2", inBar && "min-w-0 grow basis-full max-xl:order-2 max-xl:pb-2 xl:basis-121 xl:max-[90rem]:group-has-[nav>:nth-child(4)]/bar:order-2 xl:max-[90rem]:group-has-[nav>:nth-child(4)]/bar:basis-full xl:max-[90rem]:group-has-[nav>:nth-child(4)]/bar:pb-2")}>
        <SearchInput
          aria-label={search.label}
          icon={ListFilter}
          value={search.value}
          onValueChange={search.onChange}
          placeholder={search.placeholder}
          className={cn("min-w-28 grow basis-0 sm:min-w-48", inBar ? "sm:max-w-80 xl:min-w-28 xl:max-w-60" : flush ? "sm:max-w-80" : "sm:max-w-xs xl:max-w-md")}
        />

        {sort}

        <FilterMenu facets={facets} />

        {statuses.filter((s) => s.active).map(statusButton)}

        {(allPills.length === 0 && countLine) || off.length > 0 || actions ? (
          <div className={cn("ms-auto flex flex-wrap items-center justify-end gap-x-2 gap-y-1 max-sm:-mx-2.5 max-sm:justify-between", ((allPills.length === 0 && countLine) || off.length > 0) && "max-sm:w-full max-sm:grow")}>
            {allPills.length === 0 ? countLine : null}
            {off.map(statusButton)}
            {actions}
          </div>
        ) : null}
      </div>

      {allPills.length > 0 ? (
        <div className={cn("flex flex-wrap items-center gap-1.5", inBar && "order-3 basis-full pb-2")}>
          {allPills.map((p) => (
            <Pill key={p.key} label={`Remove ${p.field} ${p.value}`} onRemove={p.onRemove}>
              {p.color ? <span aria-hidden className="size-1.5 shrink-0 rounded-full" style={{ backgroundColor: paletteToken(p.color) }} /> : null}
              <span className="text-muted-foreground">{p.field}</span>
              <span className={cn("font-medium", p.mono && "font-mono")}>{p.value}</span>
            </Pill>
          ))}
          <Button variant="ghost" size="xs" onClick={onClearAll} className="ms-1 text-muted-foreground">
            Clear all
          </Button>
          {countLine}
        </div>
      ) : null}
    </div>
  );
}

/** The Tag facet, the same on every page that filters by library tag. */
export function tagFacet(
  tags: { value: string; color: string; count: number }[],
  selected: readonly string[],
  onSelect: (selected: string[]) => void,
  canEdit: boolean,
): ListFacet {
  return {
    key: "tag",
    label: "Tag",
    values: tags.map((t) => ({ value: t.value, count: t.count, color: t.color })),
    selected,
    onSelect,
    searchPlaceholder: "Search tags…",
    empty: canEdit ? (
      <>
        No library tags yet.{" "}
        <Link href="/packages?tab=tags" className="text-foreground underline-offset-4 hover:underline">
          Add a tag
        </Link>
      </>
    ) : (
      "No library tags yet."
    ),
  };
}

/** A pill for each selected tag, with the tag's colour. */
export function tagPills(
  tags: { value: string; color: string }[],
  selected: readonly string[],
  onSelect: (selected: string[]) => void,
): FilterPill[] {
  return selected.map((t) => ({
    key: `tag:${t}`,
    field: "tag",
    value: t,
    color: tags.find((o) => o.value === t)?.color,
    onRemove: () => onSelect(selected.filter((x) => x !== t)),
  }));
}

// --- Filter popover menu ------------------------------------------------------

function FilterMenu({ facets }: { facets: Facet[] }) {
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<string | null>(null);
  const menu = facets.filter(
    (f) => !isList(f) || !f.dropsWithOneValue || f.values.filter((v) => v.count > 0).length > 1 || f.selected.length > 0,
  );
  // Counts only the facets in the menu, so the badge never claims a filter the
  // menu doesn't show.
  const count = menu.reduce((n, f) => n + activeCount(f), 0);
  const current = facets.find((f) => f.key === view);

  return (
    <Popover
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (!o) setView(null);
      }}
    >
      <PopoverTrigger
        render={
          <Button variant="outline" className="shrink-0 font-normal">
            Filters
            {count > 0 ? (
              <span className="ms-0.5 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-accent px-1 text-xs font-semibold tabular-nums text-foreground">
                {count.toLocaleString()}
              </span>
            ) : null}
            <ChevronDown aria-hidden className="text-muted-foreground" />
          </Button>
        }
      />
      <PopoverContent align="end" className="w-64 gap-0 p-0">
        {current === undefined ? (
          <ul className="flex flex-col py-1">
            {menu.map((f) => {
              const n = activeCount(f);
              return (
                <li key={f.key}>
                  <button
                    type="button"
                    onClick={() => setView(f.key)}
                    className="flex w-full items-center justify-between gap-2 px-3 py-1.5 text-start text-sm transition-colors hover:bg-muted"
                  >
                    <span>{f.label}</span>
                    <span className="flex items-center gap-1 text-muted-foreground">
                      {n > 0 ? <span className="text-xs tabular-nums text-foreground">{n}</span> : null}
                      <ChevronRight className="size-3.5" />
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        ) : (
          <div className="flex flex-col">
            <div className="flex items-center gap-1.5 border-b px-2 py-1.5">
              <Button
                variant="ghost"
                size="icon-xs"
                onClick={() => setView(null)}
                aria-label="Back to filters"
                className="text-muted-foreground"
              >
                <ChevronLeft className="size-4" />
              </Button>
              <span className="text-label text-muted-foreground">{current.label}</span>
            </div>
            {isList(current) ? <ValueList facet={current} /> : current.picker}
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}

/**
 * Counts follow the other filters, so a value they leave at zero is hidden,
 * unless it is selected: that one stays, at 0, so it can be unticked.
 */
function ValueList({ facet }: { facet: ListFacet }) {
  const [q, setQ] = useState("");
  const { values, selected } = facet;
  const needle = q.trim().toLowerCase();
  const offered = values.filter((v) => v.count > 0 || selected.includes(v.value));
  const shown = needle ? offered.filter((v) => (v.label ?? v.value).toLowerCase().includes(needle)) : offered;
  const toggle = (value: string) =>
    facet.onSelect(
      selected.includes(value)
        ? selected.filter((x) => x !== value)
        : facet.single
          ? [value]
          : [...selected, value],
    );
  return (
    <div className="flex flex-col">
      {offered.length > 8 ? (
        <div className="border-b p-1.5">
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={facet.searchPlaceholder} />
        </div>
      ) : null}
      <ul className="flex max-h-64 flex-col overflow-y-auto py-1">
        {values.length === 0 && facet.empty !== undefined ? (
          <li className="px-3 py-2 text-xs text-muted-foreground">{facet.empty}</li>
        ) : offered.length === 0 ? (
          <NoneLeft />
        ) : shown.length === 0 ? (
          <li className="px-3 py-2 text-xs text-muted-foreground">No matches.</li>
        ) : (
          shown.map((v) => (
            <CheckRow
              key={v.value}
              checked={selected.includes(v.value)}
              count={v.count}
              onToggle={() => toggle(v.value)}
              mono={facet.mono}
              dot={v.color}
              description={v.description}
            >
              {v.label ?? v.value}
            </CheckRow>
          ))
        )}
      </ul>
    </div>
  );
}

/** A facet whose every value the other filters leave at zero, as distinct from
 *  one with no values at all (the facet's own `empty`). */
function NoneLeft() {
  return <li className="px-3 py-2 text-xs text-muted-foreground">None match the other filters.</li>;
}

function CheckRow({
  checked,
  count,
  onToggle,
  mono,
  dot,
  description,
  children,
}: {
  checked: boolean;
  count: number;
  onToggle: () => void;
  mono?: boolean | undefined;
  dot?: string | undefined;
  description?: string | undefined;
  children: React.ReactNode;
}) {
  return (
    <li>
      <button
        type="button"
        aria-pressed={checked}
        onClick={onToggle}
        className="flex w-full items-center gap-2 px-3 py-1.5 text-start text-sm transition-colors hover:bg-muted"
      >
        <Checkbox checked={checked} tabIndex={-1} aria-hidden className="pointer-events-none" />
        {dot ? <span aria-hidden className="size-1.5 shrink-0 rounded-full" style={{ backgroundColor: paletteToken(dot) }} /> : null}
        <span className={cn("min-w-0 flex-1 truncate", mono && "font-mono text-xs")} title={typeof children === "string" ? children : undefined}>
          {children}
          {description ? <span className="block truncate text-xs text-muted-foreground">{description}</span> : null}
        </span>
        <span className="shrink-0 text-xs tabular-nums text-muted-foreground">{count.toLocaleString()}</span>
      </button>
    </li>
  );
}

function Pill({ children, label, onRemove }: { children: React.ReactNode; label: string; onRemove: () => void }) {
  return (
    <span className="inline-flex h-6 items-center gap-1 rounded-md border border-border bg-background ps-2 pe-1 text-xs">
      <span className="inline-flex items-center gap-1.5">{children}</span>
      <button
        type="button"
        onClick={onRemove}
        aria-label={label}
        className="inline-flex size-4 items-center justify-center rounded-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
      >
        <X className="size-3" />
      </button>
    </span>
  );
}
