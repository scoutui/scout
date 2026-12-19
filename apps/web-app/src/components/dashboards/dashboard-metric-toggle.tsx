"use client";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import type { DashboardMetric } from "@scoutui/web-shared";
import { Switcher } from "@/components/ui/switcher";

/**
 * Switching between count and share needs a server re-projection (share is
 * normalised differently), so the toggle writes `?metric=` to the URL and the server
 * page re-renders. The saved chart is not changed.
 */
export function DashboardMetricToggle({ metric }: { metric: DashboardMetric }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const setMetric = (next: DashboardMetric) => {
    const params = new URLSearchParams(searchParams.toString());
    params.set("metric", next);
    router.replace(`${pathname}?${params.toString()}`);
  };

  return (
    <Switcher
      aria-label="Metric"
      value={metric}
      onValueChange={setMetric}
      options={[
        { value: "count", label: "Uses" },
        { value: "share", label: "% of uses" },
      ]}
    />
  );
}
