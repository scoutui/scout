import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** One layer of a stack of icons in one slot, with its opacity set by `SWAP_ON` or `SWAP_OFF`. */
export const SWAP = "col-start-1 row-start-1 flex items-center justify-center transition-opacity";
export const SWAP_ON = "opacity-100";
export const SWAP_OFF = "opacity-0";

/** Icons in one slot that cross-fade when `shown` changes, such as a copy icon that fades to a tick. */
export function SwapIcon<K extends string>({ shown, icons }: { shown: K; icons: Record<K, ReactNode> }) {
  return (
    <span aria-hidden className="inline-grid">
      {(Object.keys(icons) as K[]).map((key) => (
        <span key={key} className={cn(SWAP, key === shown ? SWAP_ON : SWAP_OFF)}>
          {icons[key]}
        </span>
      ))}
    </span>
  );
}
