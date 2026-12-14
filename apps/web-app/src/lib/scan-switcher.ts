/** Display logic for the scan switcher and the older-scan notice. */
import { formatShortDay } from "@/lib/dashboard-format";

/**
 * Href for a scan row. The latest scan links to the bare repo URL (canonical,
 * no query) so refreshes track new scans; older scans pin an explicit
 * `?scan=` param. repoIds can contain "/" (monorepo per-app ids), hence the
 * encoding on both segments.
 */
export function scanHref(
  repoId: string,
  scanId: string,
  latestScanId: string | undefined,
): string {
  const base = `/repos/${encodeURIComponent(repoId)}`;
  return scanId === latestScanId
    ? base
    : `${base}?scan=${encodeURIComponent(scanId)}`;
}

/**
 * The popover's visible window of recent scans. When the current scan sits
 * outside the first `limit` entries, it is prepended (and the window keeps
 * its size) so the popover always reflects what's selected.
 */
export function recentScanWindow<T extends { scanId: string }>(
  recentScans: T[],
  currentScanId: string,
  limit: number,
): T[] {
  const window = recentScans.slice(0, limit);
  if (window.some((s) => s.scanId === currentScanId)) return window;
  const current = recentScans.filter((s) => s.scanId === currentScanId);
  return [...current, ...window.slice(0, limit - current.length)];
}

/** Footer count label: `1 scan` / `N scans`. */
export function scanCountLabel(totalScanCount: number): string {
  return `${totalScanCount.toLocaleString()} ${totalScanCount === 1 ? "scan" : "scans"}`;
}

/**
 * Whether the page is showing an explicitly requested scan that isn't the latest
 * (and should render the older-scan notice and Back to latest). `resolvedScanId` is the scan the
 * storage layer served; comparing the latest against it, not the raw query
 * param, keeps them off when the requested id is the latest.
 */
export function isOlderScan(
  requestedScanId: string | undefined,
  latestScanId: string | undefined,
  resolvedScanId: string,
): boolean {
  return (
    requestedScanId !== undefined &&
    latestScanId !== undefined &&
    latestScanId !== resolvedScanId
  );
}

/**
 * The ready scans either side of the shown one, in `listScans` order (newest
 * first): `older` for the previous-scan step, `newer` for the next, skipping
 * scans that aren't ready.
 */
export function adjacentScans<T extends { scanId: string; ready: boolean }>(
  scans: T[],
  currentScanId: string,
): { older: T | undefined; newer: T | undefined } {
  const i = scans.findIndex((s) => s.scanId === currentScanId);
  if (i === -1) return { older: undefined, newer: undefined };
  return {
    older: scans.slice(i + 1).find((s) => s.ready),
    newer: scans.slice(0, i).reverse().find((s) => s.ready),
  };
}

type ScanDay = { scanId: string; committedAt: string };

/**
 * A label for the shown scan and each of `recentScans`, newest first, by the day its commit was made: "14 Dec", with
 * the year when it isn't the latest scan's, and the time when another of them was committed that day: "14 Dec, 09:05".
 * In UTC.
 */
export function commitDayLabels(shown: ScanDay, recentScans: readonly ScanDay[]): Map<string, string> {
  const year = new Date(recentScans[0]?.committedAt ?? shown.committedAt).getUTCFullYear();
  const days = new Map([shown, ...recentScans].map((scan) => [scan.scanId, { day: formatShortDay(scan.committedAt, year), at: scan.committedAt }]));
  const onDay = new Map<string, number>();
  for (const { day } of days.values()) onDay.set(day, (onDay.get(day) ?? 0) + 1);
  return new Map(
    [...days].map(([scanId, { day, at }]) => [scanId, (onDay.get(day) ?? 0) > 1 ? `${day}, ${new Date(at).toISOString().slice(11, 16)}` : day]),
  );
}
