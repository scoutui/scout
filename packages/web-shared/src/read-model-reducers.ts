import type {
  RepoSummary,
  RepoDetail,
  ScanFinding,
  ComponentRow,
  PackageSummary,
  PackageDetail,
  PackageRepoVersionCell,
  PackageComponentRow,
  ComponentSummary,
  ScannedComponent,
  ComponentDetailHead,
  OccurrenceRow,
  ComponentKind,
  CrossRepoComponentDetail,
  Tag,
  GovernanceRecord,
  RepoDelta,
  VersionRange,
} from "./dto.js";
import { compareCliVersions } from "@scoutui/scan-format/cli-version";
import { resolveTags } from "./tags.js";
import { resolveGovernance, isDeprecated, governingRecord, componentDeprecated, type GovernanceLookup } from "./governance.js";
import { parseQuery, matchesQuery } from "./query.js";
import { isUsed, strongerUsage } from "./usage.js";
import type { DigestScan } from "./digest.js";
import { shownWrittenName } from "./display-name.js";
import { disambiguatorOf, governanceKey, presentIdentity, tagClaimants, type GovernanceIdentity, type PresentableComponent } from "./present-identity.js";
import { displayNameCollisionKey } from "./projection-context.js";
import { representativeUsage } from "./representative.js";
import { diffForScan, repoDelta } from "./scan-diff.js";
import { scanOrderTime } from "./scan-order.js";
import type { BasedOnFact, ComponentFact, FactScan, DetailRow, OccurrenceModelRow, GraphRow } from "./read-models.js";
import type { CompositionGraph } from "./composition-graph.js";

/** The fact fields `presentIdentity` reads. */
type IdentityFact = Pick<ComponentFact, keyof PresentableComponent>;
export type RepoFact = IdentityFact & Pick<ComponentFact, "id" | "stats" | "usage">;
export type ComponentRowFact = RepoFact & Pick<ComponentFact, "displayName" | "writtenNames" | "disambiguator" | "version" | "usedIn" | "apiUsage" | "basedOn">;
export type SummaryFact = RepoFact & Pick<ComponentFact, "displayName" | "writtenNames">;
export type PackageDetailFact = SummaryFact & Pick<ComponentFact, "version" | "usedIdentityKey" | "basedOn">;
export type CrossRepoFact = IdentityFact & Pick<ComponentFact, "id" | "stats" | "displayName" | "version">;
export type PackageFact = IdentityFact & Pick<ComponentFact, "id" | "packages" | "usedIdentityKey" | "stats" | "basedOn">;

/** The governance lookup a stored row carries; null when its component is ungovernable. */
const storedLookup = ({ packageName, exportName }: GovernanceIdentity): GovernanceLookup | null =>
  packageName === null ? null : { packageName, name: exportName };

/** A component as one scan holds it. */
type ScanUsage<C> = { meta: FactScan["meta"]; component: C };

/** How a component seen in several scans is presented: as its `representativeUsage` presents it. */
function presentAcrossScans(usages: ScanUsage<IdentityFact & Pick<ComponentFact, "displayName">>[]) {
  const usage = representativeUsage(usages);
  if (usage === null) throw new Error("A component presented across scans needs at least one usage");
  const { kind, packageName, scope } = presentIdentity(usage.component);
  return { kind, packageName, scope, displayName: usage.component.displayName };
}

/** The entry point or file of a component seen in several scans, read from the usage `presentAcrossScans` presents. */
function disambiguatorAcrossScans(usages: ScanUsage<IdentityFact>[]): string | null {
  const usage = representativeUsage(usages);
  return usage === null ? null : disambiguatorOf(presentIdentity(usage.component));
}

/** The other names files render a component seen in several scans under: those of the usage `presentAcrossScans` presents, then the rest. No field when there are none. */
function writtenNamesAcrossScans(usages: ScanUsage<IdentityFact & Pick<ComponentFact, "displayName" | "writtenNames">>[]): { writtenNames?: string[] } {
  const presented = representativeUsage(usages)?.component;
  if (!presented) return {};
  const names = new Set([presented, ...usages.map(u => u.component)].flatMap(c => c.writtenNames));
  const writtenNames = [...names].filter(name => shownWrittenName(name, presented.displayName) !== undefined);
  return writtenNames.length > 0 ? { writtenNames } : {};
}

