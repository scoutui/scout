import type { ReactNode } from "react";
import Link from "next/link";
import { AlertTriangle, ArrowUpRight, CheckCircle2, History, Settings } from "lucide-react";
import type { RepoDetail, ScanSummary } from "@scoutui/web-shared";
import { buttonVariants } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { parseGitRemote } from "@scoutui/scan-format/git-remote";
import { commitUrl } from "@/lib/git-remote";
import { commitDayLabels } from "@/lib/scan-switcher";
import { deltaTone, signedCount } from "@/lib/scan-diff-view";
import { cn } from "@/lib/utils";
import { ScanDiffLine } from "./scan-diff-line";
import { ScanFindingRows } from "./scan-findings";
import { ScanGaps } from "./scan-gaps";
import { ScanSwitcher } from "./scan-switcher";

/** The repo page's header. Every count in it comes from the shown scan. On an older scan, a notice for screen readers names it and Back to latest sits before the scan control, or under the title below sm. */
export function RepoDetailHeader({
  detail,
  recentScans,
  olderScan = false,
  canOpenSettings = false,
}: {
  detail: RepoDetail;
  recentScans: ScanSummary[];
  olderScan?: boolean;
  canOpenSettings?: boolean;
}) {
  const remote = parseGitRemote(detail.gitRemote);
  const commitHref = commitUrl(detail.gitRemote, detail.commit);
  const shortCommit = detail.commit.slice(0, 7);
  const { repoId, scanId, gitRemote, committedAt, arrivedAt, scanCount, packageCount, frameworkCounts, scannerVersion } = detail;

  return (
    <PageHeader
      back={{ href: "/repos", label: "Repos" }}
      title={detail.repoId}
      code
      actions={
        <>
          {olderScan ? <BackToLatest repoId={repoId} className="max-sm:hidden" /> : null}
          <ScanSwitcher detail={{ repoId, scanId, gitRemote, committedAt, arrivedAt, scanCount, packageCount, frameworkCounts, scannerVersion }} recentScans={recentScans} />
          {canOpenSettings ? (
            <Link
              href={`/repos/${encodeURIComponent(detail.repoId)}/settings`}
              className={cn(buttonVariants({ variant: "ghost", size: "sm" }), "text-muted-foreground")}
            >
              <Settings aria-hidden />
              Settings
            </Link>
          ) : null}
        </>
      }
      belowTitle={olderScan ? (
        <>
          <BackToLatest repoId={repoId} className="sm:hidden" />
          <aside aria-label="Older scan notice" className="sr-only">
            Viewing an older scan, committed {commitDayLabels(detail, recentScans).get(scanId)}. Counts are from that scan.
          </aside>
        </>
      ) : null}
      meta={
        <>
          {remote ? (
            <HostLink href={remote.href} className="min-w-0 [overflow-wrap:anywhere] hover:text-foreground">
              {remote.display}
            </HostLink>
          ) : null}
          <span className="flex min-w-0 max-w-full items-baseline gap-x-1.5">
            {commitHref ? (
              <HostLink href={commitHref} title={detail.commit} className="shrink-0 text-foreground">
                {shortCommit}
              </HostLink>
            ) : (
              <span title={detail.commit} className="shrink-0 font-mono text-foreground">{shortCommit}</span>
            )}
            {detail.branch ? (
              <span title={detail.branch} className="min-w-0 truncate">
                on <span className="font-mono text-foreground">{detail.branch}</span>
              </span>
            ) : null}
          </span>
        </>
      }
      warnings={
        <>
          <DeprecatedInUse detail={detail} />
          <ScanDiffLine delta={detail.delta} />
          <ScanGaps gapCount={detail.findings.length} gaps={<ScanFindingRows findings={detail.findings} />} />
        </>
      }
    />
  );
}

/** A link that leaves the dashboard for the git host: a light underline that darkens on hover, then ↗. */
function HostLink({ href, title, className, children }: { href: string; title?: string; className: string; children: ReactNode }) {
  return (
    <a
      href={href}
      title={title}
      className={cn("inline-flex items-center gap-0.5 rounded-sm font-mono underline decoration-border underline-offset-4 hover:decoration-current", className)}
    >
      {children}
      <ArrowUpRight aria-hidden className="size-3 shrink-0" />
      <span className="sr-only"> (external link)</span>
    </a>
  );
}

/** The link from an older scan to the repo's latest. */
function BackToLatest({ repoId, className }: { repoId: string; className: string }) {
  return (
    <Link href={`/repos/${encodeURIComponent(repoId)}`} className={cn(buttonVariants({ variant: "outline", size: "sm" }), "w-fit", className)}>
      <History aria-hidden />
      Back to latest
    </Link>
  );
}

/** `5 deprecated in use (−2)`: the count in warning colour, and its movement since the previous scan in `deltaTone`'s
 *  retirement polarity (more is red, fewer is plain ink). A finished retirement keeps the movement without the alarm. */
function DeprecatedInUse({ detail }: { detail: RepoDetail }) {
  const moved = detail.delta?.deprecated ?? 0;
  const movement = moved !== 0 ? (
    <span className="text-muted-foreground">
      {" ("}
      <span className={cn("font-medium tabular-nums", deltaTone(moved, true))}>{signedCount(moved)}</span>
      <span className="sr-only"> since previous scan</span>
      {")"}
    </span>
  ) : null;
  if (detail.deprecatedCount > 0) {
    return (
      <span className="inline-flex items-center gap-1.5">
        <AlertTriangle aria-hidden className="size-3.5 shrink-0 text-status-warn" />
        <span>
          <span className="text-status-warn-text">
            <span className="font-medium tabular-nums">{detail.deprecatedCount.toLocaleString()}</span> deprecated in use
          </span>
          {movement}
        </span>
      </span>
    );
  }
  if (moved === 0) return null;
  return (
    <span className="inline-flex items-center gap-1.5">
      <CheckCircle2 aria-hidden className="size-3.5 shrink-0" />
      <span>None deprecated in use{movement}</span>
    </span>
  );
}
