"use client";
// The component and package lists leave platform components out unless `?platform=show`. It's a view setting, not
// a filter: "Clear filters" keeps it.

import { isPlatformPackage } from "@scoutui/web-shared/client";
import { useQuerySyncedState } from "@/lib/use-query-synced-state";

export const PLATFORM_PARAM = "platform";

const parsePlatform = (q: string): boolean => q === "show";
const serializePlatform = (shown: boolean): string => (shown ? "show" : "");

export function usePlatformShown(): [boolean, (shown: boolean) => void] {
  return useQuerySyncedState(parsePlatform, serializePlatform, PLATFORM_PARAM);
}

/** The rows from platform packages, and their uses summed by `uses`. */
export function platformSummary<T extends { packageName: string | null }>(rows: readonly T[], uses: (row: T) => number): { count: number; uses: number } {
  let count = 0;
  let total = 0;
  for (const r of rows) {
    if (!isPlatformPackage(r.packageName)) continue;
    count++;
    total += uses(r);
  }
  return { count, uses: total };
}

/** The same array when nothing is left out. */
export function withoutPlatform<T extends { packageName: string | null }>(rows: T[], shown: boolean): T[] {
  if (shown || !rows.some((r) => isPlatformPackage(r.packageName))) return rows;
  return rows.filter((r) => !isPlatformPackage(r.packageName));
}
