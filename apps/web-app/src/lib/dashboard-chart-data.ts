import type { ChartRange, CohortRole, CohortSelector, CohortSeries, DashboardConfig, DashboardView, RepoCoverage } from "@scoutui/web-shared";
import { ChartRangeSchema, cohortKey, rangeStart } from "@scoutui/web-shared/client";
import { CHART_ORDER, looksAlike, paletteToken } from "@/lib/chart-palette";
import { formatReposAdded } from "@/lib/dashboard-format";
import type { ChartConfig } from "@/components/ui/chart";

/** True when a view has no series to draw. */
export function isEmptyView(view: DashboardView): boolean {
  return (view.kind === "series" ? view.series : view.points).length === 0;
}

/** Pivot cohort series into recharts rows: one row per timestamp, keyed by cohortKey. */
export function seriesToRows(series: CohortSeries[]): Array<Record<string, string | number>> {
  const byT = new Map<string, Record<string, string | number>>();
  for (const s of series) {
    for (const p of s.points) {
      const row = byT.get(p.t) ?? { t: p.t, ts: Date.parse(p.t) };
      row[s.cohortKey] = p.value;
      byT.set(p.t, row);
    }
  }
  // Sort by the map key (the timestamp): reading `.t` off each row would need
  // bracket notation, which the linter flags.
  return [...byT.entries()].sort(([ka], [kb]) => ka.localeCompare(kb)).map(([, row]) => row);
}

/** A range named in a link's `range` parameter, or null when it names none. */
export function chartRange(raw: string | readonly string[] | undefined): ChartRange | null {
  const parsed = ChartRangeSchema.safeParse(Array.isArray(raw) ? raw[0] : raw);
  return parsed.success ? parsed.data : null;
}

/** Each series from `from` on. A series with points before `from` starts at `from`, with its value then. */
export function seriesFrom(series: CohortSeries[], from: number): CohortSeries[] {
  return series.map((s) => {
    const before = s.points.filter((p) => Date.parse(p.t) < from);
    const after = s.points.filter((p) => Date.parse(p.t) >= from);
    const carried = before[before.length - 1];
    const onEdge = after[0] !== undefined && Date.parse(after[0].t) === from;
    return { ...s, points: carried && !onEdge ? [{ t: new Date(from).toISOString(), value: carried.value }, ...after] : after };
  });
}

/**
 * The view a chart draws at `range`, and where its x-axis starts. A trend or stacked chart draws each series from the
 * range's start on; any other chart draws its whole view.
 */
export function visibleView<V extends DashboardView>(config: DashboardConfig, view: V, range: ChartRange): { view: V; from: number | null } {
  if ((config.chartType !== "trend" && config.chartType !== "stacked-share") || view.kind !== "series") return { view, from: null };
  const from = rangeStart(view.series, range);
  return { view: from === null ? view : { ...view, series: seriesFrom(view.series, from) }, from };
}

/**
 * The series whose label, or the package its label leaves out, holds `query`, ignoring case: a component's name or
 * package, a package or a tag. Null for a blank query or one nothing matches, so a chart searched for nothing still
 * draws every series.
 */
export function searchedSeries<T extends { label: string; packageName?: string | undefined }>(series: readonly T[], query: string): T[] | null {
  const needle = query.trim().toLowerCase();
  if (needle === "") return null;
  const matched = series.filter((s) => s.label.toLowerCase().includes(needle) || (s.packageName?.toLowerCase().includes(needle) ?? false));
  return matched.length === 0 ? null : matched;
}

/** The series a chart over time draws: the one shown on its own, `shown`, or else those `query` matches, or else every series. */
export function shownSeries<T extends { cohortKey: string; label: string }>(series: readonly T[], query: string, shown: string | null): T[] {
  if (shown !== null) return series.filter((s) => s.cohortKey === shown);
  return searchedSeries(series, query) ?? [...series];
}

/** A chart over time drawing only the series `shownSeries` gives; any other view as it is. */
export function shownView<V extends DashboardView>(view: V, query: string, shown: string | null): V {
  return view.kind === "series" ? { ...view, series: shownSeries(view.series, query, shown) } : view;
}

