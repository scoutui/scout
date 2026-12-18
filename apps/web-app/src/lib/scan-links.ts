import type { ComparedScans } from "@/lib/compared-scans";
import { hrefWithQuery } from "@/lib/query-string";
import { repoScanUrl } from "@/lib/scan-jobs";

/** `dashboardUrl` without the slashes it ends with, or null when it isn't set. */
export function dashboardBase(dashboardUrl: string | null): string | null {
  return dashboardUrl?.replace(/\/+$/, "") || null;
}

/** The page of the scan's repo on the dashboard at `dashboardUrl`, with the deprecated components the scan changed. */
export function changesUrl(dashboardUrl: string, { repoId, scanId }: ComparedScans): string {
  return hrefWithQuery(`${dashboardUrl}${repoScanUrl(repoId)}`, [["scan", scanId], ["changed", "true"], ["deprecated", "true"]]);
}
