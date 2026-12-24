import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** A short label that drops in under a `group/label` link or button on hover or focus, to say what it does. */
export function HoverLabel({ align = "start", children }: { align?: "start" | "end"; children: ReactNode }) {
  return (
    <span
      className={cn(
        "hover-label pointer-events-none absolute top-full mt-2 max-w-64 truncate rounded-md bg-foreground px-2 py-0.5 font-sans text-xs leading-5 font-medium tracking-normal text-background",
        align === "start" ? "left-0" : "right-0",
      )}
    >
      {children}
    </span>
  );
}
