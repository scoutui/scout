"use client";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ChevronDown } from "lucide-react";
import type { DashboardMetric } from "@scoutui/web-shared";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { METRIC_LABEL } from "@/lib/dashboard-format";

/**
 * A saved chart's metric, as the chart's own label and a menu to change it. Switching between count and share needs a
 * server re-projection (share is normalised differently), so the menu writes `?metric=` to the URL and the server page
 * re-renders. The saved chart is not changed.
 */
export function MetricMenu({ metric }: { metric: DashboardMetric }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const setMetric = (next: DashboardMetric) => {
    const params = new URLSearchParams(searchParams.toString());
    params.set("metric", next);
    router.replace(`${pathname}?${params.toString()}`, { scroll: false });
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button variant="ghost" className="-ms-2.25 gap-1 px-2 font-semibold" />} aria-label={`Show: ${METRIC_LABEL[metric]}`}>
        {METRIC_LABEL[metric]}
        <ChevronDown aria-hidden className="text-muted-foreground" />
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-auto">
        <DropdownMenuRadioGroup aria-label="Metric" value={metric} onValueChange={setMetric}>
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
