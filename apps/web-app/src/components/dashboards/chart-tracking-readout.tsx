"use client";
import { useSearchParams } from "next/navigation";
import type { ChartRange, GovernanceTracking } from "@scoutui/web-shared";
import { TrackingReadout } from "@/components/dashboards/tracking-rows";
import { chartRange } from "@/lib/dashboard-chart-data";
import { formatShortDay } from "@/lib/dashboard-format";

/**
 * A migration's or retirement's readout on its chart's page: the change since the first day on the chart at the range
 * it shows. The chart keeps a picked range in the page's link, so the readout follows it there, and opens at `range`.
 */
export function ChartTrackingReadout({ entry, range: initial }: { entry: GovernanceTracking; range: ChartRange }) {
  const range = chartRange(useSearchParams().get("range") ?? undefined) ?? initial;
  const change = entry.change[range] ?? null;
  return <TrackingReadout entry={entry} change={change} since={change ? formatShortDay(change.since) : ""} />;
}
