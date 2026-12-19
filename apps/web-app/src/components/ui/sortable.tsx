"use client";
import { type ReactNode, useCallback, useState } from "react";
import { ChevronDown, ChevronsUpDown, ChevronUp } from "lucide-react";
import { cn } from "@/lib/utils";

export type SortDir = "asc" | "desc";

/**
 * Shared sort state for a table. A newly picked numeric column sorts `desc`
 * (biggest counts on top), a text column `asc` (A to Z). Clicking the active
 * column again flips direction. A new `resetKey` starts again from the
 * initial key and direction. A null `initialKey` starts with no column sorted.
 */
export function useSort<K extends string, Start extends K | null = K>(
  initialKey: Start,
  initialDir: SortDir,
  numericKeys?: ReadonlySet<K>,
  resetKey?: string,
) {
  const [sort, setSort] = useState<{ sortKey: K | Start; sortDir: SortDir; resetKey: string | undefined }>({ sortKey: initialKey, sortDir: initialDir, resetKey });
  const current = sort.resetKey === resetKey ? sort : { sortKey: initialKey, sortDir: initialDir, resetKey };
  if (current !== sort) setSort(current);

  const toggleSort = useCallback(
    (key: K) => {
      setSort(s =>
        key === s.sortKey
          ? { ...s, sortDir: s.sortDir === "asc" ? "desc" : "asc" }
          : { ...s, sortKey: key, sortDir: numericKeys?.has(key) ? "desc" : "asc" },
      );
    },
    [numericKeys],
  );

  return { sortKey: current.sortKey, sortDir: current.sortDir, toggleSort };
}

/** Compares numbers inside strings by value (`Button2` before `Button10`), ignoring case and accents. */
const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });

/**
 * Stable sort by an accessor. Strings compare with `collator`, numbers
 * subtract; `null`/`undefined` always sort last regardless of direction (an
 * absent version or count is "no value", not "lowest value").
 */
export function sortRows<T, K extends string>(
  rows: readonly T[],
  key: K,
  dir: SortDir,
  accessor: (row: T, key: K) => string | number | null | undefined,
): T[] {
  const sign = dir === "asc" ? 1 : -1;
  return [...rows].sort((a, b) => {
    const av = accessor(a, key);
    const bv = accessor(b, key);
    if (av == null && bv == null) return 0;
    if (av == null) return 1;
    if (bv == null) return -1;
    if (typeof av === "string" && typeof bv === "string") {
      return collator.compare(av, bv) * sign;
    }
    return ((av as number) - (bv as number)) * sign;
  });
}

/**
 * `aria-sort` belongs on the column header cell, not the button inside it:
 * put this on the `<TableHead>` that wraps a `SortButton`. Only the sorted
 * column carries the attribute.
 */
export function ariaSort<K extends string>(
  key: K,
  current: K | null,
  dir: SortDir,
): "ascending" | "descending" | undefined {
  if (key !== current) return undefined;
  return dir === "asc" ? "ascending" : "descending";
}

/**
 * A sortable column header. Inactive columns show a faint sort glyph; the
 * active column shows a direction chevron. On a right-aligned column the glyph
 * sits before the label, so the label ends where the numbers do.
 */
export function SortButton<K extends string>({
  label,
  sortKey,
  current,
  dir,
  onClick,
  align,
  title,
}: {
  label: ReactNode;
  sortKey: K;
  current: K | null;
  dir: SortDir;
  onClick: (key: K) => void;
  align?: "right";
  /** Full wording for a header whose short label doesn't say what it sorts.
   *  Used as both the hover title and the accessible name, so a screen reader
   *  doesn't announce it twice. */
  title?: string | undefined;
}) {
  const active = current === sortKey;
  return (
    <button
      type="button"
      title={title}
      aria-label={title}
      onClick={() => onClick(sortKey)}
      className={cn(
        "flex min-h-6 w-full cursor-pointer items-center gap-1 rounded-sm transition-colors hover:text-foreground",
        align === "right" && "flex-row-reverse",
        active && "text-foreground",
      )}
    >
      {/* The label truncates and the glyph never does: without shrink-0 a
          full-width label squeezes the sort indicator out. */}
      <span className="min-w-0 truncate">{label}</span>
      {active ? (
        dir === "asc" ? (
          <ChevronUp className="size-3 shrink-0" />
        ) : (
          <ChevronDown className="size-3 shrink-0" />
        )
      ) : (
        <ChevronsUpDown className="size-3 shrink-0 text-control" aria-hidden />
      )}
    </button>
  );
}
