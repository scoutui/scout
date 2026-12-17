"use client";
import { type ReactNode, useId, useState } from "react";
import { ChevronDown, Info } from "lucide-react";
import { Button } from "@/components/ui/button";

/**
 * The repo header's gaps warning, for a scan that couldn't see everything:
 * "Some uses may be missing" and a "See N gaps" button that shows the gaps,
 * one row per kind, on their own line at the end of the warning row.
 */
export function ScanGaps({ gapCount, gaps }: { gapCount: number; gaps: ReactNode }) {
  const [open, setOpen] = useState(false);
  const listId = useId();
  if (gapCount === 0) return null;
  return (
    <>
      <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-1 text-foreground">
        <span className="inline-flex items-center gap-1.5">
          <Info aria-hidden className="size-3.5 shrink-0 text-status-warn" />
          Some uses may be missing
        </span>
        <Button variant="outline" size="xs" aria-expanded={open} aria-controls={listId} onClick={() => setOpen(!open)} className="group font-normal">
          See {gapCount.toLocaleString()} {gapCount === 1 ? "gap" : "gaps"}
          <ChevronDown aria-hidden className="text-muted-foreground transition-transform duration-150 ease-out group-aria-expanded:rotate-180 motion-reduce:transition-none" />
        </Button>
      </span>
      <ul id={listId} hidden={!open} aria-label="What this scan couldn't see" className="basis-full divide-y divide-border rounded-md border border-border bg-accent/40 text-xs text-foreground">
        {gaps}
      </ul>
    </>
  );
}
