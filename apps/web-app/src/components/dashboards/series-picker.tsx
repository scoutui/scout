"use client";
import { type ReactNode, type RefObject, useLayoutEffect, useMemo, useRef } from "react";
import { Folder } from "lucide-react";
import type { CohortSelector } from "@scoutui/web-shared";
import { cohortKey } from "@scoutui/web-shared/client";
import { CohortSwatch } from "@/components/dashboards/cohort-swatch";
import type { LegendSeries } from "@/components/dashboards/series-legend";
import { CheckRow, count, GroupedSearch, marked, rowHover, Section } from "@/components/grouped-search";
import type { LibraryTag } from "@/lib/chart-builder-series";
import { paletteToken } from "@/lib/chart-palette";
import type { SeriesSearchResult } from "@/lib/identity-search";
import { cn } from "@/lib/utils";

/**
 * The chart builder's series column: a search box over a checklist of Tags, Your code (Local components) and Packages,
 * as `GroupedSearch` lists them. Checking a row adds its series and unchecking removes it. Typing lists the tags and
 * Local components it matches before the packages. While `search` is null, `notice` stands in for the search and the
 * checklist.
 */
export function SeriesPicker({
  inputId,
  inputRef,
  describedBy,
  search,
  notice,
  series,
  libraryTags,
  onToggle,
}: {
  inputId: string;
  inputRef: RefObject<HTMLInputElement | null>;
  /** Ids of messages about the series, such as an error, read with the search box. */
  describedBy?: string | undefined;
  /** The search's rows and groups, or with a package, that package's components, the most used first. */
  search: ((query: string, packageName: string | null) => SeriesSearchResult) | null;
  notice?: ReactNode;
  series: LegendSeries[];
  libraryTags: LibraryTag[];
  onToggle: (sel: CohortSelector) => void;
}) {
  const colors = useMemo(() => new Map(series.map((s) => [cohortKey(s.selector), s.color])), [series]);
  const roles = useMemo(() => new Map(series.map((s) => [cohortKey(s.selector), s.role])), [series]);
  const tagColors = useMemo(() => new Map(libraryTags.map((t) => [t.id, paletteToken(t.color) ?? ""])), [libraryTags]);
  const isAdded = (sel: CohortSelector) => colors.has(cohortKey(sel));
  const scrollerRef = useRef<HTMLDivElement>(null);
  const held = useRef<{ input: HTMLInputElement; top: number } | null>(null);

  /** Adds or removes a row's series, keeping the row where it was on screen when anything above it moves. */
  function toggle(input: HTMLInputElement, sel: CohortSelector) {
    held.current = { input, top: input.getBoundingClientRect().top };
    onToggle(sel);
  }

  // biome-ignore lint/correctness/useExhaustiveDependencies: runs once the series a toggle changed are drawn
  useLayoutEffect(() => {
    const h = held.current;
    held.current = null;
    const scroller = scrollerRef.current;
    if (h && scroller && h.input.isConnected) scroller.scrollTop += h.input.getBoundingClientRect().top - h.top;
  }, [series]);

  if (!search) {
    return (
      <div className="flex min-h-0 flex-1 flex-col gap-3">
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain [scrollbar-gutter:stable]">{notice}</div>
      </div>
    );
  }

  const swatch = (sel: CohortSelector, fallback = "") => (
    <CohortSwatch color={colors.get(cohortKey(sel)) ?? fallback} role={roles.get(cohortKey(sel))} />
  );

  return (
    <GroupedSearch
      inputId={inputId}
      inputRef={inputRef}
      label="Add a series"
      placeholder="Add a series…"
      boxed={false}
      describedBy={describedBy}
      search={search}
      emptyText="Nothing scanned yet"
      className="flex-1 gap-1"
      listClassName="-mx-2.5 flex-1"
      scrollerRef={scrollerRef}
      sections={(rows) => {
        const tags = rows.filter((r) => r.kind === "tag");
        const local = rows.filter((r) => r.kind === "local");
        return (
          <>
            {tags.length > 0 ? (
              <Section title="Tags">
                {tags.map((row) => (
                  <div key={`tag:${row.tagId}`} className={cn("flex min-w-0", rowHover)}>
                    <CheckRow checked={isAdded(row.pick)} onToggle={(input) => toggle(input, row.pick)} icon={swatch(row.pick, tagColors.get(row.tagId))} className="text-sm">
                      <span className="min-w-0 flex-1 truncate font-medium">{marked(row.label, row.matched)}</span>
                      <span className="shrink-0 text-xs text-muted-foreground">{count(row.packages, "package")}</span>
                    </CheckRow>
                  </div>
                ))}
              </Section>
            ) : null}
            {local.length > 0 ? (
              <Section title="Your code">
                {local.map((row) => (
                  <div key="local" className={cn("flex min-w-0", rowHover)}>
                    <CheckRow
                      checked={isAdded(row.pick)}
                      onToggle={(input) => toggle(input, row.pick)}
                      icon={<Folder className="size-3.5 text-muted-foreground" strokeWidth={1.75} />}
                      className="text-sm"
                    >
                      <span className="min-w-0 flex-1 truncate font-medium">{marked(row.label, row.matched)}</span>
                    </CheckRow>
                  </div>
                ))}
              </Section>
            ) : null}
          </>
        );
      }}
      renderPackage={(group, slot) => {
        const sel: CohortSelector = { kind: "package", packageName: group.packageName };
        return (
          <CheckRow checked={isAdded(sel)} onToggle={(input) => toggle(input, sel)} icon={slot.icon} className={cn(slot.className, "font-sans text-sm font-medium")}>
            {slot.children}
          </CheckRow>
        );
      }}
      renderComponent={(row, slot) => {
        const added = isAdded(row.pick);
        return (
          <CheckRow checked={added} onToggle={(input) => toggle(input, row.pick)} className={cn(slot.className, "font-sans text-sm")}>
            {slot.children}
            {added ? <span aria-hidden className="shrink-0">{swatch(row.pick)}</span> : null}
          </CheckRow>
        );
      }}
    />
  );
}
