import type * as React from "react";
import { BackLink } from "@/components/ui/back-link";
import { cn } from "@/lib/utils";

type PageHeaderProps = {
  title: React.ReactNode;
  /** A link back to the page this one sits under. A page with one is a detail page, with a smaller title. */
  back?: { href: string; label: React.ReactNode; code?: boolean | undefined } | undefined;
  /** Sets the title in monospace, for a repo, package or component name. */
  code?: boolean | undefined;
  /** The line under the title: counts and other facts about the page, in secondary text. */
  meta?: React.ReactNode;
  /** Buttons on the title's line, at the end. */
  actions?: React.ReactNode;
  /** Anything else that belongs to the header, such as a notice, under the meta line. */
  children?: React.ReactNode;
  className?: string | undefined;
};

/**
 * The top of every page: an optional back link, the h1, and a meta line, with
 * the page's actions centred on the title's line.
 *
 * A top-level page's title is 3xl with display tracking; a detail page (one
 * with `back`) gets 2xl with headline tracking. A monospace title drops the
 * negative tracking, which crowds a fixed-width face.
 */
export function PageHeader({ title, back, code = false, meta, actions, children, className }: PageHeaderProps) {
  return (
    <header className={cn("space-y-2", className)}>
      {back ? <BackLink href={back.href} code={back.code}>{back.label}</BackLink> : null}
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <h1
          className={cn(
            "min-w-0 font-semibold [overflow-wrap:anywhere]",
            back ? "text-2xl" : "text-3xl",
            code ? "font-mono" : back ? "tracking-headline" : "tracking-display",
          )}
        >
          {title}
        </h1>
        {actions ? <div className="flex shrink-0 items-center gap-2">{actions}</div> : null}
      </div>
      {meta ? (
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 text-xs tabular-nums text-muted-foreground">{meta}</div>
      ) : null}
      {children}
    </header>
  );
}
