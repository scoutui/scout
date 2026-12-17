import type * as React from "react";
import { BackLink } from "@/components/ui/back-link";
import { cn } from "@/lib/utils";
import { MAIN_HEADING } from "@/components/nav/skip-link";

type PageHeaderProps = {
  title: React.ReactNode;
  /** A link back to the page this one sits under. A page with one is a detail page, with a smaller title. */
  back?: { href: string; label: React.ReactNode; code?: boolean | undefined } | undefined;
  /** Sets a detail page's smaller title on a page with no back link. */
  detailPage?: boolean | undefined;
  /** Sets the title in monospace, for a repo, package or component name. */
  code?: boolean | undefined;
  /** Chips beside the title for the thing's own state, such as the Deprecated badge or a package's tags. */
  chips?: React.ReactNode;
  /** Buttons on the title's line, at the end. */
  actions?: React.ReactNode;
  /** Anything that sits right under the title's line, before the meta line. */
  belowTitle?: React.ReactNode;
  /** The line under the title: where the data comes from, then counts and other facts, in secondary text. */
  meta?: React.ReactNode;
  /** The warning row under the meta line: what needs attention, at most three items. Hidden when it renders nothing. */
  warnings?: React.ReactNode;
  /** Anything else that belongs to the header, such as a notice, at its end. */
  children?: React.ReactNode;
  className?: string | undefined;
};

/**
 * The top of every page: an optional back link, the h1 with its chips, and a
 * meta line, with the page's actions centred on the title's line. A detail
 * page adds a warning row 12px under the meta line; the other rows are 8px apart.
 *
 * A top-level page's title is 3xl with display tracking; a detail page (one
 * with `back`, or `detailPage`) gets 2xl with headline tracking. A monospace
 * title drops the negative tracking, which crowds a fixed-width face.
 */
export function PageHeader({
  title,
  back,
  detailPage = back !== undefined,
  code = false,
  chips,
  actions,
  belowTitle,
  meta,
  warnings,
  children,
  className,
}: PageHeaderProps) {
  const heading = (
    <h1
      {...MAIN_HEADING}
      className={cn(
        "min-w-0 scroll-mt-(--top-bar-height) font-semibold [overflow-wrap:anywhere]",
        detailPage ? "text-2xl" : "text-3xl",
        code ? "font-mono" : detailPage ? "tracking-headline" : "tracking-display",
      )}
    >
      {title}
    </h1>
  );
  return (
    <header className={cn("space-y-2", className)}>
      {back ? <BackLink href={back.href} code={back.code}>{back.label}</BackLink> : null}
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        {chips ? (
          <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
            {heading}
            {chips}
          </div>
        ) : heading}
        {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
      </div>
      {belowTitle}
      {meta ? (
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 text-xs tabular-nums text-muted-foreground">{meta}</div>
      ) : null}
      {warnings ? (
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-muted-foreground empty:hidden">{warnings}</div>
      ) : null}
      {children}
    </header>
  );
}
