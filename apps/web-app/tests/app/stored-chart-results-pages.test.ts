// @vitest-environment jsdom
import type { Pool } from "pg";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Children, isValidElement, type ReactNode } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { enqueueChartResults, PostgresDriver, PROJECTION_VERSION, type Dashboard, type GovernanceRecord, type StorageDriver } from "@scoutui/web-shared";
import { artifact, component, packageExport, resolvedAt } from "../../../../packages/web-shared/tests/helpers/builders.ts";
import { genericArtifacts } from "../../../../packages/web-shared/tests/helpers/fixtures.ts";
import { processChartResultsJob } from "../../src/lib/chart-results-job.ts";
import { claimScanJob, enqueueScanJob, failScanJob, SCAN_JOB_PRIORITY } from "../../src/lib/scan-jobs.ts";
import { publishScan } from "../../src/lib/scan-projection.ts";
import type { Identity, Person } from "../../src/lib/access.ts";
import { withReadModelDatabase } from "../helpers/read-model-db.ts";

const { DATABASE_URL: databaseUrl } = process.env;

let driver: StorageDriver;
let database: Pool;
vi.mock("@/lib/storage", () => ({ getStorage: () => driver }));
vi.mock("@/db/client", () => ({ getPool: () => database }));
const editor: Person = { kind: "person", userId: "editor", email: "ana@example.com", name: null, role: "editor", roleSource: "people" };
let reader: Identity | null = editor;
vi.mock("@/lib/identity", () => ({ identify: async () => reader }));
vi.mock("next/navigation", async () => ({
  ...(await vi.importActual<typeof import("next/navigation")>("next/navigation")),
  useRouter: () => ({ refresh: () => {} }),
  useSearchParams: () => new URLSearchParams(),
}));

type Props = { children?: ReactNode; crumbs?: unknown; text?: string; tracking?: { id: string; kind: string }[] | null; notice?: unknown; packageNames?: string[]; description?: string; action?: ReactNode; used?: unknown };

/** The text the page renders itself, joined; child components are not rendered. */
/** The text in a tree, including text passed to a component through an element-valued prop, such as PageHeader's `meta`. */
function textOf(node: ReactNode): string {
  return Children.toArray(node).map(child => {
    if (typeof child === "string" || typeof child === "number") return String(child);
    if (!isValidElement<Props>(child)) return "";
    const fromProps = Object.entries(child.props).filter(([key, value]) => key !== "children" && isValidElement(value)).map(([, value]) => textOf(value as ReactNode));
    return [...fromProps, textOf(child.props.children as ReactNode)].join("");
  }).join("");
}

function allPropsFor(node: ReactNode, name: string, found: Props[] = []): Props[] {
  for (const child of Children.toArray(node)) {
    if (!isValidElement<Props>(child)) continue;
    if (typeof child.type === "function" && child.type.name === name) found.push(child.props);
    allPropsFor(child.props.children, name, found);
    for (const [key, value] of Object.entries(child.props)) {
      if (key !== "children" && isValidElement(value)) allPropsFor(value, name, found);
    }
  }
  return found;
}

function hrefsIn(node: ReactNode, found: string[] = []): string[] {
  for (const child of Children.toArray(node)) {
    if (!isValidElement<{ children?: ReactNode; href?: unknown }>(child)) continue;
    if (typeof child.props.href === "string") found.push(child.props.href);
    hrefsIn(child.props.children, found);
    for (const [key, value] of Object.entries(child.props)) {
      if (key !== "children" && isValidElement(value)) hrefsIn(value, found);
    }
  }
  return found;
}

/** Each `<section>` in the tree: its heading's text and the links it holds. */
function sections(node: ReactNode, found: { heading: string; links: string[] }[] = []): { heading: string; links: string[] }[] {
  for (const child of Children.toArray(node)) {
    if (!isValidElement<Props>(child)) continue;
    if (child.type === "section") {
      const heading = Children.toArray(child.props.children).find(c => isValidElement(c) && c.type === "h2");
      found.push({ heading: textOf(heading), links: hrefsIn(child.props.children) });
    } else sections(child.props.children, found);
  }
  return found;
}

const preparing = { state: "preparing", scans: [], retryable: true };

type Seeded = { retired: GovernanceRecord; unseen: GovernanceRecord; saved: Dashboard };

async function seed(pool: Pool): Promise<Seeded> {
  for (const artifact of genericArtifacts()) await publishScan(pool, artifact, { uploadedByUserId: null });
  await pool.query("UPDATE scans SET artifact = '{}'::json");
  driver = new PostgresDriver(pool);
  database = pool;
  return {
    retired: await driver.createGovernance({ grain: "package", targetPackage: "@sample/core", targetExport: null, disposition: { kind: "retired", reason: "Retired" } }),
    unseen: await driver.createGovernance({ grain: "package", targetPackage: "@sample/unused", targetExport: null, disposition: { kind: "retired", reason: "Retired" } }),
    saved: await driver.upsertDashboard({ visibility: "everyone", name: "Local usage", description: null, config: { scope: { kind: "all" }, cohorts: [{ kind: "local" }], chartType: "trend", metric: "count" } }),
  };
}

