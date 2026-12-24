import { notFound } from "next/navigation";
import { Layers } from "lucide-react";
import { isOlderScan } from "@/lib/scan-switcher";
import { getPool } from "@/db/client";
import { getStorage } from "@/lib/storage";
import { chartResultsNotice } from "@/lib/read-model-progress";
import { readModelPage } from "@/lib/read-model-page";
import { ReadModelState, SkippedScansNotice } from "@/components/read-model-state";
import { RememberPage } from "@/components/nav/remember-page";
import { RepoDetailHeader } from "@/components/repos/repo-detail-header";
import { RepoSectionPanel, RepoSections } from "@/components/repos/repo-tabs";
import { RepoMigrationsPanel } from "@/components/repos/repo-migrations-panel";
import { ComponentsExplorer } from "@/components/repos/components-explorer";
import { EmptyState } from "@/components/ui/empty-state";
import { parseGitRemote } from "@scoutui/scan-format/git-remote";
import { scanOrderTime } from "@scoutui/web-shared";
import { can } from "@/lib/access";
import { identify } from "@/lib/identity";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ repoId: string }> }) {
  const { repoId } = await params;
  const decoded = decodeURIComponent(repoId);
  const page = await readModelPage(getStorage(), snapshot => snapshot.getRepoHead(decoded));
  if (page.state !== "ready") return { title: decoded };
  // The loading skeleton has already streamed with a 200, so this shows the
  // not-found page without changing the status.
  if (!page.value) notFound();
  return { title: decoded };
}

export default async function RepoDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ repoId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { repoId: rawRepoId } = await params;
  // repoIds can contain "/" (monorepo per-app ids such as "example-monorepo/web").
  // The link encodes it as %2F and Next.js leaves the param encoded, so decode it
  // to match stored ids and so later encodeURIComponent links don't double-encode.
  const repoId = decodeURIComponent(rawRepoId);
  const raw = await searchParams;
  // biome-ignore lint/complexity/useLiteralKeys: noPropertyAccessFromIndexSignature requires bracket notation
  const scan = raw["scan"];
  const scanId = typeof scan === "string" && scan.length > 0 ? scan : undefined;

  const page = await readModelPage(getStorage(), async snapshot => {
    const detail = await snapshot.getRepo(repoId, scanId);
    if (!detail) return null;
    const recentScans = await snapshot.listScans(repoId);
    const rows = await snapshot.listComponentsForRepo(repoId, "", scanId);
    const latestIds = isOlderScan(scanId, recentScans[0]?.scanId, detail.scanId)
      ? new Set((await snapshot.listComponentsForRepo(repoId, "")).map(row => row.componentId))
      : null;
    const notInLatest = latestIds ? rows.filter(row => !latestIds.has(row.componentId)).map(row => row.componentId) : [];
    const governance = await snapshot.listGovernance();
    const tracking = await snapshot.getStoredTracking({ kind: "repo", repoId });
    return { detail, recentScans, rows, notInLatest, governance, tracking };
  });
  if (page.state !== "ready") return <ReadModelState {...page} subject={{ kind: "repo", name: repoId, children: <RepoSections repoId={repoId} /> }} />;
  if (!page.value) notFound();
  const { detail, recentScans, rows, notInLatest, governance, tracking } = page.value;
  if (!detail) notFound();
  const identity = await identify({ browser: true });
  const canEdit = can(identity, "edit");

  // listScans puts the latest scan first.
  const olderScan = isOlderScan(scanId, recentScans[0]?.scanId, detail.scanId);

  const bar = (
    <>
      <RememberPage type="repo" id={repoId} name={repoId} />
      <RepoDetailHeader detail={detail} recentScans={recentScans} olderScan={olderScan} canOpenSettings={can(identity, "upload", { repoId })} migrationCount={tracking?.length ?? null} />
      <div className="pb-2 empty:hidden">
        <SkippedScansNotice fallbacks={page.fallbacks} ownPage />
      </div>
    </>
  );
  const migrations = (
    <RepoMigrationsPanel repoId={repoId} records={governance} tracking={tracking} canEdit={canEdit}
      notice={governance.length > 0 ? (await chartResultsNotice(getPool(), tracking !== null))?.unavailable ?? null : null} />
  );

  if (rows.length === 0) {
    return (
      <div>
        {bar}
        <RepoSectionPanel
          components={
            <EmptyState
              icon={<Layers className="size-6" />}
              title="No components found."
              description={'This scan found no components. Check "include" and "exclude" in scout.config.json, then scan again.'}
            />
          }
          migrations={migrations}
        />
      </div>
    );
  }
  return (
    <ComponentsExplorer repoId={repoId} scanId={detail.scanId} rows={rows} notInLatest={notInLatest} deprecatedTotal={detail.deprecatedCount} diff={detail.diff} packages={detail.scope?.packages ?? []} source={{ remote: parseGitRemote(detail.gitRemote), commit: detail.commit }} canEdit={canEdit} tracking={tracking} olderScanAt={olderScan ? scanOrderTime(detail) : null} migrations={migrations}>
      {bar}
    </ComponentsExplorer>
  );
}