/** Rows keep their disambiguator only where another row shares their package and name. */
function disambiguateCollisions<R extends { displayName: string; disambiguator: string | null }>(rows: R[], packageOf: (row: R) => string | null): R[] {
  const key = (row: R) => displayNameCollisionKey(packageOf(row), row.displayName);
  const counts = new Map<string, number>();
  for (const row of rows) counts.set(key(row), (counts.get(key(row)) ?? 0) + 1);
  return rows.map(row => ((counts.get(key(row)) ?? 0) > 1 ? row : { ...row, disambiguator: null }));
}

/** Totals for one component id across scans. */
type CrossScanBucket<C> = { totalOccurrences: number; deprecated: boolean; repoIds: Set<string>; usage: ComponentFact["usage"]; usages: ScanUsage<C>[] };

export function reduceComponentDetailHead(row: DetailRow, governance: GovernanceRecord[] = [], fact?: Pick<ComponentFact, "attribution">): ComponentDetailHead {
  const lookup = storedLookup(row.governanceTarget);
  const status = resolveGovernance(lookup, governance);
  return { ...row.head, claimedBy: fact ? tagClaimants(fact) : [], deprecated: isDeprecated(status), migrationStatus: status, governedByRecordId: governingRecord(lookup, governance)?.id ?? null };
}

export function reduceOccurrences(rows: Iterable<OccurrenceModelRow>, componentId: string): OccurrenceRow[] {
  return [...rows].filter(row => row.componentId === componentId).sort((a, b) =>
    a.occurrence.filePath.localeCompare(b.occurrence.filePath) || a.occurrence.line - b.occurrence.line || a.occurrence.column - b.occurrence.column || a.ordinal - b.ordinal,
  ).map(row => row.occurrence);
}

export function reduceCompositionGraph(rows: Iterable<GraphRow>, governance: GovernanceRecord[] = []): CompositionGraph {
  const nodes: Array<{ ordinal: number; node: CompositionGraph["nodes"][number] }> = [];
  const edges: Array<{ ordinal: number; edge: CompositionGraph["edges"][number] }> = [];
  for (const row of rows) {
    if (row.kind === "graph-node") nodes.push({ ordinal: row.ordinal, node: { ...row.node, deprecated: isDeprecated(resolveGovernance(storedLookup(row.governanceTarget), governance)) } });
    if (row.kind === "graph-edge") edges.push(row);
  }
  return {
    nodes: nodes.sort((a, b) => b.node.occurrenceCount - a.node.occurrenceCount || a.ordinal - b.ordinal).map(row => row.node),
    edges: edges.sort((a, b) => b.edge.count - a.edge.count || a.ordinal - b.ordinal).map(row => row.edge),
  };
}

export function reduceRepoSummary(
  artifact: FactScan<RepoFact>,
  ctx: { scanCount: number; delta: RepoDelta | null },
  governance: GovernanceRecord[] = [],
): RepoSummary {
  const { meta, components } = artifact;
  const repo = meta.repo;

  let external = 0;
  let local = 0;
  let totalOccurrences = 0;
  const packages = new Set<string>();
  const frameworks = new Map<ComponentKind, number>();
  let deprecated = 0;

  for (const c of components) {
    const { scope, packageName, kind } = presentIdentity(c);
    if (scope === "external") external++;
    else local++;
    if (isUsed(c) && componentDeprecated(c, governance)) deprecated++;
    totalOccurrences += c.stats.occurrenceCount;
    if (packageName) packages.add(packageName);
    frameworks.set(kind, (frameworks.get(kind) ?? 0) + 1);
  }

  const frameworkCounts = [...frameworks.entries()]
    .map(([kind, count]) => ({ kind, count }))
    .sort((a, b) => b.count - a.count);

  return {
    repoId: repo.id,
    gitRemote: repo.gitRemote ?? null,
    branch: repo.branch,
    commit: repo.commit,
    committedAt: meta.committedAt,
    arrivedAt: meta.arrivedAt,
    scanCount: ctx.scanCount,
    // Every component in the scan, rendered or not: the repo page lists the same set.
    componentCount: components.length,
    externalComponentCount: external,
    localComponentCount: local,
    packageCount: packages.size,
    deprecatedCount: deprecated,
    totalOccurrences,
    frameworkCounts,
    delta: ctx.delta,
  };
}

