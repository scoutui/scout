"use client";
import { useState } from "react";
import type { ChangeByRange, ChartRange, DashboardConfig, DashboardView } from "@scoutui/web-shared";
import { chartStart, rangeStart } from "@scoutui/web-shared/client";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { chartColors, deprecatedOnlyKeys, drawnChartCohorts, isEmptyView, lineColors, savedChartCohorts, visibleView } from "@/lib/dashboard-chart-data";
import { useShowChart } from "./chart-export-context";
import { CohortBarChart } from "./cohort-bar-chart";
import { CohortShareOverTime } from "./cohort-share-over-time";
import { CohortTable } from "./cohort-table";
import { CohortTrendChart } from "./cohort-trend-chart";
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
 * A chart over time draws `range`; with `onRangeChange` it offers the range presets
 * once its scans span more than the shortest one. A trend chart with `change` lists its series in a table with each
 * one's change since the day the chart starts at `range`; `paths` tells same-named components apart there. On a
 * `migration` chart, each change is coloured by the way its line's role should move. With `onQueryChange`, the
 * table's search is `query`, and a trend chart draws only the series it matches. With `onShownChange`, the line a
 * trend chart shows on its own is `shown`. A chart over time colours its lines with `lineColors`, any other chart with
 * `chartColors`. `title` names a plotted chart for assistive tech. With `used`, a trend chart's table lists the
 * components one repo still uses behind each line.
 */
export function DashboardChart({
  title,
  config,
  view,
  showLegend = true,
  range = "all",
  onRangeChange,
  change,
  migration = false,
  paths,
  query,
  onQueryChange,
  shown,
  onShownChange,
  used,
}: {
  title: string;
  config: DashboardConfig;
  view: DashboardView;
  showLegend?: boolean;
  range?: ChartRange;
  onRangeChange?: (range: ChartRange) => void;
  change?: ChangeByRange | undefined;
  migration?: boolean | undefined;
  paths?: Readonly<Record<string, string>> | undefined;
  query?: string;
  onQueryChange?: (query: string) => void;
  shown?: string | null | undefined;
  onShownChange?: ((cohortKey: string | null) => void) | undefined;
  used?: SeriesComponents | undefined;
}) {
  if (isEmptyView(view)) {
    return <p className="py-6 text-center text-sm text-muted-foreground">Couldn't find the components in this chart.</p>;
  }
  const cohorts = savedChartCohorts(config.cohorts, drawnChartCohorts(view));
  const deprecatedOnly = deprecatedOnlyKeys(config.cohorts);
  if (config.chartType === "trend" || config.chartType === "stacked-share") {
    if (view.kind !== "series") return <ChartFallback />;
    const colors = lineColors(cohorts);
    const { view: visible, from } = visibleView(config, view, range);
    const presets = onRangeChange && rangeStart(view.series, "3m") !== null;
    const since = chartStart(view.series, range);
    const shownChange = change?.[range];
    return (
      <div>
        {presets ? (
          <div className="mb-3 flex justify-end">
            <ToggleGroup
              value={[range]}
              onValueChange={(v) => {
                const next = RANGES.find((r) => r.value === v[0]);
                if (next) onRangeChange(next.value);
              }}
              variant="outline"
              size="sm"
              multiple={false}
              aria-label="Date range"
            >
              {RANGES.map((r) => (
                <ToggleGroupItem key={r.value} value={r.value}>
                  {r.label}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          </div>
        ) : null}
        {config.chartType === "trend" ? (
          <CohortTrendChart title={title} series={visible.series} coverage={view.coverage} colors={colors} deprecatedOnly={deprecatedOnly} metric={config.metric} showLegend={showLegend} from={from} change={shownChange && since !== null ? { since, byKey: shownChange, byRole: migration } : undefined} paths={paths} query={query} onQueryChange={onQueryChange} shown={shown} onShownChange={onShownChange} used={used} />
        ) : (
          <CohortShareOverTime title={title} series={visible.series} coverage={view.coverage} colors={colors} deprecatedOnly={deprecatedOnly} showLegend={showLegend} from={from} />
        )}
      </div>
    );
  }
  const colors = chartColors(cohorts);
  if (config.chartType === "table") {
    return view.kind === "table" ? <CohortTable points={view.points} change={view.change} colors={colors} deprecatedOnly={deprecatedOnly} metric={config.metric} /> : <ChartFallback />;
  }
  if (view.kind !== "snapshot") return <ChartFallback />;
  return config.chartType === "bars" ? <CohortBarChart title={title} points={view.points} colors={colors} deprecatedOnly={deprecatedOnly} metric={config.metric} /> : <ChartFallback />;
}

/**
 * A DashboardChart on a chart's own page: it opens at `range`, a picked range goes into the page's link, and the chart
 * at the range on screen, narrowed by its table's search or to a line shown on its own, is offered for export.
 */
export function LinkedDashboardChart({
  title,
  config,
  view,
  range: initial,
  change,
  migration,
  paths,
  used,
}: {
  title: string;
  config: DashboardConfig;
  view: DashboardView;
  range: ChartRange;
  change?: ChangeByRange | undefined;
  migration?: boolean | undefined;
  paths?: Readonly<Record<string, string>> | undefined;
  used?: SeriesComponents | undefined;
}) {
  const [range, setRange] = useState(initial);
  const [query, setQuery] = useState("");
  const [shown, setShown] = useState<string | null>(null);
  useShowChart({ config, view, range, query, shown, paths });
  const pick = (next: ChartRange) => {
    setRange(next);
    const url = new URL(window.location.href);
    url.searchParams.set("range", next);
    window.history.replaceState(null, "", url);
  };
  return <DashboardChart title={title} config={config} view={view} range={range} onRangeChange={pick} change={change} migration={migration} paths={paths} query={query} onQueryChange={setQuery} shown={shown} onShownChange={setShown} used={used} />;
}

function ChartFallback() {
  // A (chartType, view.kind) mismatch shows this rather than a blank panel.
  return (
    <p className="py-6 text-center text-sm text-muted-foreground">
      This chart has no data yet.
    </p>
  );
}
