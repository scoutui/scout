"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { isDerivedId } from "@/lib/derived-dashboards";
import { cn } from "@/lib/utils";
import { BrandMark } from "@/components/ui/brand-mark";
import { SkipLink } from "@/components/nav/skip-link";

const TABS = [
  { href: "/repos", label: "Repos" },
  { href: "/packages", label: "Packages" },
  { href: "/migrations", label: "Migrations" },
  { href: "/charts", label: "Charts" },
] as const;

type Tab = (typeof TABS)[number];

export const isUnder = (pathname: string, href: string) => pathname === href || pathname.startsWith(`${href}/`);

const CHART = "/charts/";

/** The tab a page sits under. A component page sits under packages, and a migration's or retirement's chart under migrations. */
function tabOf(pathname: string): Tab | undefined {
  const derived = pathname.startsWith(CHART) && isDerivedId(decodeURIComponent(pathname.slice(CHART.length)));
  const path = derived ? "/migrations" : isUnder(pathname, "/components") ? "/packages" : pathname;
  return TABS.find((t) => isUnder(path, t.href));
}

/** The current page in a list of pages: medium weight and a bar on the row's leading edge. */
export const CURRENT_PAGE =
  "font-medium before:absolute before:inset-y-2 before:start-0 before:w-0.5 before:rounded-full before:bg-foreground";

/**
 * The top bar. From `sm` up, one sticky row: logo, tabs, then the right slot. Below `sm`, the sticky row holds the
 * logo and the right slot, and the tabs sit in a second row that scrolls away with the page, leaving its bottom line
 * under the sticky row.
 */
export function TopTabs({ showMigrations, rightSlot }: { showMigrations: boolean; rightSlot?: React.ReactNode }) {
  const pathname = usePathname();
  // Every other route needs sign-in, so on /login the tabs would only lead
  // back to /login.
  if (pathname === "/login") return null;
  const tabs = TABS.filter((t) => showMigrations || t.href !== "/migrations");
  const current = tabOf(pathname);
  return (
    <>
      <header className="sticky top-0 z-30 h-(--top-bar-height) border-b border-border/70 bg-top-bar max-sm:border-transparent">
        <SkipLink />
        <div className="mx-auto flex h-full max-w-[1600px] items-stretch px-4 sm:px-8 lg:px-10">
          <Link
            href="/repos"
            className="mr-5 sm:mr-9 inline-flex shrink-0 items-center gap-2 sm:gap-2.5 font-wordmark text-sm font-semibold tracking-[0.02em] text-foreground transition-colors hover:text-foreground/80 focus-visible:rounded-sm focus-inset"
          >
            <BrandMark />
            Scout
          </Link>
          <TabRail tabs={tabs} current={current} className="hidden min-w-0 sm:flex" />
          {rightSlot ? <div className="ml-auto flex shrink-0 items-center pl-4">{rightSlot}</div> : null}
        </div>
      </header>
      <TabRail tabs={tabs} current={current} className="flex h-10.75 bg-top-bar px-1 sm:hidden" />
      <div aria-hidden className="sticky top-[calc(var(--top-bar-height)-1px)] z-30 h-px bg-border/70 sm:hidden" />
    </>
  );
}

/**
 * The tabs. The active tab's 2px underline sits on the rail's bottom edge. The rail scrolls sideways if the tabs
 * outgrow it, so nothing beside it clips.
 */
function TabRail({ tabs, current, className }: { tabs: readonly Tab[]; current: Tab | undefined; className: string }) {
  return (
    <nav
      aria-label="Pages"
      className={cn(
        "items-stretch overflow-x-auto [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden",
        className,
      )}
    >
      {tabs.map((t) => {
        const active = t === current;
        return (
          <Link
            key={t.href}
            href={t.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "relative -mb-px inline-flex h-full shrink-0 items-center border-b-2 px-3 text-sm transition-colors sm:px-3.5",
              "focus-visible:rounded-sm focus-inset",
              active
                ? "border-foreground font-medium text-foreground"
                : "border-transparent text-muted-foreground hover:text-foreground",
            )}
          >
            {t.label}
          </Link>
        );
      })}
    </nav>
  );
}
