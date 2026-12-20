"use client";
import { useMemo, useState } from "react";
import { Area, AreaChart, CartesianGrid } from "recharts";
import type { CohortSeries, RepoCoverage } from "@scoutui/web-shared";
import { ChartContainer, ChartTooltip } from "@/components/ui/chart";
import { NO_KEYS, OTHERS, OTHERS_KEY, cohortChartConfig, expandRowShares, seriesToRows, stackBands } from "@/lib/dashboard-chart-data";
import { formatPct, sharedPackage } from "@/lib/dashboard-format";
import { cn } from "@/lib/utils";
import { CohortShareBar, type ShareSegment } from "./cohort-share-bar";
import { ScanTooltip } from "./cohort-trend-chart";
import { CHART_HEIGHT, DayAxis, ValueAxis } from "./day-axis";
import { type LineTicks, TrendLegendTable } from "./trend-legend-table";
import { useLineMotion } from "./use-line-motion";
import { usePinnedTooltip } from "./use-pinned-tooltip";

/**
 * Share over time: a 100%-stacked area over scans, where each band is a cohort's
 * share of the in-scope total at that scan. The latest scan's mix sits above as a
 * share bar whose labelled row is the legend and highlights a band on hover. With
 * fewer than two scans only the bar renders. With `from`, the x-axis starts there. `expandRowShares` renormalises each
 * timestamp itself rather than using Recharts' `stackOffset="expand"` (see its doc),
 * so overlapping series that double-count still fill exactly 100%. `title` names the chart for assistive tech. With
 * `lines`, only `lines.drawn` have bands of their own, and one Everything else band holds the rest, each a share of every
 * series; with `showLegend` too, a table under the chart ticks which series are drawn and lists each one's latest share
 * as the share bar gives it.
 */
export function CohortShareOverTime({
  title,
  series,
  coverage,
  colors,
  deprecatedOnly = NO_KEYS,
  showLegend = true,
  from = null,
  lines,
}: {
  title: string;
  series: CohortSeries[];
  coverage: RepoCoverage;
  colors: ReadonlyMap<string, string>;
  deprecatedOnly?: ReadonlySet<string>;
  showLegend?: boolean;
  from?: number | null;
  lines?: LineTicks | undefined;
}) {
  const motion = useLineMotion(String(from));
  const [hovered, setHovered] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const pin = usePinnedTooltip();

  const rows = useMemo(() => seriesToRows(series), [series]);
  const drawn = lines?.drawn;
  const { bands, stack, shareRows, latest, listed } = useMemo(() => {
    const bands = stackBands(series, drawn ?? series.map((s) => s.cohortKey));
    const stack = bands.map((s) => s.cohortKey);
    const latestOf = (s: CohortSeries) => s.points[s.points.length - 1]?.value ?? 0;
    const total = series.reduce((sum, s) => sum + latestOf(s), 0);
    const rest = series.filter((s) => !stack.includes(s.cohortKey));
    const latest: ShareSegment[] = bands.map((s) => ({
      cohortKey: s.cohortKey,
      label: s.label,
      value: s.cohortKey === OTHERS_KEY ? rest.reduce((sum, r) => sum + latestOf(r), 0) : latestOf(s),
      role: s.role,
      deprecatedOnly: deprecatedOnly.has(s.cohortKey),
    }));
    const listed = series.map((s) => ({ ...s, points: s.points.map((p, n) => (n === s.points.length - 1 ? { ...p, value: total > 0 ? p.value / total : 0 } : p)) }));
    return { bands, stack, shareRows: expandRowShares(seriesToRows(bands), stack), latest, listed };
  }, [series, drawn, deprecatedOnly]);
  const bandColors = useMemo(() => new Map([...colors, [OTHERS_KEY, OTHERS.color]]), [colors]);
  const lit = hovered === null || stack.includes(hovered) ? hovered : OTHERS_KEY;

  if (rows.length < 2) {
    return <CohortShareBar points={latest} colors={bandColors} />;
  }
  const config = cohortChartConfig(bands);
  const shared = sharedPackage(series.map((s) => s.label));

  return (
    <div className="space-y-4">
      <CohortShareBar points={latest} colors={bandColors} hovered={lit} {...(showLegend ? { onHover: setHovered } : {})} />

      <ChartContainer ref={pin.ref} onKeyDown={pin.onKeyDown} config={config} className={cn(CHART_HEIGHT, "w-full", pin.className)}>
        <AreaChart title={title} data={shareRows} margin={{ left: 0, right: 4, top: 8, bottom: 0 }} onClick={pin.onClick}>
          <CartesianGrid vertical={false} stroke="var(--border)" />
          <DayAxis rows={rows} from={from} />
          <ValueAxis ticks={[0, 0.25, 0.5, 0.75, 1]} format={(v) => `${Math.round(v * 100)}%`} />
          <ChartTooltip
            cursor={{ stroke: "var(--border)", strokeWidth: 1 }}
            isAnimationActive={false}
            trigger={pin.pinned ? "click" : "hover"}
            wrapperStyle={{ zIndex: 10, pointerEvents: pin.pinned ? "auto" : "none" }}
            content={(props) => (
              <ScanTooltip
                {...props}
                from={from}
                coverage={coverage}
                series={bands}
                config={config}
                shared={shared}
                deprecatedOnly={deprecatedOnly}
                pinned={pin.pinned}
                format={formatPct}
                stack={stack}
              />
            )}
          />
          {bands.map((s) => {
            const color = bandColors.get(s.cohortKey) ?? "";
            const dimmed = lit !== null && lit !== s.cohortKey;
            return (
              <Area
                key={`${stack.join()}:${s.cohortKey}`}
                type="linear"
                dataKey={s.cohortKey}
                stackId="share"
                stroke={color}
                strokeWidth={2}
                strokeLinecap="round"
                fill={color}
                fillOpacity={dimmed ? 0.08 : 0.3}
                strokeOpacity={dimmed ? 0.25 : 1}
                className="transition-opacity"
                activeDot={{ r: 4, strokeWidth: 2, stroke: "var(--background)" }}
                {...motion}
              />
            );
          })}
        </AreaChart>
      </ChartContainer>
      {showLegend && lines ? (
        <TrendLegendTable series={listed} colors={colors} deprecatedOnly={deprecatedOnly} metric="share" query={query} onQueryChange={setQuery} shown={null} onHover={setHovered} lines={lines} />
      ) : null}
    </div>
  );
}
