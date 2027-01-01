import Link from "next/link";
import { Lock, Plus } from "lucide-react";
import { type Dashboard, unknownCohortKeys } from "@scoutui/web-shared";
import { getPool } from "@/db/client";
import { getStorage } from "@/lib/storage";
import { chartResultsNotice } from "@/lib/read-model-progress";
import { ChartResultsState } from "@/components/read-model-state";
import { relativeTime } from "@/lib/relative-time";
import { buttonVariants } from "@/components/ui/button";
import { CellLink } from "@/components/ui/cell-link";
import { EmptyState } from "@/components/ui/empty-state";
import { ChartTypeIcon } from "@/components/dashboards/chart-type-icon";
import { visibilityTitle } from "@/components/dashboards/chart-visibility";
import { DashboardSparkline } from "@/components/dashboards/dashboard-sparkline";
import { DashboardScopeBadge, UnknownComponentsBadge } from "@/components/dashboards/dashboard-scope-badge";
import { CHART_KIND_LABEL } from "@/lib/dashboard-format";
import { can } from "@/lib/access";
import { identify } from "@/lib/identity";
import { cn } from "@/lib/utils";
import { PageHeader } from "@/components/ui/page-header";
import { Table, TableBody, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export const dynamic = "force-dynamic";
export const metadata = { title: "Charts" };

export default async function DashboardsPage() {
  const { all, previews, latestScan, repoIds } = await getStorage().withReadSnapshot(async snapshot => ({
    all: await snapshot.listDashboards(),
    previews: await snapshot.getStoredPreviews(),
    latestScan: await snapshot.latestScanArrivedAt(),
    repoIds: await snapshot.listRepoIds(),
  }));
  const identity = await identify({ browser: true });
  const canEdit = can(identity, "edit");
  const listed = all.filter((dashboard) => can(identity, "view", { chart: dashboard }));
  const rows = listed.map((dashboard) => {
    const scope = dashboard.config.scope;
    const preview = previews[dashboard.id];
    const missing = preview?.missing && scope.kind === "repo"
      ? repoIds.includes(scope.repoId) ? "scans" as const : "repo" as const
      : undefined;
    // A preview stored before the chart's last save was drawn from its old series.
    const unknown = preview !== undefined && !preview.missing && preview.snapshotAt >= dashboard.updatedAt
      && unknownCohortKeys(dashboard.config.cohorts, preview.view).size > 0;
    return { dashboard, missing, unknown, view: preview?.view ?? null };
  });
  const stored = rows.some(row => row.view !== null);
  const notice = rows.length > 0 ? await chartResultsNotice(getPool(), stored) : null;
  const userId = identity?.kind === "person" ? identity.userId : null;

  return (
    <div>
      <PageHeader
        title="Charts"
        titleHidden
        className="mb-3"
        meta={
          <>
            <span>{listed.length.toLocaleString()} {listed.length === 1 ? "chart" : "charts"}</span>
            {latestScan ? (
              <span>Latest scan {relativeTime(latestScan)}</span>
            ) : null}
          </>
        }
        actions={canEdit ? (
          <Link href="/charts/new" className={cn(buttonVariants())}>
            <Plus aria-hidden />
            New chart
          </Link>
        ) : null}
      />

      {notice ? (
        <div className="mb-6">
          <ChartResultsState notice={notice} besideNumbers={stored} />
        </div>
      ) : null}

      {rows.length === 0 ? (
        <EmptyState
          title="No charts yet."
          description={canEdit ? "Compare libraries, packages or components across scans." : undefined}
          action={
            canEdit ? (
              <Link href="/charts/new" className={cn(buttonVariants({ variant: "outline" }))}>
                New chart
              </Link>
            ) : undefined
          }
        />
      ) : (
        <div className="@container">
          <Table flush aria-label="Charts" className="table-fixed">
            <TableHeader>
              <TableRow>
                <TableHead className="@max-xl:after:end-3!">Name</TableHead>
                <TableHead className="w-36 @max-5xl:hidden">Type</TableHead>
                <TableHead className="w-76 @max-5xl:hidden">Repos</TableHead>
                <TableHead className="w-56 @max-5xl:hidden">Shared with</TableHead>
                <TableHead className="w-34 @max-xl:hidden">
                  <span className="sr-only">Preview</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map(({ dashboard, missing, unknown, view }) => {
                const href = `/charts/${encodeURIComponent(dashboard.id)}`;
                const type = (
                  <span className="flex items-center gap-2">
                    <ChartTypeIcon type={dashboard.config.chartType} />
                    {CHART_KIND_LABEL[dashboard.config.chartType]}
                  </span>
                );
                const repos = <DashboardScopeBadge scope={dashboard.config.scope} missing={missing} />;
                const privateTo = dashboard.visibility === "private" ? <PrivateTo dashboard={dashboard} mine={dashboard.createdByUserId === userId} /> : null;
                return (
                  <TableRow key={dashboard.id} className="text-muted-foreground">
                    <CellLink href={href} className="py-3">
                      <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
                        <span className="truncate font-medium text-foreground" title={dashboard.name}>{dashboard.name}</span>
                        {unknown ? <UnknownComponentsBadge /> : null}
                      </span>
                      <span className="flex flex-wrap items-center gap-x-4 text-xs/6 @5xl:hidden">
                        {type}
                        {repos}
                        {privateTo}
                      </span>
                    </CellLink>
                    <CellLink href={href} tabIndex={-1} cellClassName="@max-5xl:hidden" className="py-3">{type}</CellLink>
                    <CellLink href={href} tabIndex={-1} cellClassName="@max-5xl:hidden" className="truncate py-3">{repos}</CellLink>
                    <CellLink href={href} tabIndex={-1} cellClassName="@max-5xl:hidden" className="py-3">{privateTo ?? "Everyone"}</CellLink>
                    <CellLink href={href} tabIndex={-1} cellClassName="h-px @max-xl:hidden" className="flex h-full items-center py-1.5">
                      <DashboardSparkline uid={dashboard.id} config={dashboard.config} view={view} />
                      <span className="sr-only">{dashboard.name}</span>
                    </CellLink>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}

/** A private chart's lock, with its creator's name unless that's the reader. */
function PrivateTo({ dashboard: { createdBy }, mine }: { dashboard: Dashboard; mine: boolean }) {
  return (
    <span className="flex min-w-0 items-center gap-1.5" title={visibilityTitle("private", mine)}>
      <Lock aria-hidden className="size-3.5 shrink-0" />
      <span className="truncate">{mine ? "Private" : `Private to ${createdBy ?? "someone else"}`}</span>
    </span>
  );
}