export function reduceRepoDetail(
  artifact: FactScan<RepoFact>,
  ctx: { scanCount: number; digests: DigestScan[]; tags: Tag[]; findings: ScanFinding[] },
  governance: GovernanceRecord[] = [],
): RepoDetail {
  // Baseline is the scan immediately before the shown scan, so an older
  // `?scan=` compares against its own predecessor, never against the newest.
  const diff = diffForScan(ctx.digests, artifact.meta.scanId, governance, ctx.tags);
  const summary = reduceRepoSummary(
    artifact,
    { scanCount: ctx.scanCount, delta: diff === null ? null : repoDelta(diff) },
    governance,
  );
  return {
    ...summary,
    initialCommit: artifact.meta.repo.initialCommit ?? null,
    scanId: artifact.meta.scanId,
    scannerVersion: artifact.meta.scannerVersion,
    diff,
    scope: artifact.meta.scope ?? null,
    findings: ctx.findings,
  };
}

export function reduceComponentRows(
  artifact: FactScan<ComponentRowFact>,
  q: string,
  governance: GovernanceRecord[] = [],
  tags: Tag[] = [],
): ComponentRow[] {
  const { ast, error } = parseQuery(q);
  if (error) return []; // malformed query → no rows (not match-all)

  const rows: ComponentRow[] = [];
  for (const c of artifact.components) {
    if (ast && !matchesQuery(ast, c, governance, tags)) continue;

    const { kind, scope, packageName } = presentIdentity(c);
    const lookup = governanceKey(c);
    const status = resolveGovernance(lookup, governance);
    rows.push({
      componentId: c.id,
      kind,
      scope,
      packageName,
      displayName: c.displayName,
      ...(c.writtenNames.length > 0 ? { writtenNames: c.writtenNames } : {}),
      disambiguator: c.disambiguator,
      version: c.version ?? null,
      occurrenceCount: c.stats.occurrenceCount,
      fileCount: c.stats.fileCount,
      ...(c.usedIn != null ? { usedIn: c.usedIn } : {}),
      deprecated: componentDeprecated(c, governance),
      ...(isDeprecated(status) ? { migration: { status, recordId: governingRecord(lookup, governance)?.id ?? null } } : {}),
      tags: resolveTags(packageName, tags),
      // Carried through unchanged: `artifact` is one repo's one scan, so there is
      // no cross-repo or cross-scan count to reconcile here (unlike `usage` or
      // `totalOccurrences` elsewhere in this file, which do add up across scans).
      ...(c.apiUsage ? { apiUsage: c.apiUsage } : {}),
      // A fact projected before `basedOn` existed reads it as null.
      ...(c.basedOn != null ? { basedOn: { componentId: c.basedOn.componentId, displayName: c.basedOn.displayName, packageName: c.basedOn.packageName } } : {}),
    });
  }
  return rows;
}

function versionRangeOf(versions: Set<string>): VersionRange {
  const sorted = [...versions].sort(compareCliVersions);
  const [oldest] = sorted;
  const newest = sorted.at(-1);
  return oldest === undefined || newest === undefined ? null : { oldest, newest };
}

