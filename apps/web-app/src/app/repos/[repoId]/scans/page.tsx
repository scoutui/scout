import Link from "next/link";
import { notFound } from "next/navigation";
import { CircleX } from "lucide-react";
import { formatAbsoluteUtc } from "@/lib/format-absolute";
import { getPool } from "@/db/client";
import { getStorage } from "@/lib/storage";
import { readModelPage } from "@/lib/read-model-page";
import { getReadModelProgress, skippedState } from "@/lib/read-model-progress";
import { fallbackStates, ReadModelState, SkippedScansNotice } from "@/components/read-model-state";
import { ScanRowActions } from "@/components/repos/scan-row-actions";
import { can } from "@/lib/access";
import { identify } from "@/lib/identity";
import { relativeTime } from "@/lib/relative-time";
import { shortScanId } from "@/lib/scan-id";
import { SeparatorDot } from "@/components/ui/separator-dot";
import { Badge } from "@/components/ui/badge";
import { ContextBar } from "@/components/nav/context-bar";
import { RemoteLink } from "@/components/repos/repo-detail-header";
import { RepoSections } from "@/components/repos/repo-tabs";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ repoId: string }> }) {
  const { repoId } = await params;
  const decoded = decodeURIComponent(repoId);
  const page = await readModelPage(getStorage(), snapshot => snapshot.getRepo(decoded));
  if (page.state !== "ready") return { title: `Scan history · ${decoded}` };
  const detail = page.value;
  if (!detail) notFound();
  return { title: `Scan history · ${decoded}` };
}

export default async function RepoScansPage({
  params,
}: {
  params: Promise<{ repoId: string }>;
}) {
  const { repoId: rawRepoId } = await params;
  // repoIds can contain "/" (monorepo per-app ids); decode the %2F-encoded param.
  const repoId = decodeURIComponent(rawRepoId);
  const page = await readModelPage(getStorage(), async snapshot => ({
    detail: await snapshot.getRepo(repoId), scans: await snapshot.listScans(repoId),
    tracking: await snapshot.getStoredTracking({ kind: "repo", repoId }),
  }));
  if (page.state !== "ready") return (
    <ReadModelState {...page} subject={{ kind: "repo", name: repoId, children: <RepoSections repoId={repoId} within="scans" /> }} />
  );
  const { detail, scans, tracking } = page.value;
  if (!detail) notFound();
  const unready = await getReadModelProgress(getPool(), scans.filter(scan => !scan.ready).map(scan => scan.scanId));
  const states = new Map(unready.map(scan => [scan.scanId, skippedState(scan)]));
  const identity = await identify({ browser: true });
  const canManage = can(identity, "manage-repos", { repoId });

  return (
    <div>
      <ContextBar kind="repo" name={repoId} actions={<RemoteLink gitRemote={detail.gitRemote} />}>
        <RepoSections
          repoId={repoId}
          within="scans"
          canOpenSettings={can(identity, "upload", { repoId })}
          counts={{ components: detail.componentCount, migrations: tracking?.length ?? null, scans: scans.length }}
        />
      </ContextBar>
      <h2 className="sr-only">Scan history</h2>
      <div className="pb-2 empty:hidden">
        <SkippedScansNotice fallbacks={page.fallbacks} ownPage />
      </div>

      {scans.length === 0 ? (
        <p className="text-sm text-muted-foreground">No scans found for this repo.</p>
      ) : (
        <Table flush containerClassName="overflow-x-auto">
          <TableHeader className="hidden sm:table-header-group">
            <TableRow>
              <TableHead>Committed</TableHead>
              <TableHead>Branch</TableHead>
              <TableHead>Commit</TableHead>
              <TableHead>Scanned</TableHead>
              <TableHead className="hidden sm:table-cell">Scanned by</TableHead>
              <TableHead className="hidden w-full sm:table-cell">Scan ID</TableHead>
              <TableHead className="text-right">{/* view link */}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody className="max-sm:divide-y">
            {scans.map((s, i) => {
              const isLatest = i === 0;
              const state = states.get(s.scanId);
              const viewHref = isLatest
                ? `/repos/${encodeURIComponent(repoId)}`
                : `/repos/${encodeURIComponent(repoId)}?scan=${encodeURIComponent(s.scanId)}`;
              const viewLink = (
                <Link href={viewHref} className="text-xs text-foreground underline-offset-4 hover:underline">
                  View scan
                </Link>
              );
              return (
                <TableRow key={s.scanId}>
                  <TableCell className="max-sm:w-full">
                    <div className="flex flex-col items-start gap-1 sm:flex-row sm:items-baseline sm:gap-2">
                      <div className="flex items-baseline gap-2">
                        <span className="font-medium" title={formatAbsoluteUtc(s.committedAt)}>
                          {relativeTime(s.committedAt)}
                        </span>
                        {isLatest ? (
                          <Badge variant="outline" className="font-normal text-muted-foreground">Latest</Badge>
                        ) : null}
                      </div>
                      {state === "failed" || state === "degraded" ? (
                        <Badge variant="outline" className="font-normal text-status-err">
                          <CircleX aria-hidden />
                          {fallbackStates[state].charAt(0).toUpperCase() + fallbackStates[state].slice(1)}
                        </Badge>
                      ) : null}
                    </div>
                    <div className="mt-1 flex flex-col gap-0.5 text-xs text-muted-foreground sm:hidden">
                      <span className="flex flex-wrap items-center gap-x-1.5 font-mono">
                        {s.branch ? (<><span>{s.branch}</span><SeparatorDot /></>) : null}
                        <span>{s.commit.slice(0, 7)}</span>
                      </span>
                      <span>scanned {relativeTime(s.arrivedAt)}</span>
                    </div>
                  </TableCell>
                  <TableCell className="hidden font-mono text-xs sm:table-cell">
                    {s.branch ?? <span className="text-muted-foreground">—</span>}
                  </TableCell>
                  <TableCell className="hidden font-mono text-xs sm:table-cell">{s.commit.slice(0, 7)}</TableCell>
                  <TableCell className="hidden text-muted-foreground sm:table-cell">
                    <span title={formatAbsoluteUtc(s.arrivedAt)}>{relativeTime(s.arrivedAt)}</span>
                  </TableCell>
                  <TableCell className="hidden text-muted-foreground sm:table-cell">
                    {s.uploadedBy ? (
                      <span title={s.uploadedBy.email} className="block max-w-48 truncate">
                        {s.uploadedBy.name ?? s.uploadedBy.email}
                      </span>
                    ) : "—"}
                  </TableCell>
                  <TableCell className="hidden font-mono text-xs text-muted-foreground sm:table-cell" title={s.scanId}>
                    {shortScanId(s.scanId)}
                  </TableCell>
                  <TableCell className="py-1.5 text-right">
                    {canManage ? (
                      <ScanRowActions repoId={repoId} scanId={s.scanId} scanCount={scans.length}>{viewLink}</ScanRowActions>
                    ) : viewLink}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      )}
    </div>
  );
}
