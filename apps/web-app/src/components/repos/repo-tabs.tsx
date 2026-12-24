"use client";
import type { MouseEvent, ReactNode } from "react";
import Link from "next/link";
import { cn } from "@/lib/utils";
import { hrefWithQuery, type QueryParams } from "@/lib/query-string";
import { useQuerySyncedState } from "@/lib/use-query-synced-state";

type RepoTab = "components" | "migrations";
export type RepoSection = RepoTab | "scans" | "settings";

// `adoption` was the Migrations section's earlier name; links that use it still open it.
const parseTab = (q: string): RepoTab => (q === "migrations" || q === "adoption" ? "migrations" : "components");
const serializeTab = (tab: RepoTab) => (tab === "components" ? "" : tab);

const useRepoTab = () => useQuerySyncedState(parseTab, serializeTab, "tab");

const opensElsewhere = (e: MouseEvent) => e.metaKey || e.ctrlKey || e.shiftKey || e.altKey;

type RepoSectionsProps = {
  repoId: string;
  /** The section this page belongs to. Left out on the repo's own page, where `?tab=` names it and switching asks the server for nothing. */
  within?: RepoSection;
  /** Whether this page is about one thing inside that section, such as a component. */
  isInside?: boolean;
  counts?: Partial<Record<RepoSection, number | null>>;
  /** Where Components leads from another page, when not to the plain table. */
  componentsHref?: string;
  /** The older scan the page shows, which Components and Migrations keep. */
  olderScanId?: string | undefined;
  canOpenSettings?: boolean;
};

/** A repo's sections, as links in its bar. */
export function RepoSections({ repoId, within, isInside = false, counts = {}, componentsHref, olderScanId, canOpenSettings = false }: RepoSectionsProps) {
  const [tab, setTab] = useRepoTab();
  const base = `/repos/${encodeURIComponent(repoId)}`;
  const current = within ?? tab;
  const scan: QueryParams = olderScanId ? [["scan", olderScanId]] : [];
  const sections: { id: RepoSection; label: string; href: string }[] = [
    { id: "components", label: "Components", href: componentsHref ?? hrefWithQuery(base, scan) },
    { id: "migrations", label: "Migrations", href: hrefWithQuery(base, [...scan, ["tab", "migrations"]]) },
    { id: "scans", label: "Scans", href: `${base}/scans` },
    ...(canOpenSettings ? [{ id: "settings" as const, label: "Settings", href: `${base}/settings` }] : []),
  ];
  return (
    <nav aria-label="Repo sections" className="flex min-w-0 items-stretch gap-5 overflow-x-auto scrollbar-none">
      {sections.map(({ id, label, href }) => {
        const onThisPage = within === undefined && (id === "components" || id === "migrations");
        const count = counts[id];
        return (
          <Link
            key={id}
            href={href}
            aria-current={id === current ? (isInside ? "true" : "page") : undefined}
            onClick={(e) => {
              if (!onThisPage || opensElsewhere(e)) return;
              e.preventDefault();
              setTab(id);
            }}
            className={cn(
              "inline-flex h-11 shrink-0 items-center gap-1.5 border-y-2 border-transparent text-sm transition-colors focus-inset lg:h-13",
              id === current ? "border-b-foreground font-medium text-foreground" : "text-muted-foreground hover:text-foreground",
            )}
          >
            {label}
            {count === null || count === undefined ? null : <span className="text-xs font-normal tabular-nums text-muted-foreground">{count.toLocaleString()}</span>}
          </Link>
        );
      })}
    </nav>
  );
}

/** What the repo's own page shows for the section `?tab=` names. */
export function RepoSectionPanel({ components, migrations }: Record<RepoTab, ReactNode>) {
  const [tab] = useRepoTab();
  return tab === "migrations" ? migrations : components;
}
