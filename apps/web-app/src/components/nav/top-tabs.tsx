"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu } from "lucide-react";
import { isDerivedId } from "@/lib/derived-dashboards";
import { cn } from "@/lib/utils";
import { BrandMark } from "@/components/ui/brand-mark";
import { HoverLabel } from "@/components/ui/hover-label";
import { PAGE_ICONS } from "@/components/nav/page-icons";
import { SkipLink } from "@/components/nav/skip-link";
import { buttonVariants } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuLinkItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";

const TABS = [
  { href: "/repos", label: "Repos", icon: PAGE_ICONS.repo },
  { href: "/packages", label: "Packages", icon: PAGE_ICONS.package },
  { href: "/migrations", label: "Migrations", icon: PAGE_ICONS.migration },
  { href: "/charts", label: "Charts", icon: PAGE_ICONS.chart },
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

/** The top bar: logo, pages, then the right slot. Below `sm` the pages move into a menu at its end, followed by `menuSlot`. */
export function TopTabs({ showMigrations, rightSlot, menuSlot }: { showMigrations: boolean; rightSlot?: React.ReactNode; menuSlot?: React.ReactNode }) {
  const pathname = usePathname();
  // Every other route needs sign-in, so on /login the tabs would only lead
  // back to /login.
  if (pathname === "/login") return null;
  const tabs = TABS.filter((t) => showMigrations || t.href !== "/migrations");
  const current = tabOf(pathname);
  return (
    <header className="sticky top-0 z-30 h-(--top-bar-height) border-b border-border/70 bg-background">
      <SkipLink />
      <div className="mx-auto flex h-full max-w-[1600px] items-center px-4 sm:px-8 lg:px-10">
        <Link
          href="/repos"
          className="group/label relative mr-5 inline-flex shrink-0 items-center gap-2.5 rounded-sm font-wordmark text-base leading-6 font-semibold tracking-[0.02em] text-foreground transition-colors hover:text-current-page-text focus-visible:text-current-page-text sm:mr-3.5"
        >
          <BrandMark />
          Scout <HoverLabel>All repos</HoverLabel>
        </Link>
        <nav aria-label="Pages" className="hover-runner flex h-full min-w-0 items-center after:-bottom-px after:h-0.75 after:bg-current-page/45 max-sm:hidden">
          {tabs.map((t) => (
            <Link
              key={t.href}
              href={t.href}
              aria-current={t === current ? "page" : undefined}
              className={cn(
                "relative inline-flex h-full shrink-0 items-center gap-2 px-2.5 text-sm transition-colors focus-inset after:absolute after:inset-x-0 after:-bottom-px after:h-0.75 after:rounded-t-full after:transition-colors lg:px-3.5",
                t === current
                  ? "bg-current-page-tint font-semibold text-foreground [&_svg]:text-current-page after:bg-current-page"
                  : "text-faint hover:text-foreground not-supports-[anchor-scope:all]:hover:after:bg-current-page/45 hover:[&_svg]:text-current-page",
              )}
            >
              <t.icon aria-hidden className="size-4 max-md:hidden" />
              {/* The hidden bold copy holds the width, so the pages after it don't move when it becomes the current one. */}
              <span data-label={t.label} className="inline-grid before:invisible before:h-0 before:overflow-hidden before:font-semibold before:content-[attr(data-label)]">{t.label}</span>
            </Link>
          ))}
        </nav>
        <div className="ml-auto flex shrink-0 items-center gap-1 pl-4">
          {rightSlot}
          <PagesMenu tabs={tabs} current={current}>
            {menuSlot}
          </PagesMenu>
        </div>
      </div>
    </header>
  );
}

function PagesMenu({ tabs, current, children }: { tabs: readonly Tab[]; current: Tab | undefined; children?: React.ReactNode }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger aria-label="Pages" className={cn(buttonVariants({ variant: "ghost", size: "icon" }), "text-muted-foreground sm:hidden")}>
        <Menu aria-hidden />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-48">
        {tabs.map((t) => (
          <DropdownMenuLinkItem
            key={t.href}
            closeOnClick
            render={<Link href={t.href} aria-current={t === current ? "page" : undefined} />}
            className={cn(t === current && CURRENT_PAGE)}
          >
            <t.icon aria-hidden className="size-4 text-muted-foreground" />
            {t.label}
          </DropdownMenuLinkItem>
        ))}
        {children}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
