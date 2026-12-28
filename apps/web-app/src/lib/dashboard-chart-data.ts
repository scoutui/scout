import type { ChartRange, ChartType, CohortRole, CohortSelector, CohortSeries, DashboardConfig, DashboardMetric, DashboardView, RepoCoverage } from "@scoutui/web-shared";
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
 * package, a package or a tag. Null for a blank query or one nothing matches.
 */
export function searchedSeries<T extends { label: string; packageName?: string | undefined }>(series: readonly T[], query: string): T[] | null {
  const needle = query.trim().toLowerCase();
  if (needle === "") return null;
  const matched = series.filter((s) => s.label.toLowerCase().includes(needle) || (s.packageName?.toLowerCase().includes(needle) ?? false));
  return matched.length === 0 ? null : matched;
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
 * its `lineColors` or `barColors` value directly, not through `var(--color-<key>)`, because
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

/** The metric a chart counts: a stacked chart always shows shares, and a bar chart counts uses and gives each bar's share beside them. */
export function chartMetric(chartType: ChartType, metric: DashboardMetric): DashboardMetric {
  if (chartType === "stacked-share") return "share";
  return chartType === "bars" ? "count" : metric;
}

const DEPRECATED = "var(--viz-deprecated)";

export type ChartCohort = { cohortKey: string; color: string; role?: CohortRole | undefined };

/** Bars in the order the bar chart draws them: largest value first. */
export function barOrder<T extends { value: number | null }>(bars: T[]): T[] {
  return [...bars].sort((a, b) => (b.value ?? -1) - (a.value ?? -1));
}

/** The cohorts a view draws, in the view's order. */
export function drawnChartCohorts(view: DashboardView): Array<ChartCohort & { label: string }> {
  return view.kind === "series" ? view.series : view.points;
}

/**
 * A chart's saved cohorts in saved order, each with the colour and role of its
 * drawn cohort, then any drawn cohort none of them names. A saved cohort the view doesn't
 * draw keeps its place with no colour.
 * A governance chart's selectors name none of the series it draws, so those come
 * alone, in drawn order.
 */
export function savedChartCohorts(selectors: CohortSelector[], drawn: ChartCohort[]): ChartCohort[] {
  const byKey = new Map(drawn.map((c) => [c.cohortKey, c]));
  if (!selectors.some((selector) => byKey.has(cohortKey(selector)))) return drawn;
  const saved = selectors.map((selector) => {
    const key = cohortKey(selector);
    return byKey.get(key) ?? { cohortKey: key, color: "" };
  });
  const named = new Set(saved.map((c) => c.cohortKey));
  return [...saved, ...drawn.filter((c) => !named.has(c.cohortKey))];
}

/** Each bar's colour in a chart of the latest scans, by cohortKey: teal, or orange for a deprecated cohort. */
export function barColors(cohorts: ChartCohort[]): Map<string, string> {
  return new Map(cohorts.map((c) => [c.cohortKey, c.role === "deprecated" ? DEPRECATED : "var(--viz-primary)"]));
}

/** The most lines a chart over time draws. */
export const LINE_LIMIT = 5;

/**
 * The lines a chart over time draws, one cohortKey per colour slot and null for an empty one. Slot n draws in
 * `CHART_ORDER[n]`, but a deprecated or Local line holds a slot and keeps its own colour.
 */
export type LineSlots = readonly (string | null)[];

/**
 * The slots a chart over time draws with `lines` saved: a key no longer in `cohorts` leaves its slot empty. With no
 * `lines`, or none still drawn, the first five cohorts, a successor among the rest in place of the fifth, each in the
 * colour `turnColors` gives it. A chart of five or fewer draws every cohort: one with no slot takes an empty one,
 * a tag first in its own colour's.
 */
export function lineSlots(cohorts: readonly ChartCohort[], lines: LineSlots | undefined): (string | null)[] {
  const keys = new Set(cohorts.map((c) => c.cohortKey));
  const saved = Array.from({ length: LINE_LIMIT }, (_, n) => lines?.[n] ?? null);
  const slots = saved.map((key, n) => (key !== null && keys.has(key) && saved.indexOf(key) === n ? key : null));
  if (slots.every((key) => key === null)) return defaultSlots(cohorts);
  if (cohorts.length <= LINE_LIMIT) {
    const undrawn = cohorts.filter((c) => !slots.includes(c.cohortKey));
    for (const c of [...undrawn.filter((c) => ownSlot(c) >= 0), ...undrawn.filter((c) => ownSlot(c) < 0)]) {
      slots[freeSlot(slots, c)] = c.cohortKey;
    }
  }
  return slots;
}

/**
 * The cohorts of a chart over time that take lines, of `cohorts` in saved order, and whether its table ticks which of
 * them are drawn. Past LINE_LIMIT cohorts, one that isn't among the `drawn` cohorts takes no line; the table ticks
 * when more than LINE_LIMIT take lines.
 */
export function chartLines(cohorts: readonly ChartCohort[], drawn: readonly ChartCohort[]): { cohorts: ChartCohort[]; ticks: boolean } {
  const keys = new Set(drawn.map((c) => c.cohortKey));
  const lined = cohorts.length > LINE_LIMIT ? cohorts.filter((c) => keys.has(c.cohortKey)) : [...cohorts];
  return { cohorts: lined, ticks: lined.length > LINE_LIMIT };
}

/** The cohortKeys a chart over time draws, in `cohorts`' order. */
export function drawnKeys(cohorts: readonly ChartCohort[], lines: LineSlots | undefined): string[] {
  const slots = lineSlots(cohorts, lines);
  return cohorts.filter((c) => slots.includes(c.cohortKey)).map((c) => c.cohortKey);
}

/**
 * Each drawn line's colour in a chart over time, by cohortKey, in `cohorts`' order: orange for deprecated, grey for
 * Local, and otherwise the chart colour of its slot in `lineSlots`.
 */
export function lineColors(cohorts: ChartCohort[], lines?: LineSlots): Map<string, string> {
  const slots = lineSlots(cohorts, lines);
  const colors = new Map<string, string>();
  for (const c of cohorts) {
    const n = slots.indexOf(c.cohortKey);
    const color = n < 0 ? undefined : (fixedColor(c) ?? CHART_ORDER[n]);
    if (color) colors.set(c.cohortKey, color);
  }
  return colors;
}

/**
 * `lines` with `key` ticked or unticked. Unticking empties its slot, unless it's the last line drawn. Ticking puts it
 * in an empty slot, a tag in its own colour's when that's empty, or changes nothing when all five are full.
 */
export function tickLine(cohorts: readonly ChartCohort[], lines: LineSlots | undefined, key: string): (string | null)[] {
  const slots = lineSlots(cohorts, lines);
  const at = slots.indexOf(key);
  if (at >= 0) {
    if (slots.filter((k) => k !== null).length > 1) slots[at] = null;
    return slots;
  }
  const cohort = cohorts.find((c) => c.cohortKey === key);
  const free = cohort ? freeSlot(slots, cohort) : -1;
  if (free >= 0) slots[free] = key;
  return slots;
}

/** The key of a stacked chart's band that holds every series it doesn't draw. */
export const OTHERS_KEY = "others";

/** The name and colour of a stacked chart's band that holds every series it doesn't draw. */
export const OTHERS = { label: "Everything else", color: "var(--viz-other)" };

/**
 * A stacked chart's bands, bottom first: the `drawn` series in `series`' order, then, when some of `series` aren't
 * drawn, an Everything else band, keyed `OTHERS_KEY`, holding their sum at each scan. `expandRowShares` over the bands
 * divides over every series.
 */
export function stackBands(series: readonly CohortSeries[], drawn: readonly string[]): CohortSeries[] {
  const shown = series.filter((s) => drawn.includes(s.cohortKey));
  const rest = series.filter((s) => !drawn.includes(s.cohortKey));
  if (rest.length === 0) return shown;
  const points = seriesToRows([...series]).map(({ t, ...row }) => ({ t: String(t), value: rest.reduce((sum, s) => sum + (Number(row[s.cohortKey]) || 0), 0) }));
  return [...shown, { cohortKey: OTHERS_KEY, label: OTHERS.label, color: "", points }];
}

/**
 * The slots a chart over time draws with none saved: the first five cohorts, a successor among the rest in place of
 * the fifth. Each line takes the slot of the colour `turnColors` gives it; deprecated and Local lines take the slots
 * left, in order.
 */
function defaultSlots(cohorts: readonly ChartCohort[]): (string | null)[] {
  const first = cohorts.slice(0, LINE_LIMIT);
  const successor = first.some((c) => c.role === "successor") ? undefined : cohorts.find((c) => c.role === "successor");
  const five = successor ? [...first.slice(0, -1), successor] : first;
  const colors = turnColors(five);
  const slots: (string | null)[] = Array.from({ length: LINE_LIMIT }, () => null);
  const left: ChartCohort[] = [];
  for (const c of five) {
    const n = CHART_ORDER.indexOf(colors.get(c.cohortKey) ?? "");
    if (n >= 0 && slots[n] === null) slots[n] = c.cohortKey;
    else left.push(c);
  }
  for (const c of left) slots[slots.indexOf(null)] = c.cohortKey;
  return slots;
}

/** The slot of a tag's own colour, or -1 for any other cohort. */
function ownSlot(c: ChartCohort): number {
  return CHART_ORDER.indexOf(paletteToken(c.color) ?? "");
}

/** The empty slot `c` takes: its own colour's when that's empty, else the first empty one, or -1 when all are full. */
function freeSlot(slots: readonly (string | null)[], c: ChartCohort): number {
  const own = ownSlot(c);
  return own >= 0 && slots[own] === null ? own : slots.indexOf(null);
}

/**
 * Each line's colour by cohortKey, from `cohorts` in saved order. Deprecated, Local and tags come first, as
 * `ownColors` gives them. The other lines take the chart colours none of those wears, then the rest, in turn.
 */
function turnColors(cohorts: readonly ChartCohort[]): Map<string, string> {
  const colors = ownColors(cohorts);
  const free = CHART_ORDER.filter((color) => ![...colors.values()].some((placed) => looksAlike(placed, color)));
  const turn = [...free, ...CHART_ORDER.filter((color) => !free.includes(color))];
  cohorts
    .filter((c) => !colors.has(c.cohortKey))
    .forEach((c, n) => {
      const color = turn[n % turn.length];
      if (color) colors.set(c.cohortKey, color);
    });
  return colors;
}

/**
 * The colours cohorts own, by cohortKey: deprecated is orange and Local grey, then each tag, in order, keeps its
 * colour unless a colour already placed looks like it.
 */
function ownColors(cohorts: readonly ChartCohort[]): Map<string, string> {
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
  if (c.role === "deprecated") return DEPRECATED;
  if (c.cohortKey === "local") return "var(--viz-local)";
  return undefined;
}
