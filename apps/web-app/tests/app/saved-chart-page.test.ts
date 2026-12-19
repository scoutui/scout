import type { Pool } from "pg";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Children, type ComponentProps, createElement, isValidElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { componentKey } from "@scoutui/scan-format";
import { PostgresDriver, type DashboardConfig, type DashboardInput, type StorageDriver } from "@scoutui/web-shared";
import type { Component } from "@scoutui/scan-format";
import { LinkedDashboardChart } from "@/components/dashboards/dashboard-chart";
import type { PickableComponent } from "@/lib/chart-builder-series";
import { artifact, component, packageExport, repoDeclaration, resolvedAt } from "../../../../packages/web-shared/tests/helpers/builders.ts";
import { genericArtifacts } from "../../../../packages/web-shared/tests/helpers/fixtures.ts";
import { publishScan } from "../../src/lib/scan-projection.ts";
import type { Identity, Person } from "../../src/lib/access.ts";
import { withReadModelDatabase } from "../helpers/read-model-db.ts";

const { DATABASE_URL: databaseUrl } = process.env;

let driver: StorageDriver;
let database: Pool;
let session: { user: { id: string } } | null = null;
const editor: Person = { kind: "person", userId: "reader", email: "ana@example.com", name: null, role: "editor", roleSource: "people" };
let reader: Identity = editor;
vi.mock("@/lib/storage", () => ({ getStorage: () => driver }));
vi.mock("@/db/client", () => ({ getPool: () => database }));
vi.mock("@/lib/identity", () => ({
  identify: async () => reader,
  requireEditor: async () => session ? { ok: true, userId: session.user.id } : { ok: false, error: "not_authenticated" },
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", async () => ({
  ...(await vi.importActual<typeof import("next/navigation")>("next/navigation")),
  useRouter: () => ({ replace: () => {} }),
  usePathname: () => "/charts/chart-1",
  useSearchParams: () => new URLSearchParams(),
}));

/** An element's element-valued props other than `children`, such as PageHeader's `meta` and `actions`. */
function elementProps(props: object): ReactNode[] {
  return Object.entries(props).filter(([key, value]) => key !== "children" && isValidElement(value)).map(([, value]) => value as ReactNode);
}

/** The text the page renders itself, joined, including text passed through an element-valued prop; child components are not rendered. */
function textOf(node: ReactNode): string {
  return Children.toArray(node).map(child => {
    if (typeof child === "string" || typeof child === "number") return String(child);
    if (!isValidElement<{ children?: ReactNode }>(child)) return "";
    return [...elementProps(child.props).map(textOf), textOf(child.props.children)].join("");
  }).join("");
}

function hrefsIn(node: ReactNode, found: string[] = []): string[] {
  for (const child of Children.toArray(node)) {
    if (!isValidElement<{ children?: ReactNode; href?: unknown }>(child)) continue;
    if (typeof child.props.href === "string") found.push(child.props.href);
    for (const value of elementProps(child.props)) hrefsIn(value, found);
    hrefsIn(child.props.children, found);
  }
  return found;
}

function propsOf(node: ReactNode, name: string): Record<string, unknown> | undefined {
  for (const child of Children.toArray(node)) {
    if (!isValidElement<{ children?: ReactNode }>(child)) continue;
    if (typeof child.type === "function" && child.type.name === name) return child.props;
    for (const nested of [...elementProps(child.props), child.props.children]) {
      const found = propsOf(nested, name);
      if (found) return found;
    }
  }
}

async function seed(pool: Pool) {
  for (const artifact of genericArtifacts()) await publishScan(pool, artifact, { uploadedByUserId: null });
  await pool.query(`INSERT INTO "user" (id, name, email) VALUES ('reader', 'Ana Lopez', 'ana@example.com')`);
  driver = new PostgresDriver(pool);
  database = pool;
}