export function reducePackagesAcrossScans(artifacts: FactScan<PackageFact>[], governance: GovernanceRecord[] = []): PackageSummary[] {
  // Map: packageName → accumulator
  const acc = new Map<string, {
    consumers: Set<string>;
    // Used-component keys, not a raw appearance count: a component
    // reached the same way from N repos still contributes 1 if it's used in at least one.
    usedKeys: Set<string>;
    totalOccurrences: number;
    deprecatedIds: Set<string>;
    versions: Set<string>;
  }>();

  const entryOf = (pkg: string) => {
    let entry = acc.get(pkg);
    if (!entry) {
      entry = { consumers: new Set(), usedKeys: new Set(), totalOccurrences: 0, deprecatedIds: new Set(), versions: new Set() };
      acc.set(pkg, entry);
    }
    return entry;
  };
  for (const a of artifacts) {
    for (const c of a.components) {
      for (const { packageName: pkg, versions } of c.packages) {
        const entry = entryOf(pkg);
        entry.consumers.add(a.meta.repo.id);
        if (c.usedIdentityKey !== null) entry.usedKeys.add(c.usedIdentityKey);
        entry.totalOccurrences += c.stats.occurrenceCount;
        if (c.usedIdentityKey !== null && componentDeprecated(c, governance)) entry.deprecatedIds.add(c.id);
        for (const version of versions) entry.versions.add(version);
      }
      // A component based on a package's component credits that package its uses (`throughCredit`).
      const credit = throughCredit(c);
      if (credit === null) continue;
      const entry = entryOf(credit.packageName);
      entry.consumers.add(a.meta.repo.id);
      if (c.usedIdentityKey !== null) entry.usedKeys.add(credit.componentId);
      entry.totalOccurrences += c.stats.occurrenceCount;
      if (credit.version !== null) entry.versions.add(credit.version);
    }
  }

  return [...acc.entries()]
    .map(([packageName, e]) => ({
      packageName,
      consumerCount: e.consumers.size,
      componentCount: e.usedKeys.size,
      totalOccurrences: e.totalOccurrences,
      deprecatedCount: e.deprecatedIds.size,
      distinctVersionCount: e.versions.size,
      versionRange: versionRangeOf(e.versions),
    }))
    .sort((a, b) => b.totalOccurrences - a.totalOccurrences);
}

/**
 * The package component a component credits its uses to because it's based on it (an AEM proxy of a Core Component),
 * or null. A component based on one in its own package credits nothing more: its uses are the package's already.
 */
function throughCredit(c: Pick<ComponentFact, "basedOn" | "identity" | "framework" | "attribution" | "owningPackage">): (BasedOnFact & { packageName: string }) | null {
  const base = c.basedOn;
  if (base == null || base.packageName === null || base.packageName === presentIdentity(c).packageName) return null;
  return { ...base, packageName: base.packageName };
}

