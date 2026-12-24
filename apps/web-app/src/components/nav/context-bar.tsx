import type { ReactNode } from "react";
import { MAIN_HEADING } from "@/components/nav/skip-link";
import { SubjectPicker, type SubjectKind } from "@/components/nav/subject-picker";

export type ContextBarProps = {
  kind: SubjectKind;
  /** The repo's id or the package's name. */
  name: string;
  /** Whether the name is the page's h1. Off on a page about something inside the repo, which has a heading of its own. */
  isHeading?: boolean;
  /** What sits after the name: a repo's sections, or a package's uses. */
  children?: ReactNode;
  /** Buttons and short facts at the bar's end. */
  actions?: ReactNode;
  /** Lines under the bar, such as a warning. Hidden when it renders nothing. */
  notes?: ReactNode;
};

/**
 * The second bar on a repo's or package's pages. The name has a fixed width, so what follows starts at the same place
 * whatever its length. Below `lg`, the sections take a row of their own. Its bottom line spans the window.
 */
export function ContextBar({ kind, name, isHeading = true, children, actions, notes }: ContextBarProps) {
  const Name = isHeading ? "h1" : "div";
  return (
    <div className="-mt-4 sm:-mt-6">
      <header className="relative flex min-h-13 flex-wrap items-center gap-x-3 after:pointer-events-none after:absolute after:inset-x-0 after:bottom-0 after:h-px after:full-bleed-line lg:flex-nowrap lg:gap-x-4">
        <Name
          {...(isHeading ? MAIN_HEADING : {})}
          className="flex min-h-13 min-w-0 flex-1 scroll-mt-(--top-bar-height) items-center text-base lg:w-64 lg:flex-none lg:border-e lg:border-border/70 xl:w-83"
        >
          <SubjectPicker kind={kind} name={name} />
        </Name>
        {children ? <div className="flex min-w-0 items-stretch max-lg:order-last max-lg:basis-full lg:flex-1 lg:self-stretch">{children}</div> : null}
        {actions ? <div className="ms-auto flex shrink-0 items-center gap-2">{actions}</div> : null}
      </header>
      {notes ? <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-2 text-xs/6 text-muted-foreground empty:hidden">{notes}</div> : null}
    </div>
  );
}
