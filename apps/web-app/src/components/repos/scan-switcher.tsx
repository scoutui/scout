"use client";
import type { ReactNode } from "react";
import Link from "next/link";
import { AlertTriangle, ChevronDown, ChevronLeft, ChevronRight, Check, CheckCircle2 } from "lucide-react";
import type { RepoDetail, ScanSummary } from "@scoutui/web-shared";
import { friendlyKind } from "@scoutui/web-shared/client";
import { parseGitRemote } from "@scoutui/scan-format/git-remote";
import { commitUrl } from "@/lib/git-remote";
import { kindLabel } from "@/lib/component-facets";
import {
  Popover,
  PopoverContent,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Button, buttonVariants } from "@/components/ui/button";
import { ButtonGroup } from "@/components/ui/button-group";
import { formatAbsoluteUtc } from "@/lib/format-absolute";
import { deltaTone, signedCount } from "@/lib/scan-diff-view";
import { shortScanId } from "@/lib/scan-id";
import { adjacentScans, commitDayLabels, recentScanWindow, scanCountLabel, scanHref } from "@/lib/scan-switcher";
import { cn } from "@/lib/utils";
import { ScanDiffLine } from "./scan-diff-line";

const RECENT_LIMIT = 8;
const LABEL_ID = "scan-switcher-recent-label";

export type ScanSwitcherDetail = Pick<
  RepoDetail,
  "repoId" | "scanId" | "gitRemote" | "commit" | "branch" | "delta" | "deprecatedCount" | "committedAt" | "arrivedAt" | "scanCount" | "packageCount" | "frameworkCounts" | "scannerVersion"
>;

/** When a scan's commit was made and when it was scanned, for its tooltip. */
function scanTimes(scan: { committedAt: string; arrivedAt: string }): string {
  return `Committed ${formatAbsoluteUtc(scan.committedAt)}\nScanned ${formatAbsoluteUtc(scan.arrivedAt)}`;
}

/** The shown scan by the day its commit was made, then the scans to step to or pick, newest first, labelled the same way. */
export function ScanSwitcher({
  detail,
  recentScans,
}: {
  detail: ScanSwitcherDetail;
  recentScans: ScanSummary[];
}) {
  const { repoId, scanId: currentScanId, gitRemote } = detail;
  const latestScanId = recentScans[0]?.scanId;
  const sliced = recentScanWindow(recentScans, currentScanId, RECENT_LIMIT);
  const { older, newer } = adjacentScans(recentScans, currentScanId);
  const remote = parseGitRemote(gitRemote);
  const canStep = older !== undefined || newer !== undefined;
  const frameworks = [...detail.frameworkCounts].sort((a, b) => b.count - a.count);
  const labels = commitDayLabels(detail, recentScans);

  return (
    <Popover>
      <ButtonGroup>
        {canStep ? (
          <Step label="Previous scan" scan={older} day={older && labels.get(older.scanId)} repoId={repoId} latestScanId={latestScanId}>
            <ChevronLeft aria-hidden />
          </Step>
        ) : null}
        <PopoverTrigger
          title={scanTimes(detail)}
          className={cn(buttonVariants({ variant: "outline" }), "group font-normal max-sm:rounded-md! max-sm:border! xl:max-2xl:rounded-md! xl:max-2xl:border!")}
        >
          <span><span className="sr-only">Committed </span>{labels.get(currentScanId)}</span>
          <ChevronDown
            aria-hidden
            className="size-3 text-muted-foreground transition-transform group-data-[popup-open]:rotate-180"
          />
        </PopoverTrigger>
        {canStep ? (
          <Step label="Next scan" scan={newer} day={newer && labels.get(newer.scanId)} repoId={repoId} latestScanId={latestScanId}>
            <ChevronRight aria-hidden />
          </Step>
        ) : null}
      </ButtonGroup>
      <PopoverContent
        align="end"
        sideOffset={6}
        className="w-[min(24rem,calc(100vw-2rem))] gap-0 p-0"
      >
        <PopoverTitle
          id={LABEL_ID}
          className="px-3 pt-2.5 pb-1 text-label text-muted-foreground"
        >
          Scans
        </PopoverTitle>
        <ul aria-labelledby={LABEL_ID} className="flex flex-col px-1 pb-1">
          {sliced.map(s => {
            const isCurrent = s.scanId === currentScanId;
            return (
              <li
                key={s.scanId}
                className={cn(
                  "flex items-center gap-2 rounded-sm px-2 py-1.5 text-xs transition-colors",
                  "hover:bg-accent/50 has-[a:focus-visible]:bg-accent/50",
                  isCurrent && "selected",
                )}
              >
                <Link
                  href={scanHref(repoId, s.scanId, latestScanId)}
                  aria-current={isCurrent ? "page" : undefined}
                  title={s.scanId}
                  className="flex min-w-0 flex-1 items-center gap-2"
                >
                  <Check
                    aria-hidden
                    className={cn(
                      "size-3 shrink-0 text-foreground",
                      isCurrent ? "opacity-100" : "opacity-0",
                    )}
                  />
                  <span className="shrink-0 text-foreground" title={scanTimes(s)}>
                    {labels.get(s.scanId)}
                  </span>
                  {s.scanId === latestScanId ? <span className="shrink-0 text-muted-foreground">· latest</span> : null}
                  <span className="ml-auto min-w-0 truncate text-right font-mono text-muted-foreground">
                    {s.branch ?? ""}
                  </span>
                </Link>
                <CommitLink gitRemote={gitRemote} commit={s.commit} className="w-14 shrink-0 text-right text-muted-foreground hover:text-foreground" />
              </li>
            );
          })}
          <li>
            <Link
              href={`/repos/${encodeURIComponent(repoId)}/scans`}
              className="flex items-center justify-between gap-2 rounded-sm px-2 py-1.5 text-xs text-foreground hover:bg-accent/50"
            >
              All {scanCountLabel(detail.scanCount)}
              <ChevronRight aria-hidden className="size-3 text-muted-foreground" />
            </Link>
          </li>
        </ul>
        <dl className="grid grid-cols-[max-content_minmax(0,1fr)] gap-x-4 gap-y-1 border-t border-border px-3 py-2.5 text-xs">
          {remote ? (
            <Fact term="Repo">
              <a href={remote.href} className="underline-offset-4 hover:underline">
                {remote.display}
                <span className="sr-only"> (external link)</span>
              </a>
            </Fact>
          ) : null}
          <Fact term="Commit">
            <CommitLink gitRemote={gitRemote} commit={detail.commit} />
            {detail.branch ? <> on <span className="font-mono">{detail.branch}</span></> : null}
          </Fact>
          <Fact term="Changes"><ScanDiffLine delta={detail.delta} /></Fact>
          <DeprecatedInUse count={detail.deprecatedCount} moved={detail.delta?.deprecated ?? 0} />
          <Fact term="Scan">
            <span className="font-mono" title={currentScanId}>{shortScanId(currentScanId)}</span>
          </Fact>
          <Fact term="Packages">
            <span className="tabular-nums">{detail.packageCount.toLocaleString()}</span>
          </Fact>
          {frameworks.length > 1 ? (
            <Fact term="Frameworks">
              <ul className="flex flex-wrap gap-x-3">
                {frameworks.map(f => (
                  <li key={f.kind} className="whitespace-nowrap">
                    {kindLabel(friendlyKind(f.kind))} <span className="tabular-nums">{f.count.toLocaleString()}</span>
                  </li>
                ))}
              </ul>
            </Fact>
          ) : null}
          <Fact term="Scanner">
            <span className="font-mono">{detail.scannerVersion}</span>
          </Fact>
        </dl>
      </PopoverContent>
    </Popover>
  );
}

