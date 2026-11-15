import { randomUUID } from "node:crypto";
import type { Pool, PoolClient } from "pg";
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { sql } from "drizzle-orm";
import { GovernanceTargetConflictError, ReadModelUnavailableError, type ScanFallback, type SkippedScans, type StorageDriver } from "../storage.js";
import type {
  Tag, TagColour, TagInput, Dashboard, DashboardInput, DashboardConfig, DashboardScope, ChartVisibility,
  GovernanceRecord, GovernanceInput, Disposition, ComponentRow, PackageSource, PackageSourceSuggestion,
} from "../dto.js";
import {
  CHART_RESULTS_FORMAT_VERSION, chartResultKey, enqueueChartResults, type DashboardPreview, type RegistryResult, type StoredPreview, type StoredRegistry,
} from "../chart-results.js";
import type { GovernanceTracking } from "../governance-tracking.js";
import type { RecordAuthors } from "../governance.js";
import {
  reduceRepoSummary, reduceRepoDetail, reduceComponentRows, reduceComponentDetailHead,
  reduceOccurrences, reducePackagesAcrossScans, reducePackageDetail,
  reduceComponentsAcrossScans, reduceScannedComponents, reduceCrossRepoComponent, reduceCompositionGraph,
} from "../read-model-reducers.js";
import { repoDeltas } from "../scan-diff.js";
import { newestScanFirst, newestScanFirstSql } from "../scan-order.js";
import { ReadModelReader, scanModelReady, type ScanModelHeader, type ScanSelection } from "./read-model-reader.js";
import { matchSourceComponent, sourceApiUsage, withSourceDeclaredApi, type SourceDeclaredApi } from "../package-sources.js";
import type { Identity } from "@scoutui/scan-format";

type DashboardDbRow = {
  id: string; name: string; description: string | null; config: DashboardConfig; visibility: ChartVisibility;
  created_by_user_id: string | null; creator_name: string | null; creator_email: string | null; creator_removed: boolean;
  created_at: string | Date; updated_at: string | Date;
};

const dashboardColumns = sql`
  dashboards.id, dashboards.name, dashboards.description, dashboards.config, dashboards.visibility,
  dashboards.created_by_user_id, creator.name AS creator_name, creator.email AS creator_email,
  (creator.id IS NOT NULL AND creator.role IS NULL) AS creator_removed, dashboards.created_at, dashboards.updated_at
  FROM dashboards LEFT JOIN "user" creator ON creator.id = dashboards.created_by_user_id`;

function toDashboard(r: DashboardDbRow): Dashboard {
  return {
    id: r.id, name: r.name, description: r.description, config: r.config, visibility: r.visibility,
    createdByUserId: r.created_by_user_id, createdBy: r.creator_name ?? r.creator_email, creatorRemoved: r.creator_removed,
    createdAt: new Date(r.created_at).toISOString(), updatedAt: new Date(r.updated_at).toISOString(),
  };
}

const identityFields = ["identity", "framework", "attribution", "owningPackage"] as const;
const repoFields = ["id", ...identityFields, "stats", "usage"] as const;
const rowFields = [...repoFields, "displayName", "writtenNames", "disambiguator", "version", "usedIn", "apiUsage"] as const;
const summaryFields = [...repoFields, "displayName"] as const;
const packageFields = [...summaryFields, "version", "usedIdentityKey"] as const;

export class PostgresDriver implements StorageDriver {
  private readonly db: NodePgDatabase;
  private readonly skipped: SkippedScans = { fallbacks: [], gaps: [] };

  constructor(private readonly pool: Pool, private readonly client?: PoolClient) {
    this.db = drizzle(client ?? pool);
  }

  async withReadSnapshot<T>(fn: (driver: StorageDriver) => Promise<T>): Promise<T> {
    if (this.client) return fn(this);
    const client = await this.pool.connect();
    try {
      await client.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY");
      const result = await fn(new PostgresDriver(this.pool, client));
      await client.query("COMMIT");
      return result;
    } catch (error) {
      await client.query("ROLLBACK").catch(() => {});
      throw error;
    } finally {
      client.release();
    }
  }

