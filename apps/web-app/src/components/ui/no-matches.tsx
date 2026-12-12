"use client";

import type * as React from "react";
import { Button } from "@/components/ui/button";

/** What a filtered list shows when nothing passes its filters, with a button that clears them. */
export function NoMatches({ children, clearLabel, onClear }: { children: React.ReactNode; clearLabel: string; onClear: () => void }) {
  return (
    <div className="flex flex-col items-center gap-2 px-3 py-12 text-center">
      <p className="text-sm text-muted-foreground">{children}</p>
      <Button variant="ghost" size="sm" onClick={onClear}>
        {clearLabel}
      </Button>
    </div>
  );
}