/** A scan's commit, linked to its page on the git host when that's known. */
function CommitLink({ gitRemote, commit, className }: { gitRemote: string | null; commit: string; className?: string }) {
  const href = commitUrl(gitRemote, commit);
  const short = commit.slice(0, 7);
  if (!href) return <span title={commit} className={cn("font-mono", className)}>{short}</span>;
  return (
    <a href={href} title={commit} className={cn("rounded-sm font-mono underline-offset-4 hover:underline", className)}>
      {short}
      <span className="sr-only"> (external link)</span>
    </a>
  );
}

/** `5 in use (−2)`: the count in warning colour, and its movement since the previous scan in `deltaTone`'s
 *  retirement polarity (more is red, fewer is plain ink). A finished retirement keeps the movement without the alarm. */
function DeprecatedInUse({ count, moved }: { count: number; moved: number }) {
  if (count === 0 && moved === 0) return null;
  const Icon = count > 0 ? AlertTriangle : CheckCircle2;
  return (
    <Fact term="Deprecated">
      <span className="inline-flex items-baseline gap-1.5">
        <Icon aria-hidden className={cn("size-3.5 shrink-0 self-center", count > 0 ? "text-status-warn" : "text-muted-foreground")} />
        <span>
          <span className={cn(count > 0 && "text-status-warn-text")}>
            {count > 0 ? <span className="font-medium tabular-nums">{count.toLocaleString()}</span> : "None"} in use
          </span>
          {moved !== 0 ? (
            <span className="text-muted-foreground">
              {" ("}
              <span className={cn("font-medium tabular-nums", deltaTone(moved, true))}>{signedCount(moved)}</span>
              <span className="sr-only"> since previous scan</span>
              {")"}
            </span>
          ) : null}
        </span>
      </span>
    </Fact>
  );
}

function Fact({ term, children }: { term: string; children: ReactNode }) {
  return (
    <>
      <dt className="text-muted-foreground">{term}</dt>
      <dd className="min-w-0 text-foreground [overflow-wrap:anywhere]">{children}</dd>
    </>
  );
}

/** Steps hide where the row has no room for them: on a phone, and while the bar's one row is narrow. The scan list still has both. */
const STEP_WIDTHS = "max-sm:hidden xl:max-2xl:hidden";

/** A step to the ready scan before or after the shown one, off at that end of the history. */
function Step({ label, scan, day, repoId, latestScanId, children }: {
  label: string;
  scan: ScanSummary | undefined;
  /** The day the scan's commit was made, as the scan list labels it. */
  day: string | undefined;
  repoId: string;
  latestScanId: string | undefined;
  children: ReactNode;
}) {
  if (!scan) return <Button variant="outline" size="icon" aria-label={label} disabled className={STEP_WIDTHS}>{children}</Button>;
  return (
    <Link
      href={scanHref(repoId, scan.scanId, latestScanId)}
      aria-label={label}
      title={`${label}, committed ${day}`}
      className={cn(buttonVariants({ variant: "outline", size: "icon" }), "text-muted-foreground", STEP_WIDTHS)}
    >
      {children}
    </Link>
  );
}
