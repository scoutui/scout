"use client";
import Link from "next/link";
import type { ReactNode } from "react";
import type { CohortSeries, ComponentRow, DiffMark, GovernanceTracking } from "@scoutui/web-shared";
import { plural } from "@scoutui/web-shared/client";
import { CohortLabelText } from "@/components/dashboards/cohort-label";
import { TrackingReadout } from "@/components/dashboards/tracking-rows";
import type { PanelFactsState } from "@/components/repos/component-details-panel";
import { InfoNote } from "@/components/info-note";
import { componentStory, type ComponentStory as Story } from "@/lib/component-story";
import { drawnKeys, lineColors } from "@/lib/dashboard-chart-data";
import { dayTickFormatter, formatDayTick } from "@/lib/dashboard-format";
import { deltaOf, deltaTone, signedCount } from "@/lib/scan-diff-view";
import { cn } from "@/lib/utils";

const TITLE: Record<Story["kind"], string> = { migration: "Migration", retirement: "Retirement", uses: "Uses" };
/** The heading of each of the details panel's sections. */
export const SECTION_HEADING = "text-label text-muted-foreground";
const FILL_IN_GUIDE = "https://scoutui.dev/docs/guides/fill-in-a-repos-history";
/** The note beside a story's single point, the same for uses, migrations and retirements. "one-scan" also covers
 *  the first of many scans, shown from the scan switcher, so it names the first scan rather than a count. */
const FIRST_POINT: Record<NonNullable<Story["empty"]>, ReactNode> = {
  new: "First seen in this scan.",
  "one-scan": (
    <>
      This is the repo's first scan.{" "}
      <a href={FILL_IN_GUIDE} className="rounded-sm text-foreground underline decoration-border underline-offset-3 hover:decoration-current">
        Fill in past scans
      </a>{" "}
      to see a trend.
    </>
  ),
};
/**
 * The first and last day of a story's chart, as its axis labels them: "13 Aug", or "13 Nov 2025" when the two
 * fall in different years. The change lines say "since" the first, so they match the axis whatever span it covers.
 */
function storyDays(series: CohortSeries[]): { first: string; last: string } | null {
  const times = series.flatMap((s) => s.points.map((p) => Date.parse(p.t)));
  if (times.length === 0) return null;
  const [first, last] = [Math.min(...times), Math.max(...times)];
  const day = dayTickFormatter([first, last]);
  return { first: day(first), last: day(last) };
}
const W = 400;
const PAD = 8;
/** Where a line ends, so its end dot fits. */
const END = W - 4;
/** The chart's height in viewBox units for `lines` lines. */
const heightOf = (lines: number) => (lines > 1 ? 64 : 56);
/** The chart's y for a value, on one axis from 0 at the bottom to `max` near the top of a chart `h` high. */
const scaleY = (h: number, max: number) => (value: number) => h - 2 - (value / max) * (h - PAD - 2);

/**
 * The selected component over time, in one story picked by its state: a migration's two counts with the chart page's
 * summary line, a retirement's uses left, or its uses in each scan of this repo. Each covers the three months to its
 * latest point, or every scan when fewer than two fall in them, and a migration or retirement opens its chart there.
 * On an older scan each ends at that scan, and a migration or retirement leaves out its summary, which is the latest
 * scan's. While a uses story's facts load, the last one shown stays faded, or with none, its place is held.
 */
