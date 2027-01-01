import { PAGE_ICONS } from "@/components/nav/page-icons";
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
  const canEdit = can(await identify({ browser: true }), "edit");

  return (
    <div className="space-y-4">
      <PageHeader title="Packages" titleHidden />
      {ready ? <SkippedScansNotice fallbacks={page.fallbacks} /> : null}
      <PackagesTabs
        packages={!ready ? (
          <div className="sm:pt-12"><ReadModelState {...page} embedded /></div>
        ) : decorated.length === 0 ? (
          <div className="sm:pt-12">
            <EmptyState
              icon={<PAGE_ICONS.package className="size-6" />}
              title="No packages tracked yet."
              description="Packages appear here once a scan is uploaded."
              action={<FirstScanCta />}
            />
          </div>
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
