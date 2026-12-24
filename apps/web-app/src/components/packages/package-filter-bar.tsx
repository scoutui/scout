"use client";

import { AlertTriangle } from "lucide-react";
import { plural } from "@scoutui/web-shared/client";
import { FacetedFilterBar, tagFacet, tagPills, type Facet, type FilterPill } from "@/components/faceted-filter-bar";
import {
  emptyPackageFacets,
  isFilteringPackages,
  VERSIONS_LABEL,
  type PackageFacetOptions,
  type PackageFacetState,
  type VersionsValue,
} from "@/lib/package-facets";

export function PackageFilterBar({
  facets,
  onChange,
  options,
  resultCount,
  canEdit,
  sort,
}: {
  facets: PackageFacetState;
  onChange: (next: PackageFacetState) => void;
  options: PackageFacetOptions;
  resultCount: number;
  canEdit: boolean;
  /** The sort control for when the table's headings are hidden. */
  sort?: React.ReactNode;
}) {
  const setTags = (tags: string[]) => onChange({ ...facets, tags });
  const deprecatedCount = options.deprecatedCount.toLocaleString();

  // Deprecation is a status, not a facet: it is a toggle of its own outside the
  // Filters menu.
  const facetList: Facet[] = [
    tagFacet(options.tags, facets.tags, setTags, canEdit),
    {
      key: "versions",
      label: "Versions",
      values: (["multi", "single", "unversioned"] as const).map((v) => ({ value: v, label: VERSIONS_LABEL[v], count: options.versions[v] })),
      selected: facets.versions !== null ? [facets.versions] : [],
      onSelect: ([versions]) => onChange({ ...facets, versions: (versions as VersionsValue | undefined) ?? null }),
      single: true,
      dropsWithOneValue: true,
    },
  ];

  const pills: FilterPill[] = [
    ...tagPills(options.tags, facets.tags, setTags),
    ...(facets.versions !== null
      ? [{ key: "versions", field: "versions", value: VERSIONS_LABEL[facets.versions].toLowerCase(), onRemove: () => onChange({ ...facets, versions: null }) }]
      : []),
    // Only `deprecated: false` gets a pill: `true` shows as the chip's pressed
    // state, while `false` arrives only from a pasted URL and needs a way to be
    // removed.
    ...(facets.deprecated === false
      ? [{ key: "deprecated", field: "deprecated", value: "no", onRemove: () => onChange({ ...facets, deprecated: null }) }]
      : []),
  ];

  return (
    <FacetedFilterBar
      flush
      search={{
        value: facets.text,
        onChange: (text) => onChange({ ...facets, text }),
        label: "Filter packages by name",
        placeholder: `Filter ${plural(options.total, "package")}…`,
      }}
      statuses={
        options.deprecatedMax > 0 || facets.deprecated === true
          ? [
              {
                key: "deprecated",
                icon: AlertTriangle,
                tone: "warn",
                label: "Deprecated",
                count: options.deprecatedCount,
                idleText: isFilteringPackages({ ...facets, deprecated: null })
                  ? `${deprecatedCount} of ${options.deprecatedMax.toLocaleString()} deprecated`
                  : `${deprecatedCount} deprecated`,
                activeText: "Deprecated",
                active: facets.deprecated === true,
                onToggle: () => onChange({ ...facets, deprecated: facets.deprecated === true ? null : true }),
              },
            ]
          : []
      }
      facets={facetList}
      count={
        isFilteringPackages(facets) ? (
          <>
            <span className="font-medium text-foreground">{resultCount.toLocaleString()}</span> of {options.total.toLocaleString()} packages
          </>
        ) : null
      }
      sort={sort}
      pills={pills}
      onClearAll={() => onChange(emptyPackageFacets())}
    />
  );
}