export function ComponentStory({ repoId, row, mark, showChange, entry, facts, previousUsesStory, olderScanAt, usedIn }: {
  repoId: string;
  row: ComponentRow;
  mark: DiffMark | undefined;
  /** Says the row's change since the previous scan, from `mark`, after a uses story's summary. */
  showChange: boolean;
  /** The stored tracking entry that charts the row's governing record in this repo, if any. */
  entry: GovernanceTracking | null;
  facts: PanelFactsState;
  /** While the facts load, the last facts shown drew a uses story. */
  previousUsesStory: boolean;
  /** Where the shown scan sits in the repo's history when it isn't the latest; null on the latest. */
  olderScanAt: string | null;
  /** The Used in package the table is scoped to, if any; the story always counts the whole repo. */
  usedIn: string | null;
}) {
  /** While the next component's facts load, the last facts shown when they drew a uses story, which stays faded until they land. */
  const previous = entry === null && previousUsesStory && facts.state === "loading" && facts.previous?.state === "ready" ? facts.previous.facts : null;
  const history = facts.state === "ready" ? facts.facts.history : (previous?.history ?? null);
  const story = componentStory({ repoId, row, mark: previous ? undefined : mark, entry, history, olderScanAt });
  if (!story) return facts.state === "loading" ? <StoryPlaceholder slow={facts.slow} /> : null;
  const change = !previous && showChange && story.empty === null ? deltaOf(mark, row.occurrenceCount) : 0;
  const usesName = previous ? "Uses" : `Uses of ${row.displayName}`;
  const cohorts = story.series.map((s) => ({ cohortKey: s.cohortKey, color: s.color, role: s.role }));
  const drawn = drawnKeys(cohorts, undefined);
  const lines = story.series.filter((s) => drawn.includes(s.cohortKey));
  const names = lines.map((s) => (s.role === "deprecated" && story.entry?.fromCount ? countLabel(story.entry.fromCount) : s.label));
  const days = storyDays(story.series);
  const colors = lineColors(cohorts);
  const section = (
    <section aria-labelledby="details-story" className="space-y-2">
      <div className="flex items-baseline justify-between gap-3">
        <div className="flex min-w-0 items-center gap-1">
          <h3 id="details-story" className={SECTION_HEADING}>
            {TITLE[story.kind]}
          </h3>
          {usedIn || story.wholePackages.length > 0 || story.components !== null ? (
            <InfoNote label="How this is counted">
              {usedIn ? (
                <p>
                  Counts the whole repo, not just <span className="wrap-anywhere">{usedIn}</span>.
                </p>
              ) : null}
              {story.wholePackages.map((packageName) => (
                <p key={packageName}>
                  Counts the whole <span className="wrap-anywhere">{packageName}</span> package.
                </p>
              ))}
              {story.components !== null ? <p>Counts the {story.components} components that share this replacement.</p> : null}
            </InfoNote>
          ) : null}
        </div>
        {story.href ? (
          <Link
            href={story.href}
            title={`Opens the ${story.kind} chart for this repo ${story.range === "3m" ? "at 3 months" : "with every scan"}`}
            className="shrink-0 rounded-sm text-xs underline decoration-border underline-offset-3 hover:decoration-current"
          >
            Open chart
          </Link>
        ) : null}
      </div>
      {story.entry ? (
        olderScanAt === null ? <TrackingReadout entry={story.entry} change={{ delta: windowChange(story) }} since={days?.first ?? ""} /> : null
      ) : (
        <UsesLine series={story.series[0]} since={days?.first ?? ""} empty={story.empty !== null} change={change} deprecated={row.deprecated} />
      )}
      {story.entry ? (
        <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
          {lines.map((s, i) => (
            <li key={s.cohortKey} className="inline-flex min-w-0 max-w-full items-baseline gap-1.5">
              <span aria-hidden className="h-0.75 w-3 shrink-0 self-center rounded-full" style={{ background: colors.get(s.cohortKey) }} />
              <CohortLabelText label={names[i] ?? s.label} className="text-foreground" />
              <span className="font-medium tabular-nums text-foreground">{(s.points.at(-1)?.value ?? 0).toLocaleString()}</span>
            </li>
          ))}
          {lines.length < story.series.length ? <li>{plural(story.series.length - lines.length, "more line")}</li> : null}
        </ul>
      ) : null}
      {story.empty === null ? (
        <StoryChart series={lines} colors={colors} names={story.entry ? names : [usesName]} />
      ) : (
        <FirstPointChart series={lines} colors={colors} names={story.entry ? names : [usesName]} note={previous ? null : FIRST_POINT[story.empty]} />
      )}
    </section>
  );
  return previous ? (
    <div aria-busy="true" className="opacity-60">
      {section}
    </div>
  ) : (
    section
  );
}

/** Holds a uses story's space while its facts load: unseen at first, then a skeleton once the read is slow. */
function StoryPlaceholder({ slow }: { slow: boolean }) {
  return (
    <div aria-hidden className={cn("space-y-1.5", !slow && "invisible")}>
      <div className="h-[0.825rem] w-24 rounded-sm bg-muted" />
      <div className="h-5 w-44 rounded-sm bg-muted" />
      <div className="pb-4.5">
        <div className="rounded-sm bg-muted" style={{ aspectRatio: `${W} / ${heightOf(1)}` }} />
      </div>
    </div>
  );
}

/** "3 components · @acme/ui", as the chart page names a migration of more than two components. */
function countLabel({ components, packageName }: { components: number; packageName: string | null }): string {
  return `${components} components${packageName ? ` · ${packageName}` : ""}`;
}

/**
 * "412 to 370 uses in 3 months", "370 uses, no change in 3 months", or with one point, "370 uses in this scan", then
 * " · −4 since previous scan" for a `change` other than 0, in `deltaTone`'s ink.
 */
function UsesLine({ series, since, empty, change, deprecated }: {
  series: CohortSeries | undefined;
  /** The first day on the chart's axis. */
  since: string;
  empty: boolean;
  change: number;
  deprecated: boolean;
}) {
  const from = series?.points[0]?.value ?? 0;
  const to = series?.points.at(-1)?.value ?? 0;
  const uses = plural(to, "use");
  const [count, rest] = empty ? [uses, " in this scan"] : from === to ? [uses, `, no change since ${since}`] : [`${from.toLocaleString()} to ${uses}`, ` since ${since}`];
  return (
    <p className="text-sm tabular-nums text-muted-foreground">
      <span className="font-medium text-foreground">{count}</span>
      {rest}
      {change !== 0 ? (
        <>
          {" · "}
          <span className={cn("font-medium", deltaTone(change, deprecated))}>{signedCount(change)}</span>
          {" since previous scan"}
        </>
      ) : null}
    </p>
  );
}

