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
          <RemoteLink gitRemote={gitRemote} className="xl:hidden" />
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
export function RemoteLink({ gitRemote, className }: { gitRemote: string | null; className?: string }) {
  const remote = parseGitRemote(gitRemote);
  if (!remote) return null;
  return (
    <a href={remote.href} title={remote.display} className={cn(buttonVariants({ variant: "ghost", size: "icon" }), "text-muted-foreground", className)}>
      {remote.display.startsWith("github.com/") ? <GitHubMark /> : <ArrowUpRight aria-hidden />}
      <span className="sr-only">{remote.display} (external link)</span>
    </a>
  );
}

/** GitHub's mark, which the icon set doesn't have. */
function GitHubMark() {
  return (
    <svg aria-hidden="true" viewBox="0 0 16 16" fill="currentColor">
      <path d="M8 0a8 8 0 0 0-2.53 15.59c.4.07.55-.17.55-.38v-1.49c-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82a7.42 7.42 0 0 1 4 0c1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48v2.2c0 .21.15.46.55.38A8 8 0 0 0 8 0Z" />
    </svg>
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
