import { CHART_HEIGHT } from "@/components/dashboards/day-axis";
import { cn } from "@/lib/utils";

/** The chart builder's preview before any series is added: an empty chart's lines, with what to do over them. */
export function SeriesEmptyState() {
  return (
    <div className={cn(CHART_HEIGHT, "pt-2 pb-9 text-sm")}>
      <div className="relative flex h-full flex-col justify-between">
        {["100%", "75%", "50%", "25%", "0%"].map((line) => (
          <div key={line} aria-hidden className="border-t" />
        ))}
        <div className="absolute inset-0 flex items-center justify-center">
          <div className="bg-background px-6 text-center">
            <p className="font-medium">No series yet</p>
            <p className="text-muted-foreground">Try an old library and its replacement.</p>
          </div>
        </div>
      </div>
    </div>
  );
}
