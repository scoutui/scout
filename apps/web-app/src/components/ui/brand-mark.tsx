import type { CSSProperties } from "react";
import { cn } from "@/lib/utils";

// The Scout icon from branding/svg/scout-icon.svg, drawn inline. The wrapper's
// rounded corners clip the quadrants, so the SVG needs no clipPath id and
// renders the same in server and client components. The icon's drop shadow
// under the disc is left out: at 24 to 40 px it doesn't show.
const S_PATH =
  "M-2.4 50Q-13.7 50 -23.2 47.9Q-32.8 45.8 -40.5 41.8V13.4Q-31.4 18.1 -21.3 20.8Q-11.3 23.6 -2.8 23.6Q3.1 23.6 6 22.4Q8.9 21.2 8.9 18.8Q8.9 16.7 6.4 15.9Q3.8 15.1 -3.5 13.7Q-22 10.3 -31 2.8Q-40 -4.7 -40 -18.2Q-40 -27.9 -34.7 -35Q-29.3 -42.1 -19.9 -46.1Q-10.6 -50 1.7 -50Q11.1 -50 19.8 -48Q28.5 -46 35.6 -42.5L34.4 -14.3Q30.8 -17.1 25.5 -19.2Q20.1 -21.3 14.2 -22.5Q8.3 -23.6 3 -23.6Q-2.2 -23.6 -5.2 -22.5Q-8.2 -21.4 -8.2 -19.3Q-8.2 -17.3 -6 -16.3Q-3.9 -15.3 3.7 -13.5Q23.5 -9.4 32 -2.4Q40.5 4.6 40.5 17.3Q40.5 27.2 35.1 34.5Q29.6 41.9 19.9 45.9Q10.3 50 -2.4 50Z";

/** Inside a hovered or focused `group/label` link, each shape trades places with the one diagonally opposite. */
export function BrandMark({ className }: { className?: string }) {
  return (
    <span aria-hidden className={cn("inline-flex size-6 shrink-0 overflow-hidden rounded-[22.6%]", className)}>
      {/* biome-ignore lint/a11y/noSvgWithoutTitle: decorative mark; parent span carries aria-hidden */}
      <svg viewBox="0 0 512 512" className="size-full">
        <rect width="256" height="256" fill="#00978d" />
        <rect x="256" width="256" height="256" fill="#a5c8d1" />
        <rect x="256" y="256" width="256" height="256" fill="#6e9098" />
        <rect y="256" width="256" height="256" fill="#5cd0c5" />
        <circle cx="124" cy="124" r="62" fill="#bee2eb" className="swap-corner" style={{ "--opposite": "264px 266px" } as CSSProperties} />
        <rect x="336" y="64" width="112" height="112" rx="24" fill="#0a7c74" className="swap-corner" style={{ "--opposite": "-268px 263px" } as CSSProperties} />
        <rect x="322" y="362" width="132" height="56" rx="28" fill="#78ebdf" className="swap-corner" style={{ "--opposite": "-264px -266px" } as CSSProperties} />
        <path d="M124 326L186 440H62Z" fill="#577880" stroke="#577880" strokeWidth="14" strokeLinejoin="round" className="swap-corner" style={{ "--opposite": "268px -263px" } as CSSProperties} />
        <circle cx="256" cy="256" r="112" fill="#a5c8d1" />
        <path transform="translate(256 256) scale(1.45)" d={S_PATH} fill="#075650" />
      </svg>
    </span>
  );
}
