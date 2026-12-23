import type { ReactNode } from "react";
import type { ChartType } from "@scoutui/web-shared";

const SHAPES: Record<ChartType, ReactNode> = {
  trend: <path d="M1 11 5 6l3 2 5-5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />,
  bars: (
    <>
      <rect x="1" y="2" width="12" height="2.5" rx="1" fill="currentColor" />
      <rect x="1" y="6" width="8" height="2.5" rx="1" fill="currentColor" opacity="0.7" />
      <rect x="1" y="10" width="4.5" height="2.5" rx="1" fill="currentColor" opacity="0.45" />
    </>
  ),
  "stacked-share": (
    <>
      <path d="M1 13V9c4 0 7-3 12-3v7Z" fill="currentColor" opacity="0.4" />
      <path d="M1 9c4 0 7-3 12-3" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      <path d="M1 5c4 0 7-2 12-2" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" opacity="0.5" />
    </>
  ),
  table: (
    <>
      <rect x="1" y="2" width="12" height="2.5" rx="0.75" fill="currentColor" opacity="0.6" />
      <path d="M1.5 8h11M1.5 11.5h11" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </>
  ),
};

/** A 14px drawing of the shape a chart type draws. */
export function ChartTypeIcon({ type }: { type: ChartType }) {
  return (
    <svg aria-hidden="true" width="14" height="14" viewBox="0 0 14 14" className="shrink-0">
      {SHAPES[type]}
    </svg>
  );
}
