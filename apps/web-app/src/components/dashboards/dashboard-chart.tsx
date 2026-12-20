"use client";
import { type ReactNode, useState } from "react";
import type { ChangeByRange, ChartRange, DashboardConfig, DashboardView } from "@scoutui/web-shared";
import { chartStart, rangeStart } from "@scoutui/web-shared/client";
import { Switcher } from "@/components/ui/switcher";
import { type LineSlots, barColors, chartLines, deprecatedOnlyKeys, drawnChartCohorts, drawnKeys, isEmptyView, lineColors, savedChartCohorts, tickLine, visibleView } from "@/lib/dashboard-chart-data";
import { useShowChart } from "./chart-export-context";
import { CohortBarChart } from "./cohort-bar-chart";
import { CohortShareOverTime } from "./cohort-share-over-time";
import { CohortTable } from "./cohort-table";
import { CohortTrendChart } from "./cohort-trend-chart";
import { LinkedMetricLabel, MetricLabel } from "./metric-menu";
import type { SeriesComponents } from "./trend-legend-table";

const RANGES: Array<{ value: ChartRange; label: string }> = [
  { value: "3m", label: "3 months" },
  { value: "6m", label: "6 months" },
  { value: "1y", label: "1 year" },
  { value: "all", label: "All" },
];

/**
 * Dispatch a (chartType, view) pair to the matching chart. `trend` and
 * `stacked-share` consume the over-time series; `table` consumes the snapshot and
 * each cohort's change; `bars` consumes the snapshot. Client-side so it
 * can be rendered both from server pages (view route) and the builder's preview.
 * `label` names what the chart counts, above it. A chart over time draws `range`; with `onRangeChange` it offers the range presets
 * once its scans span more than the shortest one. A trend chart with `change` lists its series in a table with each
 * one's change since the day the chart starts at `range`; `paths` tells same-named components apart there. On a
 * `migration` chart, each change is coloured by the way its line's role should move. With `onShownChange`, the line a
 * trend chart shows on its own is `shown`. A chart over time draws the lines `drawnKeys` gives from `lines`, the saved
 * ones unless given, coloured by `lineColors`; when `chartLines` says, its table ticks which, and with `onLinesChange`
 * the ticks are `lines`. Any other chart colours its bars with `barColors`. `title` names a plotted chart for assistive tech. `compact` draws a trend chart short and unnamed. With `used`, a trend chart's table lists the
 * components one repo still uses behind each line.
 */
export function DashboardChart({
  title,
  label,
  config,
  view,
  showLegend = true,
  range = "all",
  onRangeChange,
  change,
  migration = false,
  paths,
  shown,
  onShownChange,
  used,
  compact,
  lines: linesProp,
  onLinesChange,
}: {
  title: string;
  label?: ReactNode;
  config: DashboardConfig;
  view: DashboardView;
  showLegend?: boolean;
  range?: ChartRange;
  onRangeChange?: (range: ChartRange) => void;
  change?: ChangeByRange | undefined;
  migration?: boolean | undefined;
  paths?: Readonly<Record<string, string>> | undefined;
  shown?: string | null | undefined;
  onShownChange?: ((cohortKey: string | null) => void) | undefined;
  used?: SeriesComponents | undefined;
  compact?: boolean;
  lines?: LineSlots | undefined;
  onLinesChange?: ((lines: (string | null)[]) => void) | undefined;
}) {
  const [ownLines, setOwnLines] = useState<LineSlots | undefined>(undefined);
  if (isEmptyView(view)) {
    return <p className="py-6 text-center text-sm text-muted-foreground">Couldn't find the components in this chart.</p>;
  }
  const drawn = drawnChartCohorts(view);
  const cohorts = savedChartCohorts(config.cohorts, drawn);
  const deprecatedOnly = deprecatedOnlyKeys(config.cohorts);
  if (config.chartType === "trend" || config.chartType === "stacked-share") {
    if (view.kind !== "series") return <ChartFallback />;
    const lines = (onLinesChange ? undefined : ownLines) ?? linesProp ?? config.lines;
    const lined = chartLines(cohorts, drawn);
    const colors = lineColors(lined.cohorts, lines);
    const ticks = lined.ticks ? { drawn: drawnKeys(lined.cohorts, lines), onTick: (key: string) => (onLinesChange ?? setOwnLines)(tickLine(lined.cohorts, lines, key)) } : undefined;
    const { view: visible, from } = visibleView(config, view, range);
    const since = chartStart(view.series, range);
    const shownChange = change?.[range];
    return (
      <div>
        <ChartHeading label={label} view={view} range={range} onRangeChange={onRangeChange} />
        {config.chartType === "trend" ? (
          <CohortTrendChart title={title} series={visible.series} coverage={view.coverage} colors={colors} deprecatedOnly={deprecatedOnly} metric={config.metric} showLegend={showLegend} from={from} change={shownChange && since !== null ? { since, byKey: shownChange, byRole: migration } : undefined} paths={paths} shown={shown} onShownChange={onShownChange} used={used} compact={compact ?? false} lines={ticks} />
        ) : (
          <CohortShareOverTime title={title} series={visible.series} coverage={view.coverage} colors={colors} deprecatedOnly={deprecatedOnly} showLegend={showLegend} from={from} lines={ticks} />
        )}
      </div>
    );
  }
  const colors = barColors(cohorts);
  if (config.chartType === "table") {
    return view.kind === "table" ? (
      <div>
        {label ? <div className="mb-2 flex">{label}</div> : null}
        <CohortTable points={view.points} change={view.change} colors={colors} deprecatedOnly={deprecatedOnly} metric={config.metric} />
      </div>
    ) : (
      <ChartFallback />
    );
  }
  if (view.kind !== "snapshot") return <ChartFallback />;
  return config.chartType === "bars" ? <CohortBarChart title={title} points={view.points} colors={colors} deprecatedOnly={deprecatedOnly} /> : <ChartFallback />;
}