async function renderSaved(config: DashboardConfig, chart: Partial<DashboardInput> = {}, searchParams: Record<string, string> = {}) {
  const saved = await driver.upsertDashboard({ visibility: "everyone", name: "Saved", description: null, config, createdByUserId: "reader", ...chart });
  const { default: page } = await import("@/app/charts/[dashboardId]/page");
  return page({ params: Promise.resolve({ dashboardId: saved.id }), searchParams: Promise.resolve(searchParams) });
}

describe.skipIf(!databaseUrl)("saved chart page", { timeout: 30_000 }, () => {
  afterEach(() => {
    session = null;
    reader = editor;
    vi.restoreAllMocks();
  });

  it("shows an empty state when none of a chart's components can be found, and says which series it leaves out and why when some can", async () => {
    await withReadModelDatabase(async pool => {
      await seed(pool);
      const button = componentKey(packageExport("@sample/core", "Button"));
      const otherPanel = componentKey(repoDeclaration("repo-b", "src/panel.tsx", "Panel"));
      const missing = await renderSaved({ scope: { kind: "all" }, cohorts: [{ kind: "component", componentId: "v1-logical-id" }, { kind: "component", componentId: "v1-labelled-id", label: "Old button" }], chartType: "trend", metric: "count" });
      const partly = await renderSaved({ scope: { kind: "all" }, cohorts: [{ kind: "component", componentId: "v1-labelled-id", label: "Old button" }, { kind: "component", componentId: button }], chartType: "trend", metric: "count" });
      const scoped = await renderSaved({ scope: { kind: "repo", repoId: "repo-a" }, cohorts: [{ kind: "component", componentId: otherPanel }, { kind: "component", componentId: button }], chartType: "trend", metric: "count" });
      const current = await renderSaved({ scope: { kind: "all" }, cohorts: [{ kind: "component", componentId: button }], chartType: "trend", metric: "count" });
      expect(propsOf(missing, "EmptyState")).toMatchObject({
        title: "Couldn't find the components in this chart.",
        description: "Edit the chart to pick them again.",
      });
      expect(propsOf(missing, "LinkedDashboardChart")).toBeUndefined();
      expect(propsOf(missing, "LeftOutSeriesNotice")).toBeUndefined();
      expect(propsOf(partly, "EmptyState")).toBeUndefined();
      expect(propsOf(partly, "LeftOutSeriesNotice")).toEqual({
        series: [{ key: "component:v1-labelled-id", kind: "component", label: "Old button", reason: "missing" }],
        repoId: null,
        editHref: expect.stringMatching(/^\/charts\/[^/]+\/edit$/),
      });
      expect(propsOf(scoped, "LeftOutSeriesNotice")).toMatchObject({
        series: [{ kind: "component", label: "Panel · @example/app-kit", reason: "elsewhere" }],
        repoId: "repo-a",
      });
      expect(propsOf(current, "LeftOutSeriesNotice")).toBeUndefined();
    });
  });

  it("names a bars series that only an older scan holds, at 0, reading only that component from older scans", async () => {
    await withReadModelDatabase(async pool => {
      await seed(pool);
      const retired = component(packageExport("@sample/core", "RetiredBadge"));
      await publishScan(pool, artifact({
        repoId: "repo-a", scanId: "scan-oldest", scannedAt: "2026-05-01T00:00:00Z",
        components: [retired], occurrences: [resolvedAt(retired, "src/app.tsx", 1)],
      }), { uploadedByUserId: null });
      const digests = vi.spyOn(PostgresDriver.prototype, "listScanDigests");
      const tree = await renderSaved({ scope: { kind: "all" }, cohorts: [{ kind: "component", componentId: retired.id }], chartType: "bars", metric: "count" });
      expect(propsOf(tree, "EmptyState")).toBeUndefined();
      expect(propsOf(tree, "LinkedDashboardChart")).toMatchObject({ view: {
        kind: "snapshot",
        points: [{ cohortKey: `component:${retired.id}`, label: "RetiredBadge · @sample/core", color: "", value: 0, componentCount: 0 }],
      } });
      expect(digests.mock.calls).toEqual([[undefined, { latestOnly: true }], [undefined, { componentIds: [retired.id] }]]);
    });
  });

  it("shows a Bars chart saved as shares with both its uses and their share", async () => {
    await withReadModelDatabase(async pool => {
      await seed(pool);
      const tree = await renderSaved({ scope: { kind: "all" }, cohorts: [{ kind: "local" }, { kind: "package", packageName: "@sample/core" }], chartType: "bars", metric: "share" });
      const html = renderToStaticMarkup(createElement(LinkedDashboardChart, propsOf(tree, "LinkedDashboardChart") as ComponentProps<typeof LinkedDashboardChart>));
      expect([...html.matchAll(/<th[^>]*>([^<]+)<\/th>/g)].map(([, heading]) => heading)).toEqual(["Name", "Uses", "% of uses"]);
      expect([...html.matchAll(/<td[^>]*tabular-nums[^>]*>([^<]+)<\/td>/g)].map(([, cell]) => cell)).toEqual(["6", "75%", "2", "25%"]);
    });
  });

  it("offers in the builder every component and package the scans in scope have held, with when the latest scans stopped holding each, and every package deprecated whole", async () => {
    await withReadModelDatabase(async pool => {
      await seed(pool);
      const retired = component(packageExport("@sample/core", "RetiredBadge"));
      const oldCard = component(packageExport("@sample/legacy", "OldCard"));
      const elsewhere = component(packageExport("@sample/elsewhere", "GoneElsewhere"));
      const older = (repoId: string, scanId: string, scannedAt: string, components: Component[]) => {
        const scan = artifact({ repoId, scanId, scannedAt, components, occurrences: components.map((c, i) => resolvedAt(c, "src/app.tsx", i + 1)) });
        scan.meta.repo.commit = scanId;
        return publishScan(pool, scan, { uploadedByUserId: null });
      };
      await older("repo-a", "scan-oldest", "2026-05-01T00:00:00Z", [retired, oldCard]);
      await older("repo-a", "scan-middle", "2026-05-20T00:00:00Z", [retired]);
      await older("repo-b", "scan-b-older", "2026-05-10T00:00:00Z", [elsewhere]);
      await driver.createGovernance({ grain: "package", targetPackage: "@sample/elsewhere", targetExport: null, disposition: { kind: "retired", reason: "Retired" } });
      await driver.createGovernance({ grain: "component", targetPackage: "@sample/legacy", targetExport: "OldCard", disposition: { kind: "retired", reason: "Retired" } });
      const { default: newPage } = await import("@/app/charts/new/page");
      const { pickableForRepo } = await import("@/app/charts/dashboard-actions");
      const seen = (list: PickableComponent[], ...names: string[]) => Object.fromEntries(names.map(name => [name,
        list.filter(c => c.displayName === name).map(({ packageName, occurrences, lastSeenAt }) => ({ packageName, occurrences, lastSeenAt }))]));

      const estate = propsOf(await newPage({ searchParams: Promise.resolve({}) }), "DashboardBuilder") as { components: PickableComponent[]; packages: string[]; deprecatedPackages: string[] };
      expect(seen(estate.components, "ActionButton", "RetiredBadge", "OldCard", "GoneElsewhere")).toEqual({
        ActionButton: [{ packageName: "@sample/core", occurrences: 1, lastSeenAt: null }],
        RetiredBadge: [{ packageName: "@sample/core", occurrences: 0, lastSeenAt: "2026-05-20T00:00:00.000Z" }],
        OldCard: [{ packageName: "@sample/legacy", occurrences: 0, lastSeenAt: "2026-05-01T00:00:00.000Z" }],
        GoneElsewhere: [{ packageName: "@sample/elsewhere", occurrences: 0, lastSeenAt: "2026-05-10T00:00:00.000Z" }],
      });
      expect(estate.packages).toEqual(["@example/app-kit", "@sample/core", "@sample/elsewhere", "@sample/legacy", "@sample/mixed"]);
      expect(estate.deprecatedPackages).toEqual(["@sample/elsewhere"]);

      const repo = await pickableForRepo("repo-a");
      if (repo.state !== "ready") throw new Error("Expected the repo's picker lists");
      expect(seen(repo.value.components, "ActionButton", "RetiredBadge", "OldCard", "GoneElsewhere")).toEqual({
        ActionButton: [],
        RetiredBadge: [{ packageName: "@sample/core", occurrences: 0, lastSeenAt: "2026-05-20T00:00:00.000Z" }],
        OldCard: [{ packageName: "@sample/legacy", occurrences: 0, lastSeenAt: "2026-05-01T00:00:00.000Z" }],
        GoneElsewhere: [],
      });
      expect(repo.value.packages).toEqual(["@sample/core", "@sample/legacy", "@sample/mixed"]);
      expect(repo.value.deprecatedPackages).toEqual(["@sample/elsewhere"]);
    });
  });

  it("says a chart's repo has no scans yet when the repo exists without scans", async () => {
    await withReadModelDatabase(async pool => {
      await pool.query("INSERT INTO repos (repo_id) VALUES ('repo-unscanned')");
      await seed(pool);
      const tree = await renderSaved({ scope: { kind: "repo", repoId: "repo-unscanned" }, cohorts: [{ kind: "local" }], chartType: "trend", metric: "count" });
      expect(propsOf(tree, "EmptyState")).toMatchObject({
        title: "This chart's repo has no scans yet.",
        description: "This chart fills in once the first scan of repo-unscanned is uploaded.",
      });
      expect(propsOf(tree, "DashboardScopeBadge")).toMatchObject({ missing: "scans" });
    });
  });

  it("says a chart's repo may have been renamed or deleted when the repo does not exist", async () => {
    await withReadModelDatabase(async pool => {
      await seed(pool);
      const tree = await renderSaved({ scope: { kind: "repo", repoId: "repo-gone" }, cohorts: [{ kind: "local" }], chartType: "trend", metric: "count" });
      expect(propsOf(tree, "EmptyState")).toMatchObject({
        title: "This chart's repo no longer exists.",
        description: "There are no scans for repo-gone any more. It may have been renamed or deleted. Edit the chart to pick another repo, or delete it.",
      });
      expect(propsOf(tree, "DashboardScopeBadge")).toMatchObject({ missing: "repo" });
    });
  });

  it("hands a trend chart where each component comes from, and a stacked chart no change", async () => {
    await withReadModelDatabase(async pool => {
      await seed(pool);
      const panel = componentKey(repoDeclaration("repo-a", "src/panel.tsx", "Panel"));
      const otherPanel = componentKey(repoDeclaration("repo-a", "src/other/panel.tsx", "Panel"));
      const cohorts: DashboardConfig["cohorts"] = [
        { kind: "package", packageName: "@sample/core" },
        { kind: "component", componentId: panel },
        { kind: "component", componentId: otherPanel },
      ];
      const trend = await renderSaved({ scope: { kind: "all" }, cohorts, chartType: "trend", metric: "count" });
      expect(propsOf(trend, "LinkedDashboardChart")).toMatchObject({
        paths: { [`component:${panel}`]: "src/panel.tsx", [`component:${otherPanel}`]: "src/other/panel.tsx" },
      });
      const stacked = await renderSaved({ scope: { kind: "all" }, cohorts, chartType: "stacked-share", metric: "count" });
      expect(propsOf(stacked, "LinkedDashboardChart")).toHaveProperty("change", undefined);
    });
  });

  it("hands a trend chart each series' change since the day it starts at each range, each repo against its own scans", async () => {
    await withReadModelDatabase(async pool => {
      await seed(pool);
      const card = component(packageExport("@sample/long", "Card"));
      const scanOf = (repoId: string, scannedAt: string, uses: number) => {
        const scan = artifact({ repoId, scanId: `${repoId}:${scannedAt}`, scannedAt, components: [card], occurrences: Array.from({ length: uses }, (_, i) => resolvedAt(card, "src/app.tsx", i + 1)) });
        return { ...scan, meta: { ...scan.meta, repo: { ...scan.meta.repo, commit: scannedAt } } };
      };
      // repo-x from 1 January; repo-y joins on 1 August. 3 months back from 1 September is 1 June; a year back is before the first scan.
      for (const scan of [
        scanOf("repo-x", "2026-01-01T00:00:00Z", 10),
        scanOf("repo-x", "2026-05-20T00:00:00Z", 30),
        scanOf("repo-y", "2026-08-01T00:00:00Z", 50),
        scanOf("repo-x", "2026-09-01T00:00:00Z", 35),
        scanOf("repo-y", "2026-09-01T00:00:00Z", 55),
      ]) await publishScan(pool, scan, { uploadedByUserId: null });
      const trend = await renderSaved({ scope: { kind: "all" }, cohorts: [{ kind: "package", packageName: "@sample/long" }], chartType: "trend", metric: "count" });
      expect(propsOf(trend, "LinkedDashboardChart")).toMatchObject({
        change: { "3m": { "package:@sample/long": 10 }, "6m": { "package:@sample/long": 30 }, "1y": { "package:@sample/long": 30 }, all: { "package:@sample/long": 30 } },
      });
    });
  });

  it("shows Edit, Delete and how to fix a chart to its creator and an Admin, and Duplicate to every Editor", async () => {
    await withReadModelDatabase(async pool => {
      await seed(pool);
      const goneRepo: DashboardConfig = { scope: { kind: "repo", repoId: "repo-gone" }, cohorts: [{ kind: "local" }], chartType: "trend", metric: "count" };
      const lostComponents: DashboardConfig = { scope: { kind: "all" }, cohorts: [{ kind: "component", componentId: "v1-logical-id" }], chartType: "trend", metric: "count" };
      const editLinks = (tree: ReactNode) => hrefsIn(tree).filter(href => href.endsWith("/edit"));
      const anas = { createdByUserId: "reader" };

      reader = { ...editor, role: "viewer" };
      const viewerGone = await renderSaved(goneRepo, anas);
      expect(editLinks(viewerGone)).toEqual([]);
      expect(propsOf(viewerGone, "ChartMenu")).toEqual({ id: expect.any(String), canDuplicate: false, visibility: null, canDelete: false });
      expect(propsOf(viewerGone, "EmptyState")).toMatchObject({
        title: "This chart's repo no longer exists.",
        description: "There are no scans for repo-gone any more. It may have been renamed or deleted.",
      });
      expect(propsOf(await renderSaved(lostComponents, anas), "EmptyState")).toEqual({
        icon: expect.anything(),
        title: "Couldn't find the components in this chart.",
      });

      reader = { ...editor, userId: "someone-else" };
      const otherEditorGone = await renderSaved(goneRepo, anas);
      expect(editLinks(otherEditorGone)).toEqual([]);
      expect(propsOf(otherEditorGone, "ChartMenu")).toEqual({ id: expect.any(String), canDuplicate: true, visibility: null, canDelete: false });
      expect(propsOf(otherEditorGone, "EmptyState")).toMatchObject({ description: "There are no scans for repo-gone any more. It may have been renamed or deleted." });

      reader = editor;
      const creatorGone = await renderSaved(goneRepo, anas);
      expect(editLinks(creatorGone)).toHaveLength(1);
      expect(propsOf(creatorGone, "ChartMenu")).toEqual({ id: expect.any(String), canDuplicate: true, visibility: "everyone", canDelete: true });
      expect(propsOf(creatorGone, "EmptyState")).toMatchObject({ description: expect.stringContaining("Edit the chart to pick another repo") });

      reader = { ...editor, userId: "someone-else", role: "admin" };
      const adminGone = await renderSaved(goneRepo, anas);
      expect(editLinks(adminGone)).toHaveLength(1);
      expect(propsOf(adminGone, "ChartMenu")).toMatchObject({ canDelete: true });
    });
  });

  it("gives a Viewer the chart's menu to export it under its name, and never hands the menu the chart's view", async () => {
    await withReadModelDatabase(async pool => {
      await seed(pool);
      reader = { ...editor, role: "viewer" };
      const tree = await renderSaved({ scope: { kind: "all" }, cohorts: [{ kind: "local" }], chartType: "trend", metric: "count" }, { name: "Local usage" });
      expect(propsOf(tree, "LinkedDashboardChart")).toMatchObject({ view: { kind: "series" } });
      expect(propsOf(tree, "ChartExportProvider")).toEqual({ title: "Local usage", children: expect.anything() });
      expect(propsOf(tree, "ChartMenu")).toEqual({ id: expect.any(String), canDuplicate: false, visibility: null, canDelete: false });
    });
  });

  it("opens a chart at the range in its link, else at its saved range, else at All", async () => {
    await withReadModelDatabase(async pool => {
      await seed(pool);
      const config: DashboardConfig = { scope: { kind: "all" }, cohorts: [{ kind: "local" }], chartType: "trend", metric: "count" };
      expect(propsOf(await renderSaved(config), "LinkedDashboardChart")).toMatchObject({ range: "all" });
      expect(propsOf(await renderSaved({ ...config, range: "6m" }), "LinkedDashboardChart")).toMatchObject({ range: "6m" });
      expect(propsOf(await renderSaved({ ...config, range: "6m" }, {}, { range: "1y" }), "LinkedDashboardChart")).toMatchObject({ range: "1y" });
      expect(propsOf(await renderSaved({ ...config, range: "6m" }, {}, { range: "2y" }), "LinkedDashboardChart")).toMatchObject({ range: "6m" });
    });
  });

  it("names the chart's creator and marks a private one and your own shared one, and shows anyone else only that a private chart is private", async () => {
    await withReadModelDatabase(async pool => {
      await seed(pool);
      const config: DashboardConfig = { scope: { kind: "all" }, cohorts: [{ kind: "local" }], chartType: "trend", metric: "count" };
      const { generateMetadata } = await import("@/app/charts/[dashboardId]/page");
      const saved = await driver.upsertDashboard({ visibility: "private", name: "Secret rollout", description: null, config, createdByUserId: "reader" });
      const open = async () => (await import("@/app/charts/[dashboardId]/page")).default({ params: Promise.resolve({ dashboardId: saved.id }), searchParams: Promise.resolve({}) });

      const own = await open();
      expect(textOf(own)).toContain("Created by Ana Lopez");
      expect(propsOf(own, "ChartVisibilityLabel")).toEqual({ visibility: "private", mine: true });
      expect(propsOf(own, "LinkedDashboardChart")).toBeDefined();
      expect(propsOf(own, "RememberPage")).toEqual({ type: "chart", id: saved.id, name: "Secret rollout" });
      expect(await generateMetadata({ params: Promise.resolve({ dashboardId: saved.id }), searchParams: Promise.resolve({}) })).toEqual({ title: "Secret rollout" });

      reader = { ...editor, userId: "someone-else" };
      const theirs = await open();
      expect(propsOf(theirs, "LinkedDashboardChart")).toBeUndefined();
      expect(propsOf(theirs, "ChartMenu")).toBeUndefined();
      expect(propsOf(theirs, "RememberPage")).toBeUndefined();
      expect(propsOf(theirs, "EmptyState")).toEqual({ titleAs: "h1", title: "This chart is private.", description: "Ask Ana Lopez to share it with everyone." });
      expect(textOf(theirs)).not.toContain("Secret rollout");
      expect(await generateMetadata({ params: Promise.resolve({ dashboardId: saved.id }), searchParams: Promise.resolve({}) })).toEqual({ title: "Private chart" });

      reader = { kind: "guest" };
      const guests = await open();
      expect(propsOf(guests, "LinkedDashboardChart")).toBeUndefined();
      expect(propsOf(guests, "EmptyState")).toEqual({ titleAs: "h1", title: "This chart is private.", description: "Ask Ana Lopez to share it with everyone." });
      expect(textOf(guests)).not.toContain("Secret rollout");
      expect(await generateMetadata({ params: Promise.resolve({ dashboardId: saved.id }), searchParams: Promise.resolve({}) })).toEqual({ title: "Private chart" });

      reader = { ...editor, userId: "someone-else", role: "admin" };
      const admins = await open();
      expect(propsOf(admins, "LinkedDashboardChart")).toBeDefined();
      expect(propsOf(admins, "ChartVisibilityLabel")).toEqual({ visibility: "private", mine: false });

      reader = editor;
      const everyone = await renderSaved(config, { createdByUserId: null });
      expect(textOf(everyone)).not.toContain("Created by");
      expect(propsOf(everyone, "ChartVisibilityLabel")).toBeUndefined();
      expect(propsOf(await renderSaved(config), "ChartVisibilityLabel")).toEqual({ visibility: "everyone", mine: true });

      reader = { kind: "guest" };
      const shared = await renderSaved(config);
      expect(propsOf(shared, "LinkedDashboardChart")).toBeDefined();
      expect(propsOf(shared, "ChartMenu")).toEqual({ id: expect.any(String), canDuplicate: false, visibility: null, canDelete: false });
    });
  });

  it("tells anyone else to ask an Admin once the creator was removed or deleted, and still names a removed creator", async () => {
    await withReadModelDatabase(async pool => {
      await seed(pool);
      const config: DashboardConfig = { scope: { kind: "all" }, cohorts: [{ kind: "local" }], chartType: "trend", metric: "count" };
      const saved = await driver.upsertDashboard({ visibility: "private", name: "Secret rollout", description: null, config, createdByUserId: "reader" });
      const open = async () => (await import("@/app/charts/[dashboardId]/page")).default({ params: Promise.resolve({ dashboardId: saved.id }), searchParams: Promise.resolve({}) });
      const askAnAdmin = { titleAs: "h1", title: "This chart is private.", description: "Ask an Admin to share it with everyone." };

      await pool.query(`UPDATE "user" SET role = NULL WHERE id = 'reader'`);
      reader = { ...editor, userId: "someone-else" };
      expect(propsOf(await open(), "EmptyState")).toEqual(askAnAdmin);
      reader = { ...editor, userId: "someone-else", role: "admin" };
      expect(textOf(await open())).toContain("Created by Ana Lopez");

      await pool.query(`DELETE FROM "user" WHERE id = 'reader'`);
      reader = { ...editor, userId: "someone-else" };
      expect(propsOf(await open(), "EmptyState")).toEqual(askAnAdmin);
    });
  });

  it("opens a copy of a chart in the builder for someone who can open it, and shows anyone else only that it's private", async () => {
    await withReadModelDatabase(async pool => {
      await seed(pool);
      await pool.query(`INSERT INTO "user" (id, name, email) VALUES ('maker', 'Maker', 'maker@example.com')`);
      const { default: newPage } = await import("@/app/charts/new/page");
      const config: DashboardConfig = { scope: { kind: "all" }, cohorts: [{ kind: "local" }], chartType: "trend", metric: "count" };
      const shared = await driver.upsertDashboard({ visibility: "everyone", name: "Local usage", description: "Kept", config, createdByUserId: "maker" });
      const hidden = await driver.upsertDashboard({ visibility: "private", name: "Secret rollout", description: null, config, createdByUserId: "maker" });
      const copy = (from: string) => newPage({ searchParams: Promise.resolve({ from }) });

      expect(propsOf(await copy(shared.id), "DashboardBuilder")).toMatchObject({
        saved: { id: shared.id, name: "Copy of Local usage", description: "Kept", config, visibility: "private" },
        duplicate: true,
      });
      expect(propsOf(await copy(hidden.id), "DashboardBuilder")).toBeUndefined();
      expect(propsOf(await copy(hidden.id), "EmptyState")).toMatchObject({ title: "This chart is private." });
      await expect(copy("missing")).rejects.toThrow("NEXT_HTTP_ERROR_FALLBACK;404");
      expect(propsOf(await newPage({ searchParams: Promise.resolve({}) }), "DashboardBuilder")).not.toHaveProperty("saved");
    });
  });

  it("opens a saved chart in the editor for its creator, refuses anyone else, and saves an Admin's edit over it", async () => {
    await withReadModelDatabase(async pool => {
      await seed(pool);
      await pool.query(`INSERT INTO "user" (id, name, email) VALUES ('maker', 'Maker', 'maker@example.com'), ('admin', 'Admin', 'admin@example.com')`);
      const { saveDashboard } = await import("@/app/charts/dashboard-actions");
      const { default: editPage } = await import("@/app/charts/[dashboardId]/edit/page");
      const button = componentKey(packageExport("@sample/core", "Button"));
      const first: DashboardConfig = { scope: { kind: "all" }, cohorts: [{ kind: "local" }], chartType: "trend", metric: "count" };
      const edited: DashboardConfig = { scope: { kind: "all" }, cohorts: [{ kind: "local" }, { kind: "component", componentId: button }], chartType: "trend", metric: "share", range: "6m" };

      session = { user: { id: "maker" } };
      reader = { ...editor, userId: "maker" };
      await expect(saveDashboard({ name: "Button rollout", description: "Kept", config: first, visibility: "private" })).rejects.toThrow("NEXT_REDIRECT");
      const [created] = await driver.listDashboards();
      if (!created) throw new Error("Expected the saved chart");
      const edit = () => editPage({ params: Promise.resolve({ dashboardId: created.id }) });
      expect(propsOf(await edit(), "DashboardBuilder")).toMatchObject({ saved: { id: created.id, name: "Button rollout", description: "Kept", config: first, visibility: "private" } });

      reader = editor;
      expect(propsOf(await edit(), "EmptyState")).toEqual({ titleAs: "h1", title: "This chart is private.", description: "Ask Maker to share it with everyone." });
      await driver.setDashboardVisibility(created.id, "everyone");
      const refused = await edit();
      expect(propsOf(refused, "DashboardBuilder")).toBeUndefined();
      expect(propsOf(refused, "EmptyState")).toMatchObject({ titleAs: "h1", title: "Only the chart's creator or an Admin can change it." });
      const { action } = propsOf(refused, "EmptyState") ?? {};
      expect(hrefsIn(action as ReactNode)).toEqual([`/charts/new?from=${encodeURIComponent(created.id)}`]);

      session = { user: { id: "admin" } };
      reader = { ...editor, userId: "admin", role: "admin" };
      await expect(saveDashboard({ id: created.id, name: "Button rollout again", description: "Kept", config: edited, visibility: "everyone" })).rejects.toThrow("NEXT_REDIRECT");
      expect(await driver.listDashboards()).toHaveLength(1);
      expect(await driver.getDashboard(created.id)).toMatchObject({ name: "Button rollout again", description: "Kept", config: edited, createdByUserId: "maker" });
    });
  });
});