async function storeResults(pool: Pool) {
  const job = await claimScanJob(pool, "stored-results-pages");
  if (job?.kind !== "results") throw new Error("Expected a queued results job");
  expect(await processChartResultsJob(pool, job, new AbortController().signal)).toBe("written");
}

function trackingParams(id: string, repo?: string) {
  return { params: Promise.resolve({ dashboardId: encodeURIComponent(id) }), searchParams: Promise.resolve(repo ? { repo } : {}) };
}

afterEach(() => {
  vi.restoreAllMocks();
  reader = editor;
});

describe.skipIf(!databaseUrl)("pages serving stored chart results", { timeout: 30_000 }, () => {
  it("renders /charts previews from stored results without reading digests or tags, and no tracking rows", async () => {
    await withReadModelDatabase(async pool => {
      const { saved } = await seed(pool);
      const unfound = { kind: "component", componentId: "component-in-no-scan" } as const;
      const gone = await driver.upsertDashboard({ visibility: "everyone", name: "Gone repo", description: null, config: { scope: { kind: "repo", repoId: "repo-gone" }, cohorts: [unfound], chartType: "bars", metric: "count" } });
      await pool.query("INSERT INTO repos (repo_id) VALUES ('repo-unscanned')");
      const unscanned = await driver.upsertDashboard({ visibility: "everyone", name: "Unscanned repo", description: null, config: { scope: { kind: "repo", repoId: "repo-unscanned" }, cohorts: [{ kind: "local" }], chartType: "bars", metric: "count" } });
      const lost = await driver.upsertDashboard({ visibility: "everyone", name: "Lost component", description: null, config: { scope: { kind: "all" }, cohorts: [{ kind: "local" }, unfound], chartType: "bars", metric: "count" } });
      await storeResults(pool);
      await driver.upsertDashboard({ visibility: "everyone", id: saved.id, name: saved.name, description: null, config: { ...saved.config, cohorts: [...saved.config.cohorts, unfound] } });
      const digests = vi.spyOn(PostgresDriver.prototype, "listScanDigests");
      const tags = vi.spyOn(PostgresDriver.prototype, "listTags");
      const { default: page } = await import("@/app/charts/page");
      const tree = await page();
      expect(digests).not.toHaveBeenCalled();
      expect(tags).not.toHaveBeenCalled();
      expect(allPropsFor(tree, "MigrationTable")).toEqual([]);
      const previews = await driver.getStoredPreviews();
      expect([previews[gone.id]?.missing, previews[saved.id]?.missing]).toEqual([true, false]);
      expect(allPropsFor(tree, "DashboardSparkline")).toEqual([
        expect.objectContaining({ uid: gone.id, view: previews[gone.id]?.view }),
        expect.objectContaining({ uid: saved.id, view: previews[saved.id]?.view }),
        expect.objectContaining({ uid: lost.id, view: previews[lost.id]?.view }),
        expect.objectContaining({ uid: unscanned.id, view: previews[unscanned.id]?.view }),
      ]);
      expect(allPropsFor(tree, "DashboardScopeBadge")).toEqual([
        expect.objectContaining({ scope: gone.config.scope, missing: "repo" }),
        { scope: saved.config.scope },
        { scope: lost.config.scope },
        expect.objectContaining({ scope: unscanned.config.scope, missing: "scans" }),
      ]);
      // Only the lost chart: the gone repo's badge already explains its chart, and the
      // saved chart changed after its preview was stored.
      expect(allPropsFor(tree, "UnknownComponentsBadge")).toHaveLength(1);
      expect(allPropsFor(tree, "ChartResultsState")).toEqual([{ notice: { unavailable: preparing, fallbacks: [] }, besideNumbers: true }]);
    });
  });

  it("lists charts shared with everyone, a person's own private charts under Private, and other people's only for Admins", async () => {
    await withReadModelDatabase(async pool => {
      const { saved } = await seed(pool);
      await pool.query(`INSERT INTO "user" (id, name, email) VALUES ('editor', 'Ana Lopez', 'ana@example.com'), ('other', 'Bo Chen', 'bo@example.com')`);
      const mine = await driver.upsertDashboard({ visibility: "private", name: "My draft", description: null, config: saved.config, createdByUserId: "editor" });
      const theirs = await driver.upsertDashboard({ visibility: "private", name: "Their draft", description: null, config: saved.config, createdByUserId: "other" });
      const link = (chart: Dashboard) => `/charts/${encodeURIComponent(chart.id)}`;
      const { default: page } = await import("@/app/charts/page");

      const creatorTree = await page();
      expect(sections(creatorTree)).toEqual([
        { heading: "Shared charts · 1", links: [link(saved)] },
        { heading: "Private · 1", links: [link(mine)] },
      ]);
      expect(textOf(creatorTree)).toContain("2 charts");

      reader = { ...editor, userId: "someone-else" };
      const otherTree = await page();
      expect(sections(otherTree)).toEqual([{ heading: "Shared charts · 1", links: [link(saved)] }]);
      expect(textOf(otherTree)).toContain("1 chart");

      reader = { ...editor, userId: "someone-else", role: "admin" };
      const adminTree = await page();
      expect(sections(adminTree)).toEqual([
        { heading: "Shared charts · 1", links: [link(saved)] },
        { heading: "Other people's charts · 2", links: [link(mine), link(theirs)] },
      ]);
      expect(textOf(adminTree)).toContain("Created by Bo Chen");
      expect(textOf(adminTree)).toContain("3 charts");
    });
  });

  it("gives search the charts each person can see, by id, name and kind only", async () => {
    await withReadModelDatabase(async pool => {
      const { saved } = await seed(pool);
      await pool.query(`INSERT INTO "user" (id, name, email) VALUES ('editor', 'Ana Lopez', 'ana@example.com')`);
      const draft = await driver.upsertDashboard({ visibility: "private", name: "My draft", description: "Kept", config: { ...saved.config, chartType: "bars" }, createdByUserId: "editor" });
      const { GET } = await import("@/app/api/search/route");
      const charts = async (identity: Identity | null) => {
        reader = identity;
        return (await (await GET()).json()).charts;
      };
      const shared = { id: saved.id, name: "Local usage", chartType: "trend" };
      const mine = { id: draft.id, name: "My draft", chartType: "bars" };
      expect(await charts(editor)).toEqual([shared, mine]);
      expect(await charts({ ...editor, userId: "someone-else" })).toEqual([shared]);
      expect(await charts({ ...editor, userId: "someone-else", role: "admin" })).toEqual([shared, mine]);
      expect(await charts({ kind: "guest" })).toEqual([shared]);
      expect(await charts(null)).toEqual([]);
    });
  });

  it("gives search each migration record with the page that charts it, and none for a record no scan has a use of or one changed since the results", async () => {
    await withReadModelDatabase(async pool => {
      const { retired, unseen } = await seed(pool);
      const by = { packageName: "@sample/new", exportName: "Button" };
      const button = await driver.createGovernance({ grain: "component", targetPackage: "@sample/core", targetExport: "Button", disposition: { kind: "superseded", by } });
      const field = await driver.createGovernance({ grain: "component", targetPackage: "@sample/mixed", targetExport: "Field", disposition: { kind: "superseded", by } });
      await enqueueChartResults(pool);
      await storeResults(pool);
      const { GET } = await import("@/app/api/search/route");
      const records = async () => (await (await GET()).json()).records;
      const replacement = { name: "Button", packageName: "@sample/new" };
      const expected = (retiredPage: string | null) => expect.arrayContaining([
        { id: button.id, name: "Button", packageName: "@sample/core", replacement, trackingId: `migration:${button.id}` },
        { id: field.id, name: "Field", packageName: "@sample/mixed", replacement, trackingId: `migration:${button.id}` },
        { id: retired.id, name: "@sample/core", packageName: null, replacement: null, trackingId: retiredPage },
        { id: unseen.id, name: "@sample/unused", packageName: null, replacement: null, trackingId: null },
      ]);
      expect(await records()).toEqual(expected(`retirement:${retired.id}`));
      await driver.updateGovernance(retired.id, { grain: "package", targetPackage: "@sample/core", targetExport: null, disposition: { kind: "retired", reason: "Use the new package" } });
      reader = { kind: "guest" };
      expect(await records()).toEqual(expected(null));
      reader = null;
      expect(await records()).toEqual([]);
    });
  });

  it("renders the preparing state and an empty sparkline slot on /charts before results are stored", async () => {
    await withReadModelDatabase(async pool => {
      const { saved } = await seed(pool);
      const { default: page } = await import("@/app/charts/page");
      const tree = await page();
      expect(allPropsFor(tree, "ChartResultsState")).toEqual([{ notice: { unavailable: preparing, fallbacks: [] }, besideNumbers: false }]);
      expect(allPropsFor(tree, "DashboardSparkline")).toEqual([expect.objectContaining({ uid: saved.id, view: null })]);
    });
  });

  it("shows an Editor New chart and the empty state's hint and link on /charts, and a Viewer only the title", async () => {
    await withReadModelDatabase(async pool => {
      for (const artifact of genericArtifacts()) await publishScan(pool, artifact, { uploadedByUserId: null });
      driver = new PostgresDriver(pool);
      database = pool;
      const { default: page } = await import("@/app/charts/page");

      reader = { ...editor, role: "viewer" };
      const viewerTree = await page();
      expect(hrefsIn(viewerTree)).not.toContain("/charts/new");
      expect(allPropsFor(viewerTree, "EmptyState")).toEqual([{ title: "No charts yet." }]);

      reader = editor;
      const editorTree = await page();
      expect(hrefsIn(editorTree)).toContain("/charts/new");
      const [chartsEmpty] = allPropsFor(editorTree, "EmptyState");
      expect(chartsEmpty?.description).toBe("Compare libraries, packages or components across scans.");
      expect(hrefsIn(chartsEmpty?.action)).toEqual(["/charts/new"]);
    });
  });

  it("serves /migrations progress, stats and sources from stored results without reading digests", async () => {
    await withReadModelDatabase(async pool => {
      const { retired, unseen } = await seed(pool);
      await storeResults(pool);
      const digests = vi.spyOn(PostgresDriver.prototype, "listScanDigests");
      const { default: page } = await import("@/app/migrations/page");
      const tree = await page();
      expect(digests).not.toHaveBeenCalled();
      const registry = await driver.getStoredRegistry();
      expect(registry?.stats[unseen.id]?.status).toBe("unseen");
      const tracking = await driver.getStoredTracking({ kind: "all" });
      expect(tracking?.filter(entry => entry.kind === "retirement").map(entry => entry.id)).toEqual([`retirement:${retired.id}`]);
      expect(allPropsFor(tree, "GovernanceManager")).toEqual([expect.objectContaining({ stats: registry?.stats, tracking, sources: registry?.sources, sourcesUnavailable: null })]);
      expect(allPropsFor(tree, "ChartResultsState")).toEqual([]);
      const { default: packages } = await import("@/app/packages/page");
      const packageNames = allPropsFor(await packages(), "TagsPanel")[0]?.packageNames;
      expect(digests).not.toHaveBeenCalled();
      expect(packageNames).toContain("@sample/core");
      expect(packageNames).toEqual([...new Set(packageNames)].sort((a, b) => a.localeCompare(b)));
    });
  });

  it("shows no data for a record changed since the registry was stored, and for its package's total, keeping other packages' counts, and counts records by state only while every record has one", async () => {
    await withReadModelDatabase(async pool => {
      for (const artifact of genericArtifacts()) await publishScan(pool, artifact, { uploadedByUserId: null });
      await pool.query("UPDATE scans SET artifact = '{}'::json");
      driver = new PostgresDriver(pool);
      database = pool;
      const button = { grain: "component", targetPackage: "@sample/core", targetExport: "Button", disposition: { kind: "retired", reason: "Retired" } } as const;
      const changed = await driver.createGovernance(button);
      await driver.createGovernance({ ...button, targetExport: "InNoScan" });
      const kept = await driver.createGovernance({ ...button, targetPackage: "@sample/mixed", targetExport: "Field" });
      await storeResults(pool);
      const { default: page } = await import("@/app/migrations/page");
      expect(allPropsFor(await page(), "GovernanceManager")).toEqual([expect.objectContaining({ summary: ["2 in progress", "1 not in any scan"] })]);
      await driver.updateGovernance(changed.id, { ...button, disposition: { kind: "retired", reason: "Use the new button" } });
      const tree = await page();
      render(tree);
      const header = screen.getByRole("button", { name: "Records in @sample/core" });
      fireEvent.click(header);
      fireEvent.click(screen.getByRole("button", { name: "Records in @sample/mixed" }));
      const count = (row: Element | null) => [...(row?.closest("tr")?.querySelectorAll("td") ?? [])].at(-3)?.textContent.trim();
      expect(count(document.getElementById(`record-${changed.id}`))).toBe("No data");
      expect(count(header)).toBe("No data");
      expect(count(document.getElementById(`record-${kept.id}`))).toMatch(/^2 left/);
      expect(allPropsFor(tree, "GovernanceManager")).toEqual([expect.objectContaining({ summary: [] })]);
    });
  });

  it("keeps the governance manager and renders the preparing state before the registry is stored", async () => {
    await withReadModelDatabase(async pool => {
      const { retired } = await seed(pool);
      const { default: page } = await import("@/app/migrations/page");
      const tree = await page();
      expect(allPropsFor(tree, "ChartResultsState")).toEqual([{ notice: { unavailable: preparing, fallbacks: [] }, besideNumbers: false }]);
      expect(allPropsFor(tree, "GovernanceManager")).toEqual([
        expect.objectContaining({ records: expect.arrayContaining([expect.objectContaining({ id: retired.id })]), stats: {}, tracking: [], sources: [], sourcesUnavailable: "preparing" }),
      ]);
      const { default: packages } = await import("@/app/packages/page");
      expect(allPropsFor(await packages(), "TagsPanel")).toEqual([expect.objectContaining({ packageNames: null })]);
    });
  });

  it("renders stored tracking pages, prepares records the stored registry has not seen, and 404s unseen records", async () => {
    await withReadModelDatabase(async pool => {
      const { retired, unseen } = await seed(pool);
      await storeResults(pool);
      const added = await driver.createGovernance({ grain: "package", targetPackage: "@sample/mixed", targetExport: null, disposition: { kind: "retired", reason: "Retired" } });
      const digests = vi.spyOn(PostgresDriver.prototype, "listScanDigests");
      const { default: page } = await import("@/app/charts/[dashboardId]/page");
      const stored = (await driver.getStoredTracking({ kind: "all" }))?.find(entry => entry.id === `retirement:${retired.id}`);
      expect(stored).toBeDefined();
      const tree = await page(trackingParams(`retirement:${retired.id}`));
      expect(allPropsFor(tree, "LinkedDashboardChart")).toEqual([expect.objectContaining({ view: { kind: "series", series: stored?.series, coverage: stored?.coverage }, change: undefined, migration: false })]);
      expect(allPropsFor(tree, "ChartTrackingReadout")).toEqual([{ entry: stored, range: "all" }]);
      expect(allPropsFor(tree, "ChartExportProvider")).toEqual([{ title: "Retirement: @sample/core", children: expect.anything() }]);
      expect(allPropsFor(tree, "RememberPage")).toEqual([{ type: "retirement", id: `retirement:${retired.id}`, name: "@sample/core" }]);
      expect(allPropsFor(tree, "ChartMenu")).toEqual([{ id: `retirement:${retired.id}`, canDuplicate: false, visibility: null, canDelete: false }]);
      expect(allPropsFor(tree, "ChartVisibilityLabel")).toEqual([]);
      const waiting = await page(trackingParams(`retirement:${added.id}`));
      expect([allPropsFor(waiting, "ReadModelState"), allPropsFor(waiting, "RememberPage")]).toEqual([[preparing], []]);
      expect(digests).not.toHaveBeenCalled();
      await expect(page(trackingParams(`retirement:${unseen.id}`))).rejects.toThrow("NEXT_HTTP_ERROR_FALLBACK;404");
      await expect(page(trackingParams(`migration:${added.id}`))).rejects.toThrow("NEXT_HTTP_ERROR_FALLBACK;404");
      await expect(page(trackingParams("migration:missing"))).rejects.toThrow("NEXT_HTTP_ERROR_FALLBACK;404");
    });
  });

  it("opens the one chart of records that share a replacement from either record's link", async () => {
    await withReadModelDatabase(async pool => {
      await seed(pool);
      const by = { packageName: "@sample/new", exportName: "Button" };
      const first = await driver.createGovernance({ grain: "component", targetPackage: "@sample/core", targetExport: "Button", disposition: { kind: "superseded", by } });
      const second = await driver.createGovernance({ grain: "component", targetPackage: "@sample/mixed", targetExport: "Field", disposition: { kind: "superseded", by } });
      await enqueueChartResults(pool);
      await storeResults(pool);
      const { default: page } = await import("@/app/charts/[dashboardId]/page");
      const merged = `migration:${first.id}`;
      const tree = await page(trackingParams(merged));
      expect(allPropsFor(tree, "ChartTrackingReadout")).toEqual([{ entry: expect.objectContaining({ id: merged, recordIds: [first.id, second.id] }), range: "all" }]);
      const lines = (await driver.getStoredTracking({ kind: "all" }))?.find(entry => entry.id === merged)?.lines;
      expect(lines?.series.map(s => s.label)).toEqual(expect.arrayContaining(["Button · @sample/core", "Field · @sample/mixed", "Button · @sample/new"]));
      expect(allPropsFor(tree, "LinkedDashboardChart")).toEqual([expect.objectContaining({ view: expect.objectContaining({ series: lines?.series }), change: lines?.change, migration: true })]);
      await expect(page(trackingParams(`migration:${second.id}`))).rejects.toMatchObject({
        digest: expect.stringContaining(`;/charts/${encodeURIComponent(merged)};`),
      });
    });
  });

  it("opens a migration chart for one repo, and keeps the repo when a record's link leads to the shared chart", async () => {
    await withReadModelDatabase(async pool => {
      const { retired } = await seed(pool);
      const by = { packageName: "@sample/new", exportName: "Button" };
      const first = await driver.createGovernance({ grain: "component", targetPackage: "@sample/core", targetExport: "Button", disposition: { kind: "superseded", by } });
      const second = await driver.createGovernance({ grain: "component", targetPackage: "@sample/mixed", targetExport: "Field", disposition: { kind: "superseded", by } });
      await enqueueChartResults(pool);
      await storeResults(pool);
      const { default: page } = await import("@/app/charts/[dashboardId]/page");
      const merged = `migration:${first.id}`;
      const inRepo = (await driver.getStoredTracking({ kind: "repo", repoId: "repo-a" }))?.find(entry => entry.id === merged);
      const everywhere = (await driver.getStoredTracking({ kind: "all" }))?.find(entry => entry.id === merged);
      expect(inRepo?.series).not.toEqual(everywhere?.series);
      const tree = await page(trackingParams(merged, "repo-a"));
      expect(allPropsFor(tree, "ChartTrackingReadout")).toEqual([{ entry: inRepo, range: "all" }]);
      expect(hrefsIn(tree)).toContain("/repos/repo-a");
      expect(allPropsFor(tree, "PageHeader").map(props => props.crumbs)).toEqual([[{ href: "/repos", label: "Repos" }, { href: "/repos/repo-a?tab=migrations", label: "repo-a" }]]);
      const lineOf = (recordId: string) => inRepo?.lines?.series.find(line => line.cohortKey.endsWith(`:${recordId}`) && line.role === "deprecated")?.cohortKey ?? "no line";
      const used = (displayName: string) => expect.objectContaining({ displayName, occurrenceCount: 1, fileCount: 1 });
      expect(allPropsFor(tree, "LinkedDashboardChart")[0]?.used).toEqual({
        repoId: "repo-a",
        byKey: { [lineOf(first.id)]: [used("Button"), used("Button.Icon")], [lineOf(second.id)]: [used("Field")] },
      });
      const { generateMetadata } = await import("@/app/charts/[dashboardId]/page");
      expect(await generateMetadata(trackingParams(merged, "repo-a"))).toEqual({ title: "Migration: Button · @sample/core, Field · @sample/mixed → Button · @sample/new" });
      const shared = await page(trackingParams(merged));
      expect(allPropsFor(shared, "PageHeader").map(props => props.crumbs)).toEqual([[{ href: "/migrations", label: "Migrations" }]]);
      expect(allPropsFor(shared, "LinkedDashboardChart")[0]?.used).toBeUndefined();
      const retirement = await page(trackingParams(`retirement:${retired.id}`, "repo-a"));
      expect(allPropsFor(retirement, "LinkedDashboardChart")[0]?.used).toEqual({ repoId: "repo-a", byKey: { [`deprecated:${retired.id}`]: [used("sample-button")] } });
      await expect(page(trackingParams(merged, "missing"))).rejects.toThrow("NEXT_HTTP_ERROR_FALLBACK;404");
      await expect(page(trackingParams(`migration:${second.id}`, "repo-a"))).rejects.toMatchObject({
        digest: expect.stringContaining(`;/charts/${encodeURIComponent(merged)}?repo=repo-a;`),
      });
      await pool.query("UPDATE scan_read_models SET format_version = format_version + 1 WHERE scan_id IN (SELECT scan_id FROM scans WHERE repo_id = 'repo-a')");
      const unready = await page(trackingParams(merged, "repo-a"));
      expect(allPropsFor(unready, "LinkedDashboardChart")).toEqual([expect.objectContaining({ view: expect.objectContaining({ series: inRepo?.lines?.series ?? inRepo?.series }) })]);
      expect(allPropsFor(unready, "LinkedDashboardChart")[0]?.used).toBeUndefined();
    });
  });

  it("exports a migration chart under its heading, with no Duplicate or sharing", async () => {
    await withReadModelDatabase(async pool => {
      await seed(pool);
      const record = await driver.createGovernance({ grain: "component", targetPackage: "@sample/core", targetExport: "Button", disposition: { kind: "superseded", by: { packageName: "@sample/mixed", exportName: "Field" } } });
      await enqueueChartResults(pool);
      await storeResults(pool);
      const { default: page } = await import("@/app/charts/[dashboardId]/page");
      const tree = await page(trackingParams(`migration:${record.id}`));
      expect(allPropsFor(tree, "ChartExportProvider")).toEqual([{ title: "Migration: Button · @sample/core → Field · @sample/mixed", children: expect.anything() }]);
      expect(allPropsFor(tree, "ChartMenu")).toEqual([{ id: `migration:${record.id}`, canDuplicate: false, visibility: null, canDelete: false }]);
    });
  });

  it("heads a migration of more than two components with how many, and exports it under that heading", async () => {
    await withReadModelDatabase(async pool => {
      await seed(pool);
      const names = ["Badge", "Card", "Tooltip"];
      const legacy = names.map(name => component(packageExport("@sample/legacy", name)));
      await publishScan(pool, artifact({ repoId: "repo-c", scanId: "scan-legacy", scannedAt: "2026-06-02T00:00:00Z", components: legacy, occurrences: legacy.map((c, i) => resolvedAt(c, "src/app.tsx", i + 1)) }), { uploadedByUserId: null });
      const by = { packageName: "@sample/core", exportName: "Button" };
      const first = await driver.createGovernance({ grain: "component", targetPackage: "@sample/legacy", targetExport: "Badge", disposition: { kind: "superseded", by } });
      for (const name of names.slice(1)) await driver.createGovernance({ grain: "component", targetPackage: "@sample/legacy", targetExport: name, disposition: { kind: "superseded", by } });
      await enqueueChartResults(pool);
      await storeResults(pool);
      const { default: page } = await import("@/app/charts/[dashboardId]/page");
      const tree = await page(trackingParams(`migration:${first.id}`));
      expect(allPropsFor(tree, "ChartExportProvider")).toEqual([{ title: "Migration: 3 components · @sample/legacy → Button · @sample/core", children: expect.anything() }]);
      expect(textOf(tree)).toContain("Migration: 3 components · ");
      expect(allPropsFor(tree, "ChartTitleLabel").map(props => props.text)).toEqual(["@sample/legacy", "Button · @sample/core"]);
    });
  });

  it("says there's nothing to migrate on a migration chart whose old component no scan has a use of", async () => {
    await withReadModelDatabase(async pool => {
      await seed(pool);
      const unused = component(packageExport("@sample/legacy", "Badge"));
      await publishScan(pool, artifact({ repoId: "repo-c", scanId: "scan-unused", scannedAt: "2026-06-02T00:00:00Z", components: [unused], occurrences: [] }), { uploadedByUserId: null });
      const record = await driver.createGovernance({ grain: "component", targetPackage: "@sample/legacy", targetExport: "Badge", disposition: { kind: "superseded", by: { packageName: "@sample/core", exportName: "Button" } } });
      await enqueueChartResults(pool);
      await storeResults(pool);
      const { default: page } = await import("@/app/charts/[dashboardId]/page");
      const tree = await page(trackingParams(`migration:${record.id}`));
      expect(allPropsFor(tree, "EmptyState")).toEqual([expect.objectContaining({
        title: "No scan has found a use of Badge · @sample/legacy, so there's nothing to migrate.",
        description: "To count a repo that used it before its first scan, upload scans of that repo's older commits.",
      })]);
      expect(allPropsFor(tree, "LinkedDashboardChart")).toEqual([]);
      const inRepo = await page(trackingParams(`migration:${record.id}`, "repo-c"));
      expect(allPropsFor(inRepo, "EmptyState")).toEqual([expect.objectContaining({
        title: "No scan of repo-c has found a use of Badge · @sample/legacy, so there's nothing to migrate.",
        description: "To count uses from before this repo's first scan, upload scans of its older commits.",
      })]);
    });
  });

  it("prepares a tracking page when no registry is stored, and 404s an id whose prefix does not match the record", async () => {
    await withReadModelDatabase(async pool => {
      const { retired } = await seed(pool);
      const { default: page } = await import("@/app/charts/[dashboardId]/page");
      const superseded = await driver.createGovernance({ grain: "component", targetPackage: "@sample/core", targetExport: "Button", disposition: { kind: "superseded", by: { packageName: "@sample/new" } } });
      expect(allPropsFor(await page(trackingParams(`retirement:${retired.id}`)), "ReadModelState")).toEqual([preparing]);
      expect(allPropsFor(await page(trackingParams(`migration:${superseded.id}`)), "ReadModelState")).toEqual([preparing]);
      await expect(page(trackingParams(`migration:${retired.id}`))).rejects.toThrow("NEXT_HTTP_ERROR_FALLBACK;404");
      await expect(page(trackingParams(`retirement:${superseded.id}`))).rejects.toThrow("NEXT_HTTP_ERROR_FALLBACK;404");
    });
  });

  it("shows the preparing state beside stored results until a record change is applied, and 404s a deleted record's chart", async () => {
    await withReadModelDatabase(async pool => {
      const { retired } = await seed(pool);
      await storeResults(pool);
      const { default: governance } = await import("@/app/migrations/page");
      const { default: chart } = await import("@/app/charts/[dashboardId]/page");
      expect(allPropsFor(await governance(), "ChartResultsState")).toEqual([]);
      expect(allPropsFor(await chart(trackingParams(`retirement:${retired.id}`)), "ChartResultsState")).toEqual([]);
      await driver.deleteGovernance(retired.id);
      expect(allPropsFor(await governance(), "ChartResultsState")).toEqual([{ notice: { unavailable: preparing, fallbacks: [] }, besideNumbers: true }]);
      await expect(chart(trackingParams(`retirement:${retired.id}`))).rejects.toThrow("NEXT_HTTP_ERROR_FALLBACK;404");
      await storeResults(pool);
      expect(allPropsFor(await governance(), "ChartResultsState")).toEqual([]);
    });
  });

  it("recomputes stored results without a failed latest scan and shows its repo's row beside them", async () => {
    await withReadModelDatabase(async pool => {
      const { retired } = await seed(pool);
      await storeResults(pool);
      const registry = await driver.getStoredRegistry();
      const repoStored = await driver.getStoredTracking({ kind: "repo", repoId: "repo-b" });
      await pool.query("DELETE FROM scan_read_models WHERE scan_id = 'scan-current'");
      const client = await pool.connect();
      try { await enqueueScanJob(client, "scan-current", PROJECTION_VERSION, SCAN_JOB_PRIORITY.latest); } finally { client.release(); }
      const rebuild = await claimScanJob(pool, "stored-results-pages");
      if (rebuild?.scanId !== "scan-current") throw new Error("Expected the scan rebuild job");
      await failScanJob(pool, rebuild, { code: "projection_failed", message: "Projection failed" });
      const added = await driver.createGovernance({ grain: "package", targetPackage: "@sample/mixed", targetExport: null, disposition: { kind: "retired", reason: "Retired" } });
      const results = await claimScanJob(pool, "stored-results-pages");
      if (results?.kind !== "results") throw new Error("Expected a queued results job");
      expect(await processChartResultsJob(pool, results, new AbortController().signal)).toBe("written");
      const failed = { unavailable: null, fallbacks: [expect.objectContaining({ repoId: "repo-a", state: "failed", latest: expect.objectContaining({ scanId: "scan-current" }), shown: expect.objectContaining({ committedAt: "2026-06-01T00:00:00.000Z" }) })] };
      const governance = await import("@/app/migrations/page");
      const governanceTree = await governance.default();
      expect(allPropsFor(governanceTree, "ChartResultsState")).toEqual([{ notice: failed, besideNumbers: true }]);
      expect(allPropsFor(governanceTree, "GovernanceManager")).toEqual([expect.objectContaining({ stats: { ...registry?.stats, [added.id]: expect.anything() } })]);
      const charts = await import("@/app/charts/page");
      const chartsTree = await charts.default();
      expect(allPropsFor(chartsTree, "ChartResultsState")).toEqual([{ notice: failed, besideNumbers: true }]);
      const [manager] = allPropsFor(governanceTree, "GovernanceManager");
      expect(manager?.tracking?.filter(entry => entry.kind === "retirement").map(entry => entry.id).sort()).toEqual([`retirement:${retired.id}`, `retirement:${added.id}`].sort());
      const repo = await import("@/app/repos/[repoId]/page");
      const repoTree = await repo.default({ params: Promise.resolve({ repoId: "repo-b" }), searchParams: Promise.resolve({}) });
      expect(repoStored).not.toBeNull();
      const [migrations] = allPropsFor(repoTree, "RepoMigrationsPanel");
      expect(migrations?.notice).toBeNull();
      expect(migrations?.tracking?.map(entry => entry.id)).toEqual([...(repoStored ?? []).map(entry => entry.id), `retirement:${added.id}`]);
    });
  });

  it("shows a failed latest scan's row beside /charts stored previews", async () => {
    await withReadModelDatabase(async pool => {
      for (const artifact of genericArtifacts()) await publishScan(pool, artifact, { uploadedByUserId: null });
      await pool.query("UPDATE scans SET artifact = '{}'::json");
      driver = new PostgresDriver(pool);
      database = pool;
      const saved = await driver.upsertDashboard({ visibility: "everyone", name: "Local usage", description: null, config: { scope: { kind: "all" }, cohorts: [{ kind: "local" }], chartType: "trend", metric: "count" } });
      await storeResults(pool);
      const previews = await driver.getStoredPreviews();
      await pool.query("DELETE FROM scan_read_models WHERE scan_id = 'scan-current'");
      const client = await pool.connect();
      try { await enqueueScanJob(client, "scan-current", PROJECTION_VERSION, SCAN_JOB_PRIORITY.latest); } finally { client.release(); }
      const rebuild = await claimScanJob(pool, "stored-results-pages");
      if (rebuild?.scanId !== "scan-current") throw new Error("Expected the scan rebuild job");
      await failScanJob(pool, rebuild, { code: "projection_failed", message: "Projection failed" });
      await enqueueChartResults(pool);
      const results = await claimScanJob(pool, "stored-results-pages");
      if (results?.kind !== "results") throw new Error("Expected a queued results job");
      expect(await processChartResultsJob(pool, results, new AbortController().signal)).toBe("written");
      const failed = { unavailable: null, fallbacks: [expect.objectContaining({ repoId: "repo-a", state: "failed", latest: expect.objectContaining({ scanId: "scan-current" }), shown: expect.objectContaining({ committedAt: "2026-06-01T00:00:00.000Z" }) })] };
      const { default: page } = await import("@/app/charts/page");
      const tree = await page();
      expect(allPropsFor(tree, "ChartResultsState")).toEqual([{ notice: failed, besideNumbers: true }]);
      expect(allPropsFor(tree, "DashboardSparkline")).toEqual([expect.objectContaining({ uid: saved.id, view: previews[saved.id]?.view })]);
    });
  });

  it("shows a failed latest scan's row beside a tracking page's stored entry", async () => {
    await withReadModelDatabase(async pool => {
      const { retired } = await seed(pool);
      await storeResults(pool);
      const stored = (await driver.getStoredTracking({ kind: "all" }))?.find(entry => entry.id === `retirement:${retired.id}`);
      expect(stored).toBeDefined();
      await pool.query("DELETE FROM scan_read_models WHERE scan_id = 'scan-current'");
      const client = await pool.connect();
      try { await enqueueScanJob(client, "scan-current", PROJECTION_VERSION, SCAN_JOB_PRIORITY.latest); } finally { client.release(); }
      const rebuild = await claimScanJob(pool, "stored-results-pages");
      if (rebuild?.scanId !== "scan-current") throw new Error("Expected the scan rebuild job");
      await failScanJob(pool, rebuild, { code: "projection_failed", message: "Projection failed" });
      await enqueueChartResults(pool);
      const results = await claimScanJob(pool, "stored-results-pages");
      if (results?.kind !== "results") throw new Error("Expected a queued results job");
      expect(await processChartResultsJob(pool, results, new AbortController().signal)).toBe("written");
      const failed = { unavailable: null, fallbacks: [expect.objectContaining({ repoId: "repo-a", state: "failed", latest: expect.objectContaining({ scanId: "scan-current" }), shown: expect.objectContaining({ committedAt: "2026-06-01T00:00:00.000Z" }) })] };
      const { default: page } = await import("@/app/charts/[dashboardId]/page");
      const tree = await page(trackingParams(`retirement:${retired.id}`));
      expect(allPropsFor(tree, "ChartResultsState")).toEqual([{ notice: failed, besideNumbers: true }]);
      expect(allPropsFor(tree, "LinkedDashboardChart")).toEqual([expect.objectContaining({ view: { kind: "series", series: stored?.series, coverage: stored?.coverage } })]);
    });
  });

  it("passes the repo's stored tracking to the Migrations panel and the components' details, and the preparing state before it is stored", async () => {
    await withReadModelDatabase(async pool => {
      const { retired } = await seed(pool);
      const { default: page } = await import("@/app/repos/[repoId]/page");
      const params = { params: Promise.resolve({ repoId: "repo-a" }), searchParams: Promise.resolve({}) };
      expect(allPropsFor(await page(params), "RepoMigrationsPanel")).toEqual([expect.objectContaining({ tracking: null, notice: preparing })]);
      await storeResults(pool);
      const stored = await driver.getStoredTracking({ kind: "repo", repoId: "repo-a" });
      expect(stored?.map(entry => entry.id)).toEqual([`retirement:${retired.id}`]);
      const tree = await page(params);
      expect(allPropsFor(tree, "RepoMigrationsPanel")).toEqual([expect.objectContaining({ tracking: stored, notice: null })]);
      expect(allPropsFor(tree, "ComponentsExplorer")).toEqual([expect.objectContaining({ tracking: stored })]);
    });
  });
});