/** One x tick per distinct day (the day's first scan), in epoch ms for the numeric time axis. */
export function dayTicks(rows: Array<Record<string, string | number>>): number[] {
  const seen = new Set<string>();
  const ticks: number[] = [];
  for (const row of rows) {
    // biome-ignore lint/complexity/useLiteralKeys: index-signature access requires bracket notation (noPropertyAccessFromIndexSignature)
    const t = String(row["t"] ?? "");
    // biome-ignore lint/complexity/useLiteralKeys: index-signature access requires bracket notation (noPropertyAccessFromIndexSignature)
    const ts = Number(row["ts"] ?? Number.NaN);
    const day = t.slice(0, 10);
    if (!seen.has(day) && Number.isFinite(ts)) {
      seen.add(day);
      ticks.push(ts);
    }
  }
  return ticks;
}

/** The days an axis has room to label, at least `gap` apart by `xOf`: the first, the last when it fits, and each one between that fits. */
export function labelledDays(days: readonly number[], xOf: (ts: number) => number, gap: number): number[] {
  const first = days[0];
  const last = days.at(-1);
  if (first === undefined || last === undefined) return [];
  const labelled = [first];
  for (const ts of days.slice(1, -1)) {
    if (xOf(ts) - xOf(labelled.at(-1) ?? ts) >= gap && xOf(last) - xOf(ts) >= gap) labelled.push(ts);
  }
  if (xOf(last) - xOf(first) >= gap) labelled.push(last);
  return labelled;
}

/**
 * A tooltip's rows: every series at that scan, largest value first, and `under`, the series under the pointer at `at`,
 * a value on the y-axis. That is the line nearest it, the one later in `payload` where lines share a value, or with `stack`, the
 * band that holds it, with the bands stacked from the bottom in `stack`'s order. No series is under the pointer when
 * there is only one.
 */
export function tooltipRows<T extends { value?: unknown; dataKey?: unknown }>(payload: readonly T[] | undefined, at: number | undefined, stack?: readonly string[]): { rows: T[]; under: T | undefined } {
  const size = (item: T) => (item.value === undefined ? Number.NEGATIVE_INFINITY : Number(item.value));
  const items = payload ?? [];
  const rows = [...items].sort((a, b) => size(b) - size(a));
  if (rows.length < 2 || at === undefined) return { rows, under: undefined };
  if (stack) {
    const bands = stack.flatMap((key) => items.filter((item) => item.dataKey === key));
    let top = 0;
    const under = bands.find((band) => {
      top += Number(band.value ?? 0);
      return at <= top;
    });
    return { rows, under: under ?? bands[bands.length - 1] };
  }
  const distance = (item: T) => (item.value === undefined ? Number.POSITIVE_INFINITY : Math.abs(Number(item.value) - at));
  return { rows, under: items.reduce((best, item) => (distance(item) <= distance(best) ? item : best)) };
}

/**
 * Where a tooltip's list of rows scrolls to, and whether rows lie beyond its top and bottom edges there. The list is
 * `height` tall, holds `content` of rows `pitch` apart and sits at `scrollTop`. With `rowTop`, it scrolls as little as
 * keeps that row and one row either side in view, landing on a row's top edge. Its scrollbar takes `scrollbar` of width
 * beside the rows; `scrollbarRoom` is true when the list scrolls and that is 0, so the scrollbar is drawn over the rows.
 */
export function tooltipListScroll({ scrollTop, height, content, pitch, scrollbar, rowTop }: { scrollTop: number; height: number; content: number; pitch: number; scrollbar: number; rowTop?: number | undefined }): { scrollTop: number; above: boolean; below: boolean; scrollbarRoom: boolean } {
  const fit = rowTop === undefined ? scrollTop : Math.min(Math.max(scrollTop, rowTop + 2 * pitch - height), rowTop - pitch);
  const top = rowTop === undefined ? scrollTop : Math.min(Math.max(0, Math.ceil(fit / pitch) * pitch), Math.max(0, content - height));
  return { scrollTop: top, above: top > 0, below: top + height < content, scrollbarRoom: content > height && scrollbar === 0 };
}

/**
 * Reads the epoch-ms `ts` off the hovered or focused tooltip row, for the numeric
 * time axis. Once the x-axis is numeric, shadcn's `ChartTooltipContent` passes
 * `labelFormatter` a cohort's label (`itemConfig?.label`), not the axis value
 * (the `typeof label === "string"` branch in chart.tsx only fires for a category
 * axis), so the timestamp comes from the hovered row, `payload[0].payload`.
 * Returns `null` when the row is missing or malformed.
 */
