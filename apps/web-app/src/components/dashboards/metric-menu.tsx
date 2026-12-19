"use client";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ChevronDown } from "lucide-react";
import type { ChartType, DashboardMetric } from "@scoutui/web-shared";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { METRIC_LABEL } from "@/lib/dashboard-format";

/**
 * What a chart counts, as the chart's own label, with a menu to change it when `onMetricChange` is given. A stacked
 * chart always shows shares, so it has no menu, and a bar chart has no label, because its columns name both.
 */
export function MetricLabel({ chartType, metric, onMetricChange }: { chartType: ChartType; metric: DashboardMetric; onMetricChange?: ((metric: DashboardMetric) => void) | undefined }) {
  if (chartType === "bars") return null;
  if (chartType === "stacked-share" || !onMetricChange) {
    return <p className="flex h-8 items-center text-sm font-semibold">{METRIC_LABEL[chartType === "stacked-share" ? "share" : metric]}</p>;
  }
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button variant="ghost" className="-ms-2.25 gap-1 px-2 font-semibold" />} aria-label={`Show: ${METRIC_LABEL[metric]}`}>
        {METRIC_LABEL[metric]}
        <ChevronDown aria-hidden className="text-muted-foreground" />
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-auto">
        <DropdownMenuRadioGroup aria-label="Metric" value={metric} onValueChange={onMetricChange}>
          {(["count", "share"] as const).map((value) => (
            <DropdownMenuRadioItem key={value} value={value} closeOnClick>
              {METRIC_LABEL[value]}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/**
 * A MetricLabel on a saved chart's page. Switching between count and share needs a server re-projection (share is
 * normalised differently), so a pick goes into the URL as `?metric=` and the page re-renders. The saved chart is not changed.
 */
export function LinkedMetricLabel({ chartType, metric }: { chartType: ChartType; metric: DashboardMetric }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const setMetric = (next: DashboardMetric) => {
    const params = new URLSearchParams(searchParams.toString());
    params.set("metric", next);
    router.replace(`${pathname}?${params.toString()}`, { scroll: false });
  };
  return <MetricLabel chartType={chartType} metric={metric} onMetricChange={setMetric} />;
}