export function reducePackageDetail(
  artifacts: FactScan<PackageDetailFact>[],
  packageName: string,
  governance: GovernanceRecord[] = [],
): PackageDetail | null {
  const cellKey = (repoId: string, version: string | null) =>
    `${repoId} ${version ?? ""}`;
  const cells = new Map<string, PackageRepoVersionCell>();
  const componentBuckets = new Map<string, CrossScanBucket<PackageDetailFact>>();
  const unlinked = new Map<string, NonNullable<PackageComponentRow["unlinkedRepos"]>>();
  const consumers = new Set<string>();
  const versions = new Set<string>();
  // Headline count = distinct used identities, not raw appearances;
  // the full `components` list below stays complete regardless.
  const usedKeys = new Set<string>();
  let totalOccurrences = 0;
  let found = false;

  // Components based on one of this package's: base id → its name and version, and the uses each credits it.
  const throughBases = new Map<string, { base: BasedOnFact; kind: string; credits: NonNullable<PackageComponentRow["through"]>; repoIds: Set<string>; fileCount: number; used: boolean }>();
  for (const a of artifacts) {
    const repoId = a.meta.repo.id;
    const committedAt = a.meta.committedAt;
    for (const c of a.components) {
      const credit = throughCredit(c);
      if (credit?.packageName === packageName) {
        found = true;
        consumers.add(repoId);
        if (c.usedIdentityKey !== null) usedKeys.add(credit.componentId);
        totalOccurrences += c.stats.occurrenceCount;
        if (credit.version !== null) versions.add(credit.version);
        const cKey = cellKey(repoId, credit.version);
        const cell = cells.get(cKey);
        if (cell) cell.occurrenceCount += c.stats.occurrenceCount;
        else cells.set(cKey, { repoId, version: credit.version, occurrenceCount: c.stats.occurrenceCount, committedAt });
        const entry = throughBases.get(credit.componentId) ?? { base: credit, kind: presentIdentity(c).kind, credits: [], repoIds: new Set<string>(), fileCount: 0, used: false };
        entry.credits.push({ componentId: c.id, displayName: c.displayName, repoId, occurrenceCount: c.stats.occurrenceCount });
        entry.repoIds.add(repoId);
        entry.fileCount += c.stats.fileCount;
        entry.used ||= c.usedIdentityKey !== null;
        throughBases.set(credit.componentId, entry);
        continue;
      }
      const heldUnder = presentIdentity(c).packageName;
      if (heldUnder !== packageName) {
        unlinked.set(c.id, [...(unlinked.get(c.id) ?? []), { repoId, packageName: heldUnder, occurrenceCount: c.stats.occurrenceCount }]);
        continue;
      }
      found = true;

      const dep = componentDeprecated(c, governance);

      consumers.add(repoId);
      if (c.usedIdentityKey !== null) usedKeys.add(c.usedIdentityKey);
      totalOccurrences += c.stats.occurrenceCount;
      if (c.version) versions.add(c.version);

      const version = c.version ?? null;
      const cKey = cellKey(repoId, version);
      const existingCell = cells.get(cKey);
      if (existingCell) {
        existingCell.occurrenceCount += c.stats.occurrenceCount;
      } else {
        cells.set(cKey, { repoId, version, occurrenceCount: c.stats.occurrenceCount, committedAt });
      }

      addToBucket(componentBuckets, a.meta, c, dep);
    }
  }

  if (!found) return null;

  const direct = [...componentBuckets].map(([componentId, b]): PackageComponentRow => {
      const { displayName, kind, scope } = presentAcrossScans(b.usages);
      const unlinkedRepos = unlinked.get(componentId)?.sort((a, z) => z.occurrenceCount - a.occurrenceCount);
      return {
        componentId,
        displayName,
        kind,
        scope,
        ...writtenNamesAcrossScans(b.usages),
        disambiguator: disambiguatorAcrossScans(b.usages),
        totalOccurrences: b.totalOccurrences,
        fileCount: b.usages.reduce((n, u) => n + u.component.stats.fileCount, 0),
        consumerCount: b.repoIds.size,
        repos: b.usages
          .map(({ meta, component }) => ({ repoId: meta.repo.id, version: component.version ?? null, occurrenceCount: component.stats.occurrenceCount }))
          .sort((a, z) => z.occurrenceCount - a.occurrenceCount),
        ...(unlinkedRepos ? { unlinkedRepos } : {}),
        deprecated: b.deprecated,
        usage: b.usage,
      };
    });
  // A base credited through others: its row gains those uses, or it gets a row of its own when no scan holds it.
  const rows = direct.map((row) => {
    const via = throughBases.get(row.componentId);
    if (via === undefined) return row;
    throughBases.delete(row.componentId);
    return withThrough(row, via.credits, via.repoIds, via.fileCount, via.used);
  });
  for (const [componentId, via] of throughBases) {
    rows.push(withThrough({
      componentId, displayName: via.base.displayName, kind: via.kind, scope: "external", disambiguator: null,
      totalOccurrences: 0, fileCount: 0, consumerCount: 0, repos: [], deprecated: false, usage: "none",
    }, via.credits, via.repoIds, via.fileCount, via.used));
  }
  const components = disambiguateCollisions(rows, () => packageName).sort((a, b) => b.totalOccurrences - a.totalOccurrences);

  return {
    packageName,
    consumerCount: consumers.size,
    componentCount: usedKeys.size,
    totalOccurrences,
    deprecatedCount: components.filter(row => row.deprecated && isUsed(row)).length,
    distinctVersionCount: versions.size,
    versionRange: versionRangeOf(versions),
    cells: [...cells.values()],
    components,
  };
}

export function reduceComponentsAcrossScans(
  artifacts: FactScan<SummaryFact>[],
  governance: GovernanceRecord[] = [],
): ComponentSummary[] {
  const byId = new Map<string, CrossScanBucket<SummaryFact>>();
  for (const a of artifacts) {
    for (const c of a.components) addToBucket(byId, a.meta, c, componentDeprecated(c, governance));
  }
  return disambiguateCollisions(
    [...byId].map(([componentId, b]): ComponentSummary => {
      const [soleRepoId] = b.repoIds;
      return {
        componentId,
        ...presentAcrossScans(b.usages),
        ...writtenNamesAcrossScans(b.usages),
        disambiguator: disambiguatorAcrossScans(b.usages),
        totalOccurrences: b.totalOccurrences,
        repoCount: b.repoIds.size,
        repoId: b.repoIds.size === 1 ? soleRepoId ?? null : null,
        deprecated: b.deprecated,
        usage: b.usage,
      };
    }),
    row => row.packageName,
  ).sort((a, b) => b.totalOccurrences - a.totalOccurrences);
}

