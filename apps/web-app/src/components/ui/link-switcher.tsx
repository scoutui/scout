import type { ComponentProps } from "react";
import Link from "next/link";
import { cn } from "@/lib/utils";

/** `Switcher`'s look for a choice of pages: a filled track of links, the current one in the top bar's teal. */
export function LinkSwitcher({ className, ...props }: ComponentProps<"nav"> & { "aria-label": string }) {
  return <nav {...props} className={cn("hover-runner flex w-fit max-w-full gap-0.5 rounded-md bg-secondary p-0.5 after:inset-y-0.5 after:rounded-sm after:border after:border-current-page/55 max-sm:w-full", className)} />;
}

/** One page in a `LinkSwitcher`. Its count hides on a phone, where the names need the room. */
export function LinkSwitcherItem({ label, count, className, ...props }: Omit<ComponentProps<typeof Link>, "children"> & { label: string; count?: number | null | undefined }) {
  return (
    <Link
      {...props}
      className={cn(
        "inline-flex h-7 shrink-0 items-center justify-center gap-1.5 rounded-sm border border-transparent px-2 text-sm whitespace-nowrap text-muted-foreground transition-colors focus-inset not-supports-[anchor-scope:all]:not-aria-[current]:hover:border-current-page/55 hover:text-foreground aria-[current]:border-current-page aria-[current]:bg-current-page-tint aria-[current]:font-medium aria-[current]:text-foreground max-sm:h-8 max-sm:grow max-sm:px-0.5 lg:px-2.5",
        className,
      )}
    >
      {label}
      {count === null || count === undefined ? null : <span className="text-xs font-normal tabular-nums max-sm:hidden">{count.toLocaleString()}</span>}
    </Link>
  );
}
