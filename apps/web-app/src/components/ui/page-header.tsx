import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import type * as React from "react";
import { cn } from "@/lib/utils";
import { MAIN_HEADING } from "@/components/nav/skip-link";

/** A page above the one being shown. */
export type Crumb = { href: string; label: string };

type PageHeaderProps = {
  title: React.ReactNode;
  /** Keeps the title for screen readers only, on a page the top bar already names. The facts take its place, on one row with the actions. */
  titleHidden?: boolean;
  /** The pages this one sits under, outermost first. Below `sm` only the last shows, as a back link above the title. */
  crumbs?: readonly Crumb[] | undefined;
  /** Chips beside the title for the thing's own state, such as the Deprecated badge or a package's tags. */
  chips?: React.ReactNode;
  /** Buttons on the title's line, at the end. */
  actions?: React.ReactNode;
  /** Anything that sits right under the title's line, before the meta line. */
  belowTitle?: React.ReactNode;
  /** The line under the title: where the data comes from, then counts and other facts, each its own element, in secondary text. */
  meta?: React.ReactNode;
  /** The warning row under the meta line: what needs attention, at most three items. Hidden when it renders nothing. */
  warnings?: React.ReactNode;
  /** Anything else that belongs to the header, such as a notice, at its end. */
  children?: React.ReactNode;
  className?: string | undefined;
};

/**
 * The top of every page: a breadcrumb that ends in the h1 with its chips, the page's actions at the end of that line,
 * and a line of facts under it.
 */
export function PageHeader({ title, titleHidden = false, crumbs = [], chips, actions, belowTitle, meta, warnings, children, className }: PageHeaderProps) {
  if (titleHidden) {
    return (
      <header className={cn(meta || actions || children ? "-mt-2 space-y-2 sm:-mt-3" : "contents", className)}>
        <h1 {...MAIN_HEADING} className="sr-only">{title}</h1>
        {meta || actions ? (
          <div className="flex min-h-8 flex-wrap items-center gap-x-4 gap-y-1 text-xs/6 tabular-nums text-muted-foreground">
            {meta}
            {actions ? <div className="ms-auto flex flex-wrap items-center gap-2">{actions}</div> : null}
          </div>
        ) : null}
        {children}
      </header>
    );
  }
  return (
    <header className={cn("space-y-2", className)}>
      <div className="flex min-h-8 flex-wrap items-center gap-2">
        {crumbs.length > 0 ? (
          <nav aria-label="Breadcrumbs" className="min-w-0 max-sm:-mb-2 max-sm:basis-full">
            <ol className="flex flex-wrap items-center gap-x-2">
              {crumbs.map((crumb) => (
                <li
                  key={crumb.href}
                  className="flex min-w-0 items-center gap-2 text-xs/6 text-muted-foreground not-last:max-sm:hidden sm:text-xl sm:after:text-control sm:after:content-['/'_/_'']"
                >
                  <Link href={crumb.href} className="inline-flex min-w-0 items-center gap-1 rounded-sm underline-offset-4 transition-colors hover:text-foreground hover:underline">
                    <ChevronLeft aria-hidden className="-ms-1 size-4 shrink-0 sm:hidden" />
                    <span className="min-w-0 wrap-anywhere">{crumb.label}</span>
                  </Link>
                </li>
              ))}
            </ol>
          </nav>
        ) : null}
        <div className="flex min-h-8 min-w-0 grow flex-wrap items-center gap-x-3 gap-y-1">
          <h1 {...MAIN_HEADING} className="min-w-0 scroll-mt-(--top-bar-height) text-xl font-semibold tracking-headline wrap-anywhere">
            {title}
          </h1>
          {chips}
        </div>
        {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
      </div>
      {belowTitle}
      {meta ? (
        <div className="flex flex-wrap items-baseline gap-x-4 text-xs/6 tabular-nums text-muted-foreground">{meta}</div>
      ) : null}
      {warnings ? (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-muted-foreground empty:hidden">{warnings}</div>
      ) : null}
      {children}
    </header>
  );
}