/**
 * Every component `latest` and `older` hold, presented as `reduceComponentsAcrossScans` presents them. A component only
 * `older` holds has no uses, and `lastSeenAt` is when the scan `older` holds it under was made.
 */
export function reduceScannedComponents(
  latest: FactScan<SummaryFact>[],
  older: FactScan<SummaryFact>[],
  governance: GovernanceRecord[] = [],
): ScannedComponent[] {
  const lastSeen = new Map(older.flatMap(scan => scan.components.map(c => [c.id, scanOrderTime(scan.meta)] as const)));
  return reduceComponentsAcrossScans([...latest, ...older], governance).map(row => {
    const lastSeenAt = lastSeen.get(row.componentId);
    return lastSeenAt === undefined ? { ...row, lastSeenAt: null } : { ...row, totalOccurrences: 0, lastSeenAt };
  });
}

function addToBucket<C extends Pick<ComponentFact, "id" | "stats" | "usage">>(
  buckets: Map<string, CrossScanBucket<C>>, meta: FactScan["meta"], c: C, deprecated: boolean,
): void {
  const bucket = buckets.get(c.id) ?? { totalOccurrences: 0, deprecated: false, repoIds: new Set<string>(), usage: c.usage, usages: [] };
  bucket.totalOccurrences += c.stats.occurrenceCount;
  bucket.deprecated ||= deprecated;
  bucket.repoIds.add(meta.repo.id);
  bucket.usage = strongerUsage(bucket.usage, c.usage);
  bucket.usages.push({ meta, component: c });
  buckets.set(c.id, bucket);
}

/** `row` with the uses components based on it credit it: in its total, its repos and its own `through` list. */
function withThrough(
  row: PackageComponentRow,
  credits: NonNullable<PackageComponentRow["through"]>,
  repoIds: ReadonlySet<string>,
  fileCount: number,
  used: boolean,
): PackageComponentRow {
  const throughCount = credits.reduce((n, c) => n + c.occurrenceCount, 0);
  const repos = new Map(row.repos.map((r) => [r.repoId, { ...r }]));
  for (const credit of credits) {
    const r = repos.get(credit.repoId) ?? { repoId: credit.repoId, version: null, occurrenceCount: 0 };
    r.occurrenceCount += credit.occurrenceCount;
    repos.set(credit.repoId, r);
  }
  return {
    ...row,
    directOccurrences: row.totalOccurrences,
    totalOccurrences: row.totalOccurrences + throughCount,
    fileCount: row.fileCount + fileCount,
    consumerCount: new Set([...row.repos.map((r) => r.repoId), ...repoIds]).size,
    repos: [...repos.values()].sort((a, z) => z.occurrenceCount - a.occurrenceCount),
    through: [...credits].sort((a, z) => z.occurrenceCount - a.occurrenceCount),
    usage: used ? "direct" : row.usage,
  };
}

export function reduceCrossRepoComponent(latestArtifacts: FactScan<CrossRepoFact>[], componentId: string): CrossRepoComponentDetail | null {
  const found = latestArtifacts.flatMap(({ meta, components }) => components.filter(c => c.id === componentId).map(component => ({ meta, component })));
  if (!found.length) return null;
  return {
    componentId,
    displayName: presentAcrossScans(found).displayName,
    totalOccurrences: found.reduce((sum, u) => sum + u.component.stats.occurrenceCount, 0),
    usages: found
      .map(({ meta, component }) => ({
        repoId: meta.repo.id,
        packageName: presentIdentity(component).packageName,
        version: component.version ?? null,
        occurrenceCount: component.stats.occurrenceCount,
        committedAt: meta.committedAt,
      }))
      .sort((x, y) => y.occurrenceCount - x.occurrenceCount),
  };
}