export function tooltipRowTimestamp(payload: ReadonlyArray<{ payload?: unknown }> | undefined): number | null {
  const row = payload?.[0]?.payload as Record<string, unknown> | undefined;
  // biome-ignore lint/complexity/useLiteralKeys: index-signature access requires bracket notation (noPropertyAccessFromIndexSignature)
  const ts = Number(row?.["ts"]);
  return Number.isFinite(ts) ? ts : null;
}

/** "3 of 4 repos": how many repos the point at `ts` covers, or null when the chart covers one repo. */
export function repoCoverageAt(coverage: RepoCoverage, ts: number): string | null {
  if (coverage.total <= 1) return null;
  const point = coverage.points.find((p) => Date.parse(p.t) === ts);
  return point ? `${point.repos} of ${coverage.total} repos` : null;
}

/** The times at which a repo joins each line after the line's first point, by cohortKey. */
export function lineJoins(series: CohortSeries[]): Map<string, Set<string>> {
  return new Map(series.map((s) => [s.cohortKey, new Set(s.points.slice(1).filter((p) => p.added?.length).map((p) => p.t))]));
}

/** "checkout added", "checkout and storefront added" or "3 repos added": the repos joining a line at `ts` after its first point. */
export function reposJoiningAt(series: CohortSeries[], ts: number): string | null {
  const repos = [...new Set(series.flatMap((s) => s.points.slice(1).filter((p) => Date.parse(p.t) === ts).flatMap((p) => p.added ?? [])))].sort();
  if (repos.length === 0) return null;
  return repos.length <= 2 ? `${repos.join(" and ")} added` : formatReposAdded(repos.length);
}

/** "3 of 4 repos · checkout added": how many repos the point at `ts` covers, and which repos join `series` there. Null for neither. */
export function scanDetail(coverage: RepoCoverage, series: CohortSeries[], ts: number): string | null {
  return [repoCoverageAt(coverage, ts), reposJoiningAt(series, ts)].filter(Boolean).join(" · ") || null;
}

/**
 * Rescales each row's cohort values to fractions of that row's own total, as
 * recharts' `stackOffset="expand"` would. Done by hand because recharts (3.8.0)
 * applies the `expand` domain to every axis, not just the stacked one:
 * `combineAxisDomain` in `recharts/es6/state/selectors/axisSelectors.js` returns
 * `[0, 1]` even over an explicit numeric domain, which collapses the epoch-ms
 * x-axis and pushes the plot off the canvas.
 */
export function expandRowShares(
  rows: Array<Record<string, string | number>>,
  cohortKeys: string[],
): Array<Record<string, string | number>> {
  return rows.map((row) => {
    const total = cohortKeys.reduce((sum, key) => sum + (Number(row[key]) || 0), 0);
    const next: Record<string, string | number> = { ...row };
    for (const key of cohortKeys) {
      next[key] = total > 0 ? Number(row[key] ?? 0) / total : 0;
    }
    return next;
  });
}

/**
 * ChartConfig keyed by cohortKey, labels only. Charts set each stroke and fill to
 * its `chartColors` value directly, not through `var(--color-<key>)`, because
 * cohort keys contain `:` and `/`, which break generated CSS custom properties.
 */
export function cohortChartConfig(cohorts: Array<{ cohortKey: string; label: string }>): ChartConfig {
  return Object.fromEntries(cohorts.map((c) => [c.cohortKey, { label: c.label }]));
}

export function deprecatedOnlyKeys(selectors: CohortSelector[]): ReadonlySet<string> {
  return new Set(
    selectors
      .filter((s) => (s.kind === "package" || s.kind === "tag") && s.deprecatedOnly === true)
      .map(cohortKey),
  );
}

export const NO_KEYS: ReadonlySet<string> = new Set();

export type ChartCohort = { cohortKey: string; color: string; role?: CohortRole | undefined };

/** Bars in the order the bar chart draws them: largest value first. */
export function barOrder<T extends { value: number }>(bars: T[]): T[] {
  return [...bars].sort((a, b) => b.value - a.value);
}

/** The cohorts a view draws, in the view's order. */
export function drawnChartCohorts(view: DashboardView): Array<ChartCohort & { label: string }> {
  return view.kind === "series" ? view.series : view.points;
}

/**
 * A chart's saved cohorts in saved order, each with the colour and role of its
 * drawn cohort. A saved cohort the view doesn't draw keeps its place with no colour.
 * Drawn cohorts that no selector names, such as a governance chart's deprecated
 * and successor series, follow in drawn order.
 */
