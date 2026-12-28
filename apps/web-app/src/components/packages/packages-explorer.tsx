"use client";

import { useMemo } from "react";
import type { PackageSummary } from "@scoutui/web-shared";
import { PackageFilterBar } from "@/components/packages/package-filter-bar";
import { PackagesTable } from "@/components/packages/packages-table";
import { useQueryParamsState } from "@/lib/use-query-synced-state";
import { NoMatches } from "@/components/ui/no-matches";
import { PlatformSwitch } from "@/components/platform-switch";
import { platformSummary, usePlatformShown, withoutPlatform } from "@/lib/platform-components";
import {
  emptyPackageFacets,
  filterPackageRows,
  PACKAGE_FACET_PARAMS,
  packageFacetOptions,
  packageFacetsToParams,
  paramsToPackageFacets,
  type PackageFacetState,
} from "@/lib/package-facets";

/**
 * Client-side faceted explorer over the full package list. The server ships
 * every row once and filtering runs here; facet state lives in the URL via
 * useQueryParamsState and writes back through history.replaceState.
 */
export function PackagesExplorer({
  rows: allRows,
  canEdit,
}: {
  rows: PackageSummary[];
  canEdit: boolean;
}) {
  const [facets, setFacets] = useQueryParamsState<PackageFacetState>(PACKAGE_FACET_PARAMS, paramsToPackageFacets, packageFacetsToParams);

  // Platform packages (react-native…) leave the list before every facet and count unless shown, as on the repo page.
  const [platformShown, setPlatformShown] = usePlatformShown();
  const platform = useMemo(() => platformSummary(allRows, (r) => r.totalOccurrences), [allRows]);
  const rows = useMemo(() => withoutPlatform(allRows, platformShown), [allRows, platformShown]);

  // Counted under every other active filter, as on the repo page.
  const options = useMemo(() => packageFacetOptions(rows, facets), [rows, facets]);
  const filtered = useMemo(() => filterPackageRows(rows, facets), [rows, facets]);

  return (
    <div className="space-y-2">
      <PackageFilterBar facets={facets} onChange={setFacets} options={options} resultCount={filtered.length} canEdit={canEdit}
        actions={platform.count > 0 ? <PlatformSwitch shown={platformShown} onChange={setPlatformShown} count={platform.count} uses={platform.uses} /> : null} />
      {filtered.length === 0 ? (
        <NoMatches clearLabel="Clear filters" onClear={() => setFacets(emptyPackageFacets())}>
          No packages match these filters.
        </NoMatches>
      ) : (
        <PackagesTable rows={filtered} deprecatedOnly={facets.deprecated === true} />
      )}
    </div>
  );
}
