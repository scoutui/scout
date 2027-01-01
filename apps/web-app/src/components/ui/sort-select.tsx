"use client";

import { ArrowUpDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import type { SortDir } from "@/components/ui/sortable";

/** One way to sort: the column and the direction it opens in, as its heading would. */
export type SortOption<K extends string> = { key: K; dir: SortDir; label: string };

/**
 * Sorting for a table whose headings are hidden on a narrow screen. It reads and
 * writes the table's own `useSort` state, so it agrees with the headings. The
 * caller hides it wherever the headings show.
 */
export function SortSelect<K extends string>({
  options,
  sortKey,
  sortDir,
  onToggle,
  className,
}: {
  options: readonly SortOption<K>[];
  sortKey: K;
  sortDir: SortDir;
  onToggle: (key: K) => void;
  className?: string | undefined;
}) {
  const label = options.find((o) => o.key === sortKey && o.dir === sortDir)?.label ?? "Sort";

  function pick(key: K) {
    const option = options.find((o) => o.key === key);
    // Picking a column opens it in its own direction; picking the current one only turns it back.
    if (option && (key !== sortKey || option.dir !== sortDir)) onToggle(key);
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button variant="outline" aria-label={label === "Sort" ? label : `Sort: ${label}`} className={className}>
            <ArrowUpDown aria-hidden className="text-muted-foreground" />
            <span className="font-normal">{label}</span>
          </Button>
        }
      />
      <DropdownMenuContent align="end" className="w-auto min-w-44">
        <DropdownMenuRadioGroup value={sortKey} onValueChange={(key) => pick(key as K)}>
          {options.map((o) => (
            <DropdownMenuRadioItem key={o.key} value={o.key} closeOnClick>
              {o.label}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