  skippedScans(): SkippedScans {
    return { fallbacks: [...this.skipped.fallbacks], gaps: [...this.skipped.gaps] };
  }

  /** The repos whose newest scans aren't ready, as a read of every repo's latest scan skips them, read outside a snapshot. */
  async latestScanFallbacks(): Promise<ScanFallback[]> {
    const client = this.client ?? await this.pool.connect();
    try {
      const skipped: SkippedScans = { fallbacks: [], gaps: [] };
      await new ReadModelReader(client, skipped).select(undefined, { latestOnly: true }).catch((error: unknown) => {
        if (!(error instanceof ReadModelUnavailableError)) throw error;
      });
      return skipped.fallbacks;
    } finally {
      if (!this.client) client.release();
    }
  }

  private async writeWithResults<T>(fn: (db: NodePgDatabase, client: PoolClient) => Promise<T>): Promise<T> {
    if (this.client) throw new Error("Cannot write through a read snapshot");
    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");
      const result = await fn(drizzle(client), client);
      await enqueueChartResults(client);
      await client.query("COMMIT");
      return result;
    } catch (error) {
      await client.query("ROLLBACK").catch(() => {});
      throw error;
    } finally {
      client.release();
    }
  }

  private read<T>(fn: (reader: ReadModelReader, driver: StorageDriver) => Promise<T>): Promise<T> {
    return this.withReadSnapshot(driver => {
      const snapshot = driver as PostgresDriver;
      if (!snapshot.client) throw new Error("Missing snapshot client");
      return fn(new ReadModelReader(snapshot.client, snapshot.skipped), driver);
    });
  }

  async listRepos() {
    return this.read(async (reader, snapshot) => {
      const scans = await reader.select(undefined, { latestOnly: true });
      const tags = await snapshot.listTags();
      const governance = await snapshot.listGovernance();
      const digests = await reader.digests(await reader.select(undefined, { newestPerRepo: 2 }));
      const deltas = repoDeltas(digests, governance, tags);
      const facts = await reader.facts(scans, repoFields);
      return facts.map((fact, index) => ({ fact, scanCount: scans[index]?.scan_count ?? 0 }))
        .sort((a, b) => newestScanFirst(a.fact.meta, b.fact.meta))
        .map(({ fact, scanCount }) => reduceRepoSummary(fact, {
          scanCount, delta: deltas.get(fact.meta.repo.id) ?? null,
        }, governance));
    });
  }

  async listRepoIds() {
    const result = await this.db.execute(sql`SELECT repo_id FROM repos ORDER BY repo_id`);
    return (result.rows as { repo_id: string }[]).map(row => row.repo_id);
  }

  async getRepo(repoId: string, scanId?: string) {
    return this.read(async (reader, snapshot) => {
      const scans = await reader.selectRepoDetail(repoId, scanId);
      const selected = scans[0];
      if (!selected) return null;
      const facts = await reader.facts([selected], repoFields);
      const fact = facts[0];
      if (!fact) return null;
      const tags = await snapshot.listTags();
      const governance = await snapshot.listGovernance();
      const digests = await reader.digests(scans);
      const [view] = await reader.repos([selected]);
      if (!view) return null;
      return reduceRepoDetail(fact, { scanCount: selected.scan_count, digests, tags, findings: view.findings }, governance);
    });
  }

  async getRepoHead(repoId: string) {
    return this.read(async reader => {
      const view = (await reader.repos(await reader.select(repoId, { latestOnly: true })))[0];
      return view ? { gitRemote: view.meta.repo.gitRemote ?? null, commit: view.meta.repo.commit } : null;
    });
  }

  async listScans(repoId: string) {
    const result = await this.db.execute(sql`
      SELECT scans.scan_id, scans.committed_at, scans.created_at, scans.commit_sha, scans.branch, model.projection_version, model.format_version,
        model.state, model.build_revision, model.expected_counts, model.actual_counts, model.details_retained,
        uploader.name AS uploader_name, uploader.email AS uploader_email
      FROM scans LEFT JOIN scan_read_models model USING (scan_id) LEFT JOIN "user" uploader ON uploader.id = scans.uploaded_by_user_id
      WHERE scans.repo_id = ${repoId}
      ORDER BY ${sql.raw(newestScanFirstSql("scans"))}`);
    return (result.rows as ({
      scan_id: string; committed_at: string | Date; created_at: string | Date; commit_sha: string; branch: string | null;
      uploader_name: string | null; uploader_email: string | null;
    } & ScanModelHeader)[]).map(row => ({
      scanId: row.scan_id, committedAt: new Date(row.committed_at).toISOString(), arrivedAt: new Date(row.created_at).toISOString(),
      commit: row.commit_sha, branch: row.branch,
      uploadedBy: row.uploader_email === null ? null : { name: row.uploader_name, email: row.uploader_email },
      ready: scanModelReady(row),
    }));
  }

  async listScanDigests(repoId?: string, opts?: { latestOnly?: boolean; newestPerRepo?: number; componentIds?: string[] }) {
    return this.read(async reader => reader.digests(await reader.select(repoId, { ...opts, record: !opts?.componentIds }), opts?.componentIds));
  }

  async listComponentsForRepo(repoId: string, q: string, scanId?: string, options: { sourceApis?: boolean } = {}) {
    return this.read(async (reader, snapshot) => {
      const scans = await reader.select(repoId, scanId ? { scanId } : { latestOnly: true });
      const fact = (await reader.facts(scans, rowFields))[0];
      const [scan] = scans;
      if (!fact || !scan) return [];
      const rows = reduceComponentRows(fact, q, await snapshot.listGovernance(), await snapshot.listTags());
      // A use of a package with a source repo, and no declared API of its own, counts its props against the source's.
      // Only a scan that keeps its details has the prop names to count.
      if (options.sourceApis === false || !scanModelReady(scan, true)) return rows;
      const listed = new Set(rows.map(row => row.componentId));
      const using = fact.components.filter(c => !c.apiUsage && listed.has(c.id));
      const sources = await this.sourceDeclaredApis(reader, using);
      if (!sources.size) return rows;
      const passed = await reader.passedPropNames(scan, [...sources.keys()]);
      return rows.map((row): ComponentRow => {
        const source = sources.get(row.componentId);
        const names = passed.get(row.componentId);
        const apiUsage = source && names ? sourceApiUsage(names, source.head) : null;
        return apiUsage && source ? { ...row, apiUsage, declaredIn: source.repoId } : row;
      });
    });
  }

  /**
   * For each of `components` that is a package export of a package with a source repo, the declared API of the
   * component that the source repo's latest scan declares for it (see `matchSourceComponent`), keyed by the using
   * component's id. Left out: a component of a package without a source, one the source's latest scan doesn't match
   * or declares no API for, and every one whose source repo has no ready scan keeping its details.
   */
  private async sourceDeclaredApis(reader: ReadModelReader, components: { id: string; identity: Identity }[]): Promise<Map<string, SourceDeclaredApi>> {
    const exports = components.flatMap(c => (c.identity.kind === "package-export" ? [{ id: c.id, ...c.identity }] : []));
    const found = new Map<string, SourceDeclaredApi>();
    if (!exports.length) return found;
    const links = await reader.packageSources([...new Set(exports.map(e => e.packageName))]);
    for (const [repoId, packageNames] of groupBy(links, link => link.repoId, link => link.packageName)) {
      const scan = await this.latestWithDetails(reader, repoId);
      if (!scan) continue;
      const wanted = new Map<string, string>();
      for (const packageName of packageNames) {
        const [declaring] = await reader.facts([scan], ["id", "identity", "apiUsage"], { packageName });
        const candidates = (declaring?.components ?? []).flatMap(c => (c.identity.kind === "repository-declaration" && c.apiUsage
          ? [{ componentId: c.id, exportName: c.identity.exportName, filePath: c.identity.filePath }] : []));
        for (const use of exports) {
          if (use.packageName !== packageName) continue;
          const match = matchSourceComponent(use, candidates);
          if (match) wanted.set(use.id, match.componentId);
        }
      }
      const heads = await reader.declaringHeads(scan, [...new Set(wanted.values())]);
      for (const [useId, sourceId] of wanted) {
        const head = heads.get(sourceId);
        if (head?.hasDeclaredApi) found.set(useId, { repoId, head });
      }
    }
    return found;
  }

  /** `repoId`'s newest ready scan when it keeps its details, or null; never fails the read it is part of. */
  private async latestWithDetails(reader: ReadModelReader, repoId: string): Promise<ScanSelection | null> {
    try {
      const [scan] = await reader.select(repoId, { latestOnly: true, record: false });
      return scan && scanModelReady(scan, true) ? scan : null;
    } catch (error) {
      if (error instanceof ReadModelUnavailableError) return null;
      throw error;
    }
  }

  async getComponentDetailHead(repoId: string, componentId: string, scanId?: string) {
    return this.read(async (reader, snapshot) => {
      const scans = await reader.select(repoId, scanId ? { scanId } : { latestOnly: true });
      const [scan] = scans;
      if (scanId && (!scan || !scanModelReady(scan, true))) return null;
      const row = await reader.detail(scans, componentId);
      if (!row) return null;
      const fact = (await reader.facts(scans, ["id", "identity", "attribution", "apiUsage"], { componentId }))[0]?.components[0];
      const head = reduceComponentDetailHead(row, await snapshot.listGovernance(), fact);
      if (!fact || fact.apiUsage) return head;
      const source = (await this.sourceDeclaredApis(reader, [fact])).get(componentId);
      return source ? withSourceDeclaredApi(head, source) : head;
    });
  }

  async getComponentUsage(repoId: string, componentId: string) {
    return this.read(async reader => {
      return reduceOccurrences(await reader.occurrences(await reader.select(repoId, { latestOnly: true }), componentId), componentId);
    });
  }

  async getCompositionGraph(repoId: string) {
    return this.read(async (reader, snapshot) => {
      const scans = await reader.select(repoId, { latestOnly: true });
      if (!scans.length) return null;
      return reduceCompositionGraph(await reader.graph(scans), await snapshot.listGovernance());
    });
  }

  async listPackages(repoId?: string) {
    return this.read(async (reader, snapshot) => {
      const scans = await reader.select(repoId, { latestOnly: true });
      const facts = await reader.facts(scans, ["id", "packages", "usedIdentityKey", "stats", ...identityFields]);
      return reducePackagesAcrossScans(facts, await snapshot.listGovernance());
    });
  }

  async getPackage(packageName: string) {
    return this.read(async (reader, snapshot) => {
      const scans = await reader.select(undefined, { latestOnly: true });
      const facts = await reader.facts(scans, packageFields, { packageName });
      return reducePackageDetail(facts, packageName, await snapshot.listGovernance());
    });
  }

  async listComponents() {
    return this.read(async (reader, snapshot) => {
      const facts = await reader.facts(await reader.select(undefined, { latestOnly: true }), summaryFields);
      return reduceComponentsAcrossScans(facts, await snapshot.listGovernance());
    });
  }

  async listScannedComponents(repoId?: string) {
    return this.read(async (reader, snapshot) => {
      const latest = await reader.select(repoId, { latestOnly: true });
      const older = await reader.lastHeldFacts(await reader.select(repoId, { record: false }), latest, summaryFields);
      return reduceScannedComponents(await reader.facts(latest, summaryFields), older, await snapshot.listGovernance());
    });
  }

  async getCrossRepoComponent(componentId: string) {
    return this.read(async (reader, snapshot) => {
      const facts = await reader.facts(await reader.select(undefined, { latestOnly: true }), ["id", ...identityFields, "stats", "displayName", "version"], { componentId });
      return reduceCrossRepoComponent(facts, componentId, await snapshot.listGovernance());
    });
  }

  async getOtherRepoCounts(repoId: string, scanId: string) {
    return this.read(async reader => {
      const [shown] = await reader.select(repoId, { scanId });
      if (!shown) return null;
      const others = (await reader.select(undefined, { latestOnly: true, record: false })).filter(scan => scan.repo_id !== repoId);
      return reader.countHolders(shown, others);
    });
  }

  // ---- Package sources ----

  async listPackageSources(repoId?: string): Promise<PackageSource[]> {
    const result = await this.db.execute(sql`
      SELECT package_name, repo_id FROM package_sources WHERE ${repoId ?? null}::text IS NULL OR repo_id = ${repoId ?? null}
      ORDER BY package_name`);
    return (result.rows as { package_name: string; repo_id: string }[]).map(r => ({ packageName: r.package_name, repoId: r.repo_id }));
  }

  async setPackageSource(packageName: string, repoId: string, userId?: string): Promise<string | null> {
    const result = await this.db.execute(sql`
      WITH added AS (
        INSERT INTO package_sources (package_name, repo_id, created_by_user_id) VALUES (${packageName}, ${repoId}, ${userId ?? null})
        ON CONFLICT (package_name) DO NOTHING RETURNING repo_id
      )
      SELECT repo_id FROM added UNION ALL SELECT repo_id FROM package_sources WHERE package_name = ${packageName}`);
    const [source] = result.rows as { repo_id: string }[];
    return source?.repo_id ?? null;
  }

  async removePackageSource(packageName: string, repoId: string): Promise<void> {
    await this.db.execute(sql`DELETE FROM package_sources WHERE package_name = ${packageName} AND repo_id = ${repoId}`);
  }

  async listDeclaredPackages(repoId: string): Promise<PackageSourceSuggestion[]> {
    return this.read(async reader => {
      let latest: ScanSelection[];
      try {
        latest = await reader.select(undefined, { latestOnly: true, record: false });
      } catch (error) {
        if (error instanceof ReadModelUnavailableError) return [];
        throw error;
      }
      const mine = latest.find(scan => scan.repo_id === repoId);
      if (!mine) return [];
      const others = latest.filter(scan => scan.repo_id !== repoId).map(scan => scan.scan_id);
      return reader.declaredPackages(mine, others);
    });
  }

  // ---- Tags ----

  async listTags(): Promise<Tag[]> {
    const result = await this.db.execute(sql<{
      id: string; value: string; category: string | null; color: TagColour;
      rule: { glob: string[]; exact: string[] };
    }>`SELECT id, value, category, color, rule FROM tags ORDER BY value`);
    return (result.rows as {
      id: string; value: string; category: string | null; color: TagColour;
      rule: { glob: string[]; exact: string[] };
    }[]).map((r) => ({ id: r.id, value: r.value, category: r.category, color: r.color, rule: r.rule }));
  }

  async upsertTag(input: TagInput, userId?: string): Promise<Tag> {
    const id = input.id ?? randomUUID();
    const ruleJson = JSON.stringify(input.rule);
    const author = userId ?? null;
    await this.writeWithResults(db => db.execute(sql`
      INSERT INTO tags (id, value, category, color, rule, created_by_user_id, updated_by_user_id, updated_at)
      VALUES (${id}, ${input.value}, ${input.category}, ${input.color}, ${ruleJson}::jsonb, ${author}, ${author}, now())
      ON CONFLICT (id) DO UPDATE SET
        value = EXCLUDED.value, category = EXCLUDED.category,
        color = EXCLUDED.color, rule = EXCLUDED.rule,
        updated_by_user_id = EXCLUDED.updated_by_user_id, updated_at = now()
    `));
    return { id, value: input.value, category: input.category, color: input.color, rule: input.rule };
  }

  async deleteTag(id: string): Promise<void> {
    await this.writeWithResults(db => db.execute(sql`DELETE FROM tags WHERE id = ${id}`));
  }

  // ---- Governance ----

  async listGovernance(): Promise<GovernanceRecord[]> {
    const result = await this.db.execute(sql<{
      id: string; grain: "package" | "component"; target_package: string;
      target_export: string | null; disposition: Disposition;
      created_at: string | Date; updated_at: string | Date;
    }>`SELECT id, grain, target_package, target_export, disposition, created_at, updated_at FROM governance`);
    return (result.rows as {
      id: string; grain: "package" | "component"; target_package: string;
      target_export: string | null; disposition: Disposition;
      created_at: string | Date; updated_at: string | Date;
    }[]).map((r) => ({
      id: r.id, grain: r.grain, targetPackage: r.target_package, targetExport: r.target_export,
      disposition: r.disposition,
      createdAt: new Date(r.created_at).toISOString(), updatedAt: new Date(r.updated_at).toISOString(),
    }));
  }

  async listGovernanceAuthors(): Promise<Record<string, RecordAuthors>> {
    const result = await this.db.execute(sql`
      SELECT governance.id, creator.name AS creator_name, creator.email AS creator_email,
        editor.name AS editor_name, editor.email AS editor_email
      FROM governance
      LEFT JOIN "user" creator ON creator.id = governance.created_by_user_id
      LEFT JOIN "user" editor ON editor.id = governance.updated_by_user_id`);
    return Object.fromEntries((result.rows as {
      id: string; creator_name: string | null; creator_email: string | null; editor_name: string | null; editor_email: string | null;
    }[]).map((r) => [r.id, { createdBy: r.creator_name ?? r.creator_email, updatedBy: r.editor_name ?? r.editor_email }]));
  }

  async createGovernance(input: GovernanceInput, userId?: string): Promise<GovernanceRecord> {
    const id = randomUUID();
    const dispJson = JSON.stringify(input.disposition);
    const author = userId ?? null;
    return this.writeWithResults(async (db, client) => {
      const result = await db.execute(sql`
        INSERT INTO governance (id, grain, target_package, target_export, disposition, created_by_user_id, updated_by_user_id, updated_at)
        VALUES (${id}, ${input.grain}, ${input.targetPackage}, ${input.targetExport}, ${dispJson}::jsonb, ${author}, ${author}, now())
        ON CONFLICT (target_package, target_export) DO NOTHING
        RETURNING id
      `);
      if (result.rows.length === 0) {
        throw new GovernanceTargetConflictError(input.targetPackage, input.targetExport);
      }
      return this.governanceById(client, id);
    });
  }

  async updateGovernance(id: string, input: GovernanceInput, userId?: string): Promise<GovernanceRecord> {
    const dispJson = JSON.stringify(input.disposition);
    return this.writeWithResults(async (db, client) => {
      const result = await db
        .execute(sql`
          UPDATE governance SET
            grain = ${input.grain},
            target_package = ${input.targetPackage},
            target_export = ${input.targetExport},
            disposition = ${dispJson}::jsonb,
            updated_by_user_id = ${userId ?? null},
            updated_at = now()
          WHERE id = ${id}
          RETURNING id
        `)
        .catch((err: { cause?: { code?: string } }) => {
          // 23505 = unique_violation: the new target belongs to another record.
          // drizzle wraps the pg error in a DrizzleQueryError, and the pg error
          // code lives on `.cause.code`, not `.code` on the wrapper itself.
          if (err.cause?.code === "23505") {
            throw new GovernanceTargetConflictError(input.targetPackage, input.targetExport);
          }
          throw err;
        });
      if (result.rows.length === 0) throw new Error(`updateGovernance: no record with id ${id}`);
      return this.governanceById(client, id);
    });
  }

  private async governanceById(client: PoolClient, id: string): Promise<GovernanceRecord> {
    const stored = (await new PostgresDriver(this.pool, client).listGovernance()).find((r) => r.id === id);
    if (!stored) throw new Error(`governance row ${id} missing after write`);
    return stored;
  }

  async deleteGovernance(id: string): Promise<void> {
    await this.writeWithResults(db => db.execute(sql`DELETE FROM governance WHERE id = ${id}`));
  }

  // ---- Dashboards ----

  async listDashboards(): Promise<Dashboard[]> {
    const result = await this.db.execute(sql<DashboardDbRow>`SELECT ${dashboardColumns} ORDER BY dashboards.name`);
    return (result.rows as DashboardDbRow[]).map(toDashboard);
  }

  async getDashboard(id: string): Promise<Dashboard | null> {
    const result = await this.db.execute(sql<DashboardDbRow>`SELECT ${dashboardColumns} WHERE dashboards.id = ${id}`);
    const row = (result.rows as DashboardDbRow[])[0];
    return row ? toDashboard(row) : null;
  }

  async upsertDashboard(input: DashboardInput): Promise<Dashboard> {
    const id = input.id ?? randomUUID();
    const configJson = JSON.stringify(input.config);
    return this.writeWithResults(async (db, client) => {
      await db.execute(sql`
        INSERT INTO dashboards (id, name, description, config, visibility, created_by_user_id, updated_at)
        VALUES (${id}, ${input.name}, ${input.description}, ${configJson}::jsonb, ${input.visibility}, ${input.createdByUserId ?? null}, now())
        ON CONFLICT (id) DO UPDATE SET
          name = EXCLUDED.name, description = EXCLUDED.description, config = EXCLUDED.config, visibility = EXCLUDED.visibility, updated_at = now()
      `);
      const stored = await new PostgresDriver(this.pool, client).getDashboard(id);
      if (!stored) throw new Error(`upsertDashboard: row ${id} missing after write`);
      return stored;
    });
  }

  async deleteDashboard(id: string): Promise<void> {
    await this.writeWithResults(db => db.execute(sql`DELETE FROM dashboards WHERE id = ${id}`));
  }

  async setDashboardVisibility(id: string, visibility: ChartVisibility): Promise<void> {
    await this.db.execute(sql`UPDATE dashboards SET visibility = ${visibility} WHERE id = ${id}`);
  }

  // ---- Stored chart results ----

  private async storedResult<T>(key: string): Promise<{ payload: T; snapshotAt: string } | null> {
    const result = await this.db.execute(sql`
      SELECT payload, snapshot_at FROM chart_results WHERE key = ${key} AND format_version = ${CHART_RESULTS_FORMAT_VERSION}`);
    const row = (result.rows as { payload: T; snapshot_at: string | Date }[])[0];
    return row ? { payload: row.payload, snapshotAt: new Date(row.snapshot_at).toISOString() } : null;
  }

  async getStoredTracking(scope: DashboardScope): Promise<GovernanceTracking[] | null> {
    const stored = await this.storedResult<GovernanceTracking[]>(
      scope.kind === "all" ? chartResultKey.tracking : chartResultKey.repoTracking(scope.repoId));
    return stored ? stored.payload : null;
  }

  async getStoredRegistry(): Promise<StoredRegistry | null> {
    const stored = await this.storedResult<RegistryResult>(chartResultKey.registry);
    return stored ? { ...stored.payload, snapshotAt: stored.snapshotAt } : null;
  }

  async getStoredPreviews(): Promise<Record<string, StoredPreview>> {
    const prefix = chartResultKey.preview("");
    const result = await this.db.execute(sql`
      SELECT key, payload, snapshot_at FROM chart_results
      WHERE starts_with(key, ${prefix}) AND format_version = ${CHART_RESULTS_FORMAT_VERSION}`);
    return Object.fromEntries((result.rows as { key: string; payload: DashboardPreview; snapshot_at: string | Date }[])
      .map(row => [row.key.slice(prefix.length), { ...row.payload, snapshotAt: new Date(row.snapshot_at).toISOString() }]));
  }

  async latestScanArrivedAt(): Promise<string | null> {
    const result = await this.db.execute(sql`SELECT max(created_at) AS arrived_at FROM scans`);
    const latest = (result.rows as { arrived_at: string | Date | null }[])[0]?.arrived_at;
    return latest ? new Date(latest).toISOString() : null;
  }
}

function groupBy<T, V>(items: readonly T[], key: (item: T) => string, value: (item: T) => V): Map<string, V[]> {
  const groups = new Map<string, V[]>();
  for (const item of items) groups.set(key(item), [...(groups.get(key(item)) ?? []), value(item)]);
  return groups;
}
