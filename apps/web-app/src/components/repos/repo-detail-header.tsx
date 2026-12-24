import Link from "next/link";
import { ArrowUpRight, History } from "lucide-react";
import type { RepoDetail, ScanSummary } from "@scoutui/web-shared";
import { parseGitRemote } from "@scoutui/scan-format/git-remote";
import { ContextBar } from "@/components/nav/context-bar";
import { buttonVariants } from "@/components/ui/button";
import { commitDayLabels } from "@/lib/scan-switcher";
import { cn } from "@/lib/utils";
import { RepoSections } from "./repo-tabs";
import { ScanFindingRows } from "./scan-findings";
import { ScanGaps } from "./scan-gaps";
import { ScanSwitcher } from "./scan-switcher";

/** The repo page's bar. Every count in it comes from the shown scan. On an older scan, a notice for screen readers names it and Back to latest sits before the scan control, or under the bar below sm. */
export function RepoDetailHeader({
  detail,
  recentScans,
  olderScan = false,
  canOpenSettings = false,
  migrationCount = null,
}: {
  detail: RepoDetail;
  recentScans: ScanSummary[];
  olderScan?: boolean;
  canOpenSettings?: boolean;
  migrationCount?: number | null;
}) {
  const { repoId, scanId, componentCount, scanCount, findings } = detail;
  // Only what the scan menu shows, since it all travels to the browser.
  const { gitRemote, commit, branch, committedAt, arrivedAt, packageCount, frameworkCounts, scannerVersion, delta, deprecatedCount } = detail;
  return (
    <ContextBar
      kind="repo"
      name={repoId}
      actions={
        <>
          <RemoteLink gitRemote={gitRemote} />
          {olderScan ? <BackToLatest repoId={repoId} className="max-sm:hidden" /> : null}
          <ScanSwitcher detail={{ repoId, scanId, gitRemote, commit, branch, committedAt, arrivedAt, scanCount, packageCount, frameworkCounts, scannerVersion, delta, deprecatedCount }} recentScans={recentScans} />
        </>
      }
      notes={
        <>
          {olderScan ? (
            <>
              <BackToLatest repoId={repoId} className="sm:hidden" />
              <aside aria-label="Older scan notice" className="sr-only">
                Viewing an older scan, committed {commitDayLabels(detail, recentScans).get(scanId)}. Counts are from that scan.
              </aside>
            </>
          ) : null}
          <ScanGaps gapCount={findings.length} gaps={<ScanFindingRows findings={findings} />} />
        </>
      }
    >
      <RepoSections repoId={repoId} olderScanId={olderScan ? scanId : undefined} canOpenSettings={canOpenSettings} counts={{ components: componentCount, migrations: migrationCount, scans: scanCount }} />
    </ContextBar>
  );
}

/** The repo's page on its git host, when that's known. */
export function RemoteLink({ gitRemote }: { gitRemote: string | null }) {
  const remote = parseGitRemote(gitRemote);
  if (!remote) return null;
  return (
    <a href={remote.href} title={remote.display} className={cn(buttonVariants({ variant: "ghost", size: "icon" }), "text-muted-foreground")}>
      <ArrowUpRight aria-hidden />
      <span className="sr-only">{remote.display} (external link)</span>
    </a>
  );
}

/** The link from an older scan to the repo's latest. */
function BackToLatest({ repoId, className }: { repoId: string; className: string }) {
  return (
    <Link href={`/repos/${encodeURIComponent(repoId)}`} className={cn(buttonVariants({ variant: "outline" }), "w-fit", className)}>
      <History aria-hidden />
      Back to latest
    </Link>
  );
}
