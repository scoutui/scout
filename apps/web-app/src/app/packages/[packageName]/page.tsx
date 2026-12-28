import { notFound } from "next/navigation";
import { resolveGovernance, resolveTags, type PackageComponentRow } from "@scoutui/web-shared";
import { plural } from "@scoutui/web-shared/client";
import { getStorage } from "@/lib/storage";
import { readModelPage } from "@/lib/read-model-page";
import { ReadModelState, SkippedScansNotice } from "@/components/read-model-state";
import { RememberPage } from "@/components/nav/remember-page";
import { PackageDetailHeader } from "@/components/packages/package-detail-header";
import { PackageUsesSection } from "@/components/packages/package-uses-section";
import { PackageConsumersTable } from "@/components/packages/package-consumers-table";
import { PackageComponentsTable } from "@/components/packages/package-components-table";
import { can } from "@/lib/access";
import { packageRecordsLine } from "@/lib/governance-map";
import { packageUses } from "@/lib/package-uses";
import { identify } from "@/lib/identity";
import { cn } from "@/lib/utils";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ packageName: string }> }) {
  const { packageName } = await params;
  const decoded = decodeURIComponent(packageName);
  const page = await readModelPage(getStorage(), snapshot => snapshot.getPackage(decoded));
  if (page.state !== "ready") return { title: decoded };
  const detail = page.value;
  if (!detail) notFound();
  return { title: decoded };
}

export default async function PackageDetailPage({
  params,
}: {
  params: Promise<{ packageName: string }>;
}) {
  const { packageName } = await params;
  // Next.js keeps `%2F` encoded in a single dynamic segment, so a scoped package
  // like `@example/ui` arrives as `%40example%2Fui`: decode before lookup.
  const decodedName = decodeURIComponent(packageName);
  // The history is a read of its own, so an older scan being rebuilt holds back the chart and not the page.
  const [page, history] = await Promise.all([
    readModelPage(getStorage(), async snapshot => ({
      pkg: await snapshot.getPackage(decodedName),
      tags: await snapshot.listTags(),
      governance: await snapshot.listGovernance(),
      registry: await snapshot.getStoredRegistry(),
    })),
    readModelPage(getStorage(), async snapshot =>
      packageUses(decodedName, await snapshot.listScanDigests(undefined, { packageName: decodedName }), await snapshot.listGovernance())),
  ]);
  if (page.state !== "ready") return (
    <ReadModelState {...page}
      heading={{ title: decodedName, crumbs: [{ href: "/packages", label: "Packages" }] }} />
  );
  const { pkg, tags, governance, registry } = page.value;
  const detail = pkg ? { ...pkg, tags: resolveTags(pkg.packageName, tags) } : pkg;
  if (!detail) notFound();

  const canEdit = can(await identify({ browser: true }), "edit");
  const severalRepos = detail.consumerCount > 1;
  const uses = history.state === "ready" ? history.value : null;

  return (
    <div className="space-y-6">
      <RememberPage type="package" id={decodedName} name={decodedName} />
      <PackageDetailHeader
        detail={detail}
        allTags={tags}
        canEdit={canEdit}
        migrationStatus={resolveGovernance({ packageName: decodedName, name: null }, governance)}
        records={packageRecordsLine(decodedName, governance, registry)}
        showUses={uses === null}
      />
      <SkippedScansNotice fallbacks={page.fallbacks} gaps={uses && history.state === "ready" ? history.gaps : []} />
      {uses || severalRepos || history.state !== "ready" ? (
        <div className={cn("grid gap-6", severalRepos && "lg:grid-cols-[minmax(0,1fr)_29rem]")}>
          {uses ? <PackageUsesSection packageName={decodedName} uses={uses} canChart={canEdit} /> : null}
          {history.state === "ready" ? null : <Section title="Uses"><ReadModelState {...history} embedded /></Section>}
          {severalRepos ? (
            <Section title="Used in" className={uses || history.state !== "ready" ? "lg:border-l lg:pl-6" : "lg:col-span-full"}>
              <PackageConsumersTable cells={detail.cells} of={{ packageName: decodedName }} />
            </Section>
          ) : null}
        </div>
      ) : null}
      <Section title="Components">
        <ThroughSummary components={detail.components} />
        {/* No key needed: the table reads its filters from the live URL through
            useQueryParamsState. */}
        <PackageComponentsTable components={detail.components} severalRepos={severalRepos} change={uses ? { since: uses.since, byId: uses.changeById } : undefined} />
      </Section>
    </div>
  );
}

/**
 * For a package whose components are credited with uses through components based on them (AEM Core Components used
 * through a project's proxies): how many of its uses are direct and how many come through which components.
 */
function ThroughSummary({ components }: { components: readonly PackageComponentRow[] }) {
  const credits = components.flatMap(c => c.through ?? []);
  if (credits.length === 0) return null;
  const through = credits.reduce((n, t) => n + t.occurrenceCount, 0);
  const direct = components.reduce((n, c) => n + (c.directOccurrences ?? c.totalOccurrences), 0);
  const proxies = new Set(credits.map(t => `${t.repoId} ${t.componentId}`)).size;
  return (
    <p className="pb-2 text-sm text-muted-foreground tabular-nums">
      {direct.toLocaleString()} direct · {through.toLocaleString()} through {plural(proxies, "component")} based on these
    </p>
  );
}

function Section({ title, className, children }: { title: string; className?: string; children: React.ReactNode }) {
  return (
    <section aria-label={title} className={cn("min-w-0", className)}>
      <h2 className="text-base font-semibold">{title}</h2>
      {children}
    </section>
  );
}
