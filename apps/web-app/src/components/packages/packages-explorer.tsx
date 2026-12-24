"use client";

import { useMemo } from "react";
import type { PackageSummary } from "@scoutui/web-shared";
import { PackageFilterBar } from "@/components/packages/package-filter-bar";
import { PACKAGE_SORT_OPTIONS, PackagesTable, usePackageSort } from "@/components/packages/packages-table";
import { BESIDE_TABS } from "@/components/packages/packages-tabs";
import { SortSelect } from "@/components/ui/sort-select";
import { useQueryParamsState } from "@/lib/use-query-synced-state";
import { cn } from "@/lib/utils";
import { NoMatches } from "@/components/ui/no-matches";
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
  rows,
  canEdit,
}: {
  rows: PackageSummary[];
  canEdit: boolean;
}) {
  const [facets, setFacets] = useQueryParamsState<PackageFacetState>(PACKAGE_FACET_PARAMS, paramsToPackageFacets, packageFacetsToParams);

  const sort = usePackageSort();

  // Counted under every other active filter, as on the repo page.
  const options = useMemo(() => packageFacetOptions(rows, facets), [rows, facets]);
  const filtered = useMemo(() => filterPackageRows(rows, facets), [rows, facets]);

  return (
    <div>
      <div className={cn("pb-3", BESIDE_TABS)}>
      <PackageFilterBar facets={facets} onChange={setFacets} options={options} resultCount={filtered.length} canEdit={canEdit}
        sort={<SortSelect options={PACKAGE_SORT_OPTIONS} sortKey={sort.sortKey} sortDir={sort.sortDir} onToggle={sort.toggleSort} className="md:hidden" />}
      />
      </div>
      {filtered.length === 0 ? (
        <NoMatches clearLabel="Clear filters" onClear={() => setFacets(emptyPackageFacets())}>
          No packages match these filters.
        </NoMatches>
      ) : (
        <PackagesTable rows={filtered} sort={sort} deprecatedOnly={facets.deprecated === true} />
      )}
    </div>
  );
}
