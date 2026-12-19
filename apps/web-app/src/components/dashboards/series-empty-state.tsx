import { CHART_HEIGHT } from "@/components/dashboards/day-axis";
import { cn } from "@/lib/utils";

const LINES = [
  { name: "core", color: "var(--viz-primary)", points: "0,108 64,92 128,70 192,46 256,26 320,12", end: 12 },
  { name: "legacy", color: "var(--viz-cat-2)", points: "0,14 64,28 128,46 192,70 256,90 320,104", end: 104 },
];

/**
 * Empty state for the chart builder: a faded example of two lines, one falling as the other rises, drawn like the
 * real trend chart. It is static, so it needs no reduced-motion handling.
 */
export function SeriesEmptyState() {
  return (
    <div className={cn(CHART_HEIGHT, "flex flex-col items-center justify-center gap-5 px-4 text-center")}>
      <svg
        viewBox="-4 0 380 120"
        className="h-[120px] w-full max-w-[380px] opacity-60"
        role="img"
        aria-label="Example chart: one library declining while another rises"
      >
        {[24, 56, 88, 118].map((y) => (
          <line key={y} x1="0" y1={y} x2="320" y2={y} stroke="var(--border)" strokeWidth="1" />
        ))}
        {LINES.map(({ name, color, points, end }) => (
          <g key={name}>
            <polyline points={points} fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            <circle cx="320" cy={end} r="3.5" fill={color} />
            <text x="330" y={end + 4} fontSize="13" fontWeight="500" fill="var(--foreground)">
              {name}
            </text>
          </g>
        ))}
      </svg>
      <p className="max-w-xs text-sm text-muted-foreground">
        Add two or more series to compare them over time, such as an old library declining as its
        replacement rises.
      </p>
    </div>
  );
}
