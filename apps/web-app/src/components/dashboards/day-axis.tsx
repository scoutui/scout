"use client";
import { useMemo } from "react";
import { XAxis, YAxis, usePlotArea } from "recharts";
import { CHART_TICK_FONT } from "@/components/ui/chart";
import { dayTicks, labelledDays } from "@/lib/dashboard-chart-data";
import { dayTickFormatter } from "@/lib/dashboard-format";

/** The height of a chart over time. */
export const CHART_HEIGHT = "h-64 sm:h-81";
/** The width of a chart over time's value axis, in px. */
export const VALUE_AXIS = 48;

// The least room from one date to the next, in px.
const DAY_GAP = 140;

const TICK_TEXT = { ...CHART_TICK_FONT, fill: "var(--muted-foreground)", className: "tabular-nums" };

type TickProps = { x: number | string; y: number | string; payload: { value: number; coordinate: number } };

/** The time axis of a chart of `rows`, from `from` or its first scan to its last: the days scanned, as many as fit, with the year as `dayTickFormatter` says. The labels at the plot's edges stay inside them. */
export function DayAxis({ rows, from }: { rows: Array<Record<string, string | number>>; from: number | null }) {
  const width = usePlotArea()?.width;
  const { ticks, xOf } = useMemo(() => {
    const days = dayTicks(rows).filter((t) => from === null || t >= from);
    // biome-ignore lint/complexity/useLiteralKeys: index-signature access requires bracket notation (noPropertyAccessFromIndexSignature)
    const times = rows.map((row) => Number(row["ts"]));
    const start = from ?? Math.min(...times);
    const end = Math.max(...times);
    const xOf = (t: number) => ((t - start) / (end - start)) * (width ?? 0);
    return { ticks: width === undefined || end <= start ? days : labelledDays(days, xOf, DAY_GAP), xOf };
  }, [rows, from, width]);
  const label = dayTickFormatter(ticks);
  return (
    <XAxis
      dataKey="ts"
      type="number"
      domain={[from ?? "dataMin", "dataMax"]}
      ticks={ticks}
      tickLine={false}
      axisLine={false}
      tick={({ x, y, payload: { value } }: TickProps) => (
        <text
          {...TICK_TEXT}
          x={x}
          y={y}
          textAnchor={xOf(value) < DAY_GAP / 4 ? "start" : (width ?? 0) - xOf(value) < DAY_GAP / 4 ? "end" : "middle"}
        >
          {label(value)}
        </text>
      )}
      tickMargin={22}
      height={36}
      interval={0}
    />
  );
}

/** The value axis of a chart over time, its labels at the chart's left edge. `ticks` sets its values, from 0 to 1. */
export function ValueAxis({ ticks, tickCount, format }: { ticks?: number[]; tickCount?: number; format: (value: number) => string }) {
  return (
    <YAxis
      tickLine={false}
      axisLine={false}
      width={VALUE_AXIS}
      {...(ticks ? { ticks, domain: [0, 1] } : {})}
      {...(tickCount ? { tickCount } : {})}
      tick={({ payload }: TickProps) => (
        <text {...TICK_TEXT} x={0} y={payload.coordinate} dy={4}>
          {format(payload.value)}
        </text>
      )}
    />
  );
}
