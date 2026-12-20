import { deprecatedPackageNames, libraryTags, type StorageDriver } from "@scoutui/web-shared";
import type { LibraryTag, PickableComponent } from "@/lib/chart-builder-series";

export type ChartBuilderOptions = {
  libraryTags: LibraryTag[];
  repos: string[];
  components: PickableComponent[];
  packages: string[];
  deprecatedPackages: string[];
};

export type PickableSeries = { components: PickableComponent[]; packages: string[]; deprecatedPackages: string[] };

/** The chart builder's scope and series lists, read from one snapshot. */
export async function chartBuilderOptions(snapshot: StorageDriver): Promise<ChartBuilderOptions> {
  const tags = await snapshot.listTags();
  const repos = await snapshot.listRepos();
  return {
    libraryTags: libraryTags(tags).map((t) => ({ id: t.id, label: t.value, color: t.color, rule: t.rule })),
    repos: repos.map((r) => r.repoId).sort((a, b) => a.localeCompare(b)),
    ...(await pickableSeries(snapshot)),
  };
}

/**
 * The components and packages one repo's scans, or every repo's, hold, including the packages only older scans hold,
 * and every package deprecated whole.
 */
export async function pickableSeries(snapshot: StorageDriver, repoId?: string): Promise<PickableSeries> {
  const componentList = await snapshot.listScannedComponents(repoId);
  const packageList = await snapshot.listPackages(repoId);
  const governance = await snapshot.listGovernance();
  const packages = new Set(packageList.map((p) => p.packageName));
  for (const c of componentList) if (c.lastSeenAt !== null && c.packageName !== null) packages.add(c.packageName);
  return {
    components: componentList.map((c) => ({
      componentId: c.componentId,
      displayName: c.displayName,
      packageName: c.packageName,
      disambiguator: c.disambiguator,
      ...(c.writtenNames ? { writtenNames: c.writtenNames } : {}),
      deprecated: c.deprecated,
      occurrences: c.totalOccurrences,
      local: c.scope === "local",
      ...(c.scope === "local" && c.repoId !== null ? { repoId: c.repoId } : {}),
      lastSeenAt: c.lastSeenAt,
    })),
    packages: [...packages].sort((a, b) => a.localeCompare(b)),
    deprecatedPackages: deprecatedPackageNames(governance).sort((a, b) => a.localeCompare(b)),
  };
}