/** The story's lines on one axis from 0, spaced by date, each ringed at its end, with the first and last day under it. */
function StoryChart({ series, colors, names }: { series: CohortSeries[]; colors: ReadonlyMap<string, string>; names: string[] }) {
  const H = heightOf(series.length);
  const times = series.flatMap((s) => s.points.map((p) => Date.parse(p.t)));
  const first = Math.min(...times);
  const last = Math.max(...times);
  const max = Math.max(1, ...series.flatMap((s) => s.points.map((p) => p.value)));
  const x = (t: number) => (last === first ? END : ((t - first) / (last - first)) * END);
  const y = scaleY(H, max);
  const days = storyDays(series);
  const label = series
    .map((s, i) => `${names[i] ?? s.label}: ${(s.points[0]?.value ?? 0).toLocaleString()} on ${days?.first}, ${(s.points.at(-1)?.value ?? 0).toLocaleString()} on ${days?.last}`)
    .join(". ")
    .concat(".");
  return (
    <div>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label} className="block h-auto w-full overflow-visible">
        <line x1={0} x2={W} y1={y(max)} y2={y(max)} stroke="var(--border)" strokeDasharray="2 4" vectorEffect="non-scaling-stroke" />
        <line x1={0} x2={W} y1={y(0)} y2={y(0)} stroke="var(--border)" vectorEffect="non-scaling-stroke" />
        {series.map((s) => {
          const end = s.points.at(-1);
          const stroke = colors.get(s.cohortKey);
          return (
            <g key={s.cohortKey}>
              <polyline
                points={s.points.map((p) => `${x(Date.parse(p.t)).toFixed(1)},${y(p.value).toFixed(1)}`).join(" ")}
                fill="none"
                stroke={stroke}
                strokeWidth={2}
                strokeLinejoin="round"
                strokeLinecap="round"
                vectorEffect="non-scaling-stroke"
              />
              {end ? <circle cx={x(Date.parse(end.t))} cy={y(end.value)} r={3.5} fill={stroke} stroke="var(--background)" strokeWidth={2} /> : null}
            </g>
          );
        })}
      </svg>
      <div aria-hidden className="mt-0.5 flex justify-between gap-2 text-xs tabular-nums text-muted-foreground">
        <span>{days?.first}</span>
        <span>{days?.last}</span>
      </div>
    </div>
  );
}

/**
 * A uses story's frame when it has one point: the axis, the point as a dot at the end on the chart's scale, with its
 * day under it, and any `note` inside the frame.
 */
function FirstPointChart({ series, colors, names, note }: { series: CohortSeries[]; colors: ReadonlyMap<string, string>; names: string[]; note: ReactNode }) {
  const points = series.flatMap((s, i) => {
    const point = s.points.at(-1);
    return point ? [{ key: s.cohortKey, name: names[i] ?? s.label, value: point.value, t: point.t }] : [];
  });
  const last = points.at(-1);
  const day = last ? formatDayTick(Date.parse(last.t)) : null;
  const H = heightOf(1);
  const y = scaleY(H, Math.max(1, ...points.map((p) => p.value)));
  const label = points.length > 0 ? `${points.map((p) => `${p.name}: ${p.value.toLocaleString()}`).join(", ")} on ${day}.` : `${names.join(", ")}.`;
  return (
    <div>
      <div className="relative">
        <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label} className="block h-auto w-full overflow-visible">
          <line x1={0} x2={W} y1={y(0)} y2={y(0)} stroke="var(--border)" vectorEffect="non-scaling-stroke" />
          {points.map((p) => (
            <circle key={p.key} cx={END} cy={y(p.value)} r={3.5} fill={colors.get(p.key)} stroke="var(--background)" strokeWidth={2} />
          ))}
        </svg>
        <div className="absolute inset-0 flex items-center pe-10">
          <p className="text-xs text-muted-foreground">{note}</p>
        </div>
      </div>
      <div aria-hidden className="mt-0.5 flex h-4 justify-end text-xs tabular-nums text-muted-foreground">
        {day}
      </div>
    </div>
  );
}

/**
 * A migration's or retirement's change in uses left over the window the story draws, so the readout and the chart
 * cover the same months: the old side's last point less its first. Null with fewer than two points.
 */
function windowChange(story: Story): number | null {
  const old = story.series.find((s) => s.role === "deprecated") ?? story.series[0];
  const first = old?.points[0];
  const last = old?.points.at(-1);
  return story.empty !== null || !first || !last ? null : last.value - first.value;
}
