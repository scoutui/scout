import { AlertTriangle, Package } from "lucide-react";
import { attachTags, type StorageDriver } from "@scoutui/web-shared";
import { getStorage } from "@/lib/storage";
import { readModelPage } from "@/lib/read-model-page";
import { ReadModelState, SkippedScansNotice } from "@/components/read-model-state";
import { EmptyState } from "@/components/ui/empty-state";
import { FirstScanCta } from "@/components/ui/first-scan-cta";
import { PackagesExplorer } from "@/components/packages/packages-explorer";
import { PackagesTabs } from "@/components/packages/packages-tabs";
import { TagsPanel } from "@/components/tags/tags-panel";
import { can } from "@/lib/access";
import { identify } from "@/lib/identity";
import { SeparatorDot } from "@/components/ui/separator-dot";
import { PageHeader } from "@/components/ui/page-header";

export const dynamic = "force-dynamic";
export const metadata = { title: "Packages" };

/** The tags, and every scanned package a tag can match: null until chart results are stored. */
async function readTags(snapshot: StorageDriver) {
  const registry = await snapshot.getStoredRegistry();
  return {
    tags: await snapshot.listTags(),
    packageNames: registry && [...new Set(registry.sources.map(s => s.packageName))].sort((a, b) => a.localeCompare(b)),
  };
}

export default async function PackagesPage() {
  const page = await readModelPage(getStorage(), async snapshot => ({
    rows: await snapshot.listPackages(), ...await readTags(snapshot),
  }));
  const ready = page.state === "ready";
  const { tags, packageNames } = ready ? page.value : await getStorage().withReadSnapshot(readTags);
  const decorated = ready ? attachTags(page.value.rows, tags) : [];
  const multiVersion = decorated.filter(r => r.distinctVersionCount > 1).length;
  const withDeprecated = decorated.filter(r => r.deprecatedCount > 0).length;
  const canEdit = can(await identify({ browser: true }), "edit");

  return (
    <div className="space-y-6">
      <PageHeader
        title="Packages"
        meta={ready ? (
          <>
            <span>{decorated.length.toLocaleString()} {decorated.length === 1 ? "package" : "packages"}</span>
            {multiVersion > 0 ? (
              <>
                <SeparatorDot />
                <span>{multiVersion.toLocaleString()} on multiple versions</span>
              </>
            ) : null}
          </>
        ) : null}
      >
        {withDeprecated > 0 ? (
          <span className="inline-flex items-center gap-1.5 text-xs text-status-warn-text">
            <AlertTriangle aria-hidden className="size-3.5 shrink-0" />
            <span className="font-medium tabular-nums">{withDeprecated.toLocaleString()}</span>
            {withDeprecated === 1 ? "package with deprecated components in use" : "packages with deprecated components in use"}
          </span>
        ) : null}
      </PageHeader>
      {ready ? <SkippedScansNotice fallbacks={page.fallbacks} /> : null}
      <PackagesTabs
        packages={!ready ? (
          <ReadModelState {...page} embedded />
        ) : decorated.length === 0 ? (
          <EmptyState
            icon={<Package className="size-6" />}
            title="No packages tracked yet."
            description="Packages appear here once a scan is uploaded."
            action={<FirstScanCta />}
          />
        ) : (
          /* No key needed: the explorer reads its facets from the live URL
             through useQueryParamsState. */
          <PackagesExplorer rows={decorated} canEdit={canEdit} />
        )}
        tags={<TagsPanel canEdit={canEdit} allTags={tags} packageNames={packageNames} />}
      />
    </div>
  );
}