/** The row above a chart: its `label`, and with `onRangeChange` the range presets once its scans span more than the shortest one. */
export function ChartHeading({ label, view, range, onRangeChange }: { label?: ReactNode; view?: DashboardView | undefined; range: ChartRange; onRangeChange?: ((range: ChartRange) => void) | undefined }) {
  const presets = onRangeChange && view?.kind === "series" && rangeStart(view.series, "3m") !== null;
  if (!label && !presets) return null;
  return (
    <div className="mb-4 flex flex-col items-start gap-2 sm:flex-row sm:items-center">
      {label}
      {presets ? <Switcher aria-label="Date range" value={range} onValueChange={onRangeChange} options={RANGES} className="max-sm:w-full sm:ms-auto" /> : null}
    </div>
  );
}

/**
 * A DashboardChart on a chart's own page, labelled as `MetricLabel` says, with a menu to change it under `pickMetric`. It opens
 * at `range`, a picked range goes into the page's link, and the chart at the range on screen, with the lines ticked in
 * its table or a line shown on its own, is offered for export. The ticks start as saved and stay on this page.
 */
export function LinkedDashboardChart({
  title,
  pickMetric,
  config,
  view,
  range: initial,
  change,
  migration,
  paths,
  used,
}: {
  title: string;
  pickMetric: boolean;
  config: DashboardConfig;
  view: DashboardView;
  range: ChartRange;
  change?: ChangeByRange | undefined;
  migration?: boolean | undefined;
  paths?: Readonly<Record<string, string>> | undefined;
  used?: SeriesComponents | undefined;
}) {
  const [range, setRange] = useState(initial);
  const [shown, setShown] = useState<string | null>(null);
  const [lines, setLines] = useState<LineSlots | undefined>(config.lines);
  useShowChart({ config, view, range, shown, lines, paths });
  const pick = (next: ChartRange) => {
    setRange(next);
    const url = new URL(window.location.href);
    url.searchParams.set("range", next);
    window.history.replaceState(null, "", url);
  };
  const Label = pickMetric && (config.chartType === "trend" || config.chartType === "table") ? LinkedMetricLabel : MetricLabel;
  const label = config.chartType === "bars" ? null : <Label chartType={config.chartType} metric={config.metric} />;
  return <DashboardChart title={title} label={label} config={config} view={view} range={range} onRangeChange={pick} change={change} migration={migration} paths={paths} shown={shown} onShownChange={setShown} used={used} lines={lines} onLinesChange={setLines} />;
}

function ChartFallback() {
  // A (chartType, view.kind) mismatch shows this rather than a blank panel.
  return (
    <p className="py-6 text-center text-sm text-muted-foreground">
      This chart has no data yet.
    </p>
  );
}
