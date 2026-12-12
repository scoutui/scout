import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { cn } from "@/lib/utils";

/** The link above a detail page's title, back to the page it sits under. `code` sets the label in monospace, for a repo or package name. A long label wraps rather than overflowing. */
export function BackLink({ href, code = false, children }: { href: string; code?: boolean | undefined; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      className={cn("inline-flex max-w-full items-start gap-1 rounded-sm text-xs text-muted-foreground hover:text-foreground", code && "font-mono")}
    >
      <ChevronLeft aria-hidden className="mt-[0.2em] size-3 shrink-0" />
      <span className="min-w-0 wrap-anywhere">{children}</span>
    </Link>
  );
}
