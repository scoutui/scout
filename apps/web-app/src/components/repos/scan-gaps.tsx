"use client";
import { type ReactNode, useId, useState } from "react";
import { Info } from "lucide-react";
import { Button } from "@/components/ui/button";

/**
 * The repo header's gaps warning, for a scan that couldn't see everything:
 * "Some uses may be missing" and a "See N gaps" button that shows the gaps,
 * one row per kind, on their own line under the header's facts.
 */
export function ScanGaps({ gapCount, gaps }: { gapCount: number; gaps: ReactNode }) {
  const [open, setOpen] = useState(false);
  const listId = useId();
  if (gapCount === 0) return null;
  return (
    <>
      <span className="inline-flex flex-wrap items-baseline gap-x-2 text-foreground">
        <span className="inline-flex items-baseline gap-1.5">
          <Info aria-hidden className="size-3.5 shrink-0 self-center text-status-warn" />
          Some uses may be missing
        </span>
        <Button variant="link" size="xs" aria-expanded={open} aria-controls={listId} onClick={() => setOpen(!open)} className="px-0 font-normal underline decoration-border hover:decoration-current">
          See {gapCount.toLocaleString()} {gapCount === 1 ? "gap" : "gaps"}
        </Button>
      </span>
      <ul id={listId} hidden={!open} aria-label="What this scan couldn't see" className="mt-2 basis-full divide-y divide-border rounded-md border border-border bg-accent/40 text-xs text-foreground">
        {gaps}
      </ul>
    </>
  );
}
