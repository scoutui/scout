"use client";
import { useMemo } from "react";
import { XAxis, usePlotArea } from "recharts";
import { CHART_TICK_FONT } from "@/components/ui/chart";
import { dayTicks, labelledDays } from "@/lib/dashboard-chart-data";
import { dayTickFormatter } from "@/lib/dashboard-format";

// The least room from the middle of one date to the middle of the next, in px.
const DAY_GAP = 80;

/** The time axis of a chart of `rows`, from `from` or its first scan to its last: the days scanned, as many as fit, with the year as `dayTickFormatter` says. */
export function DayAxis({ rows, from }: { rows: Array<Record<string, string | number>>; from: number | null }) {
  const width = usePlotArea()?.width;
  const ticks = useMemo(() => {
    const days = dayTicks(rows).filter((t) => from === null || t >= from);
    // biome-ignore lint/complexity/useLiteralKeys: index-signature access requires bracket notation (noPropertyAccessFromIndexSignature)
    const times = rows.map((row) => Number(row["ts"]));
    const start = from ?? Math.min(...times);
    const span = Math.max(...times) - start;
    return width === undefined || span <= 0 ? days : labelledDays(days, (t) => ((t - start) / span) * width, DAY_GAP);
  }, [rows, from, width]);
  return (
    <XAxis
      dataKey="ts"
      type="number"
      domain={[from ?? "dataMin", "dataMax"]}
      ticks={ticks}
      tickLine={false}
      axisLine={false}
      tickFormatter={dayTickFormatter(ticks)}
      tick={{ ...CHART_TICK_FONT, fill: "var(--faint)" }}
      tickMargin={14}
      height={40}
      minTickGap={0}
      interval="preserveStartEnd"
    />
  );
}
