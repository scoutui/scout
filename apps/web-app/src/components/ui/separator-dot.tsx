import { cn } from "@/lib/utils";

/** The `·` between facts on one line, such as "8 repos · 12 scans". Hidden from screen readers. */
export function SeparatorDot({ className }: { className?: string | undefined }) {
  return <span aria-hidden className={cn("shrink-0 text-faint", className)}>·</span>;
}