export function savedChartCohorts(selectors: CohortSelector[], drawn: ChartCohort[]): ChartCohort[] {
  const byKey = new Map(drawn.map((c) => [c.cohortKey, c]));
  const saved = selectors.map((selector) => {
    const key = cohortKey(selector);
    return byKey.get(key) ?? { cohortKey: key, color: "" };
  });
  const named = new Set(saved.map((c) => c.cohortKey));
  return [...saved, ...drawn.filter((c) => !named.has(c.cohortKey))];
}

/**
 * Each cohort's line colour, by cohortKey. Fixed meanings and tags come first, as
 * `ownColors` gives them. Every other cohort takes the first chart colour that
 * looks like none already placed or, when none is left, the first that looks like
 * neither neighbour.
 */
export function chartColors(cohorts: ChartCohort[]): Map<string, string> {
  const colors = ownColors(cohorts);
  const isFree = (color: string) => ![...colors.values()].some((placed) => looksAlike(placed, color));
  for (const c of cohorts) {
    if (colors.has(c.cohortKey)) continue;
    const free = CHART_ORDER.find(isFree);
    if (free) colors.set(c.cohortKey, free);
  }
  cohorts.forEach((c, i) => {
    if (colors.has(c.cohortKey)) return;
    const neighbours = [cohorts[i - 1], cohorts[i + 1]].flatMap((n) => {
      const color = n ? colors.get(n.cohortKey) : undefined;
      return color ? [color] : [];
    });
    const pick = CHART_ORDER.find((o) => !neighbours.some((n) => looksAlike(n, o))) ?? CHART_ORDER[0];
    if (pick) colors.set(c.cohortKey, pick);
  });
  return colors;
}

/**
 * Each line's colour in a chart over time, by cohortKey, from `cohorts` in saved order. Fixed meanings and tags come
 * first, as `ownColors` gives them. Every other line takes the chart colours none of those wears, in turn, starting
 * again past the last; when tags wear every chart colour, it takes those no fixed meaning looks like.
 */
export function lineColors(cohorts: ChartCohort[]): Map<string, string> {
  const colors = ownColors(cohorts);
  const free = CHART_ORDER.filter((color) => ![...colors.values()].some((placed) => looksAlike(placed, color)));
  const fixed = cohorts.flatMap((c) => fixedColor(c) ?? []);
  const turn = free.length > 0 ? free : CHART_ORDER.filter((color) => !fixed.some((role) => looksAlike(role, color)));
  cohorts
    .filter((c) => !colors.has(c.cohortKey))
    .forEach((c, n) => {
      const color = turn[n % turn.length];
      if (color) colors.set(c.cohortKey, color);
    });
  return colors;
}

/**
 * The colours cohorts own, by cohortKey. Fixed meanings come first: deprecated is orange, successor teal and Local
 * grey. Then each tag, in order, keeps its colour unless a colour already placed looks like it.
 */
function ownColors(cohorts: ChartCohort[]): Map<string, string> {
  const colors = new Map<string, string>();
  for (const c of cohorts) {
    const fixed = fixedColor(c);
    if (fixed) colors.set(c.cohortKey, fixed);
  }
  for (const c of cohorts) {
    if (colors.has(c.cohortKey)) continue;
    const own = paletteToken(c.color);
    if (own && ![...colors.values()].some((placed) => looksAlike(placed, own))) colors.set(c.cohortKey, own);
  }
  return colors;
}

function fixedColor(c: ChartCohort): string | undefined {
  if (c.role === "deprecated") return "var(--viz-deprecated)";
  if (c.role === "successor") return "var(--viz-primary)";
  if (c.cohortKey === "local") return "var(--viz-local)";
  return undefined;
}

/**
 * Which series get the gradient wash under their trend line, in both the overlay
 * chart and the row mini chart. A lone series always does. At 4 or more series
 * none do: overlapping washes turn to mud and look like a stacked area. In
 * between, a deprecated-role series gets none, because over its successor's
 * teal wash it would read as a stacked band of a value nobody plotted.
 */
export function seriesWashes(
  series: Array<{ cohortKey: string; color: string; role?: CohortRole | undefined }>,
): boolean[] {
  if (series.length === 1) return [true];
  if (series.length >= 4) return series.map(() => false);
  return series.map((s) => s.role !== "deprecated");
}
