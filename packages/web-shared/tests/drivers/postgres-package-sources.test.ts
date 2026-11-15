import { describe, it, expect } from "vitest";
import { PostgresDriver } from "../../src/drivers/postgres.js";
import { artifact, component, packageExport, repoDeclaration, resolvedAt } from "../helpers/builders.js";
import { withReadModelDatabase } from "../../../../apps/web-app/tests/helpers/read-model-db.ts";
import { publishScan } from "../../../../apps/web-app/src/lib/scan-projection.ts";

const unwritten = { written: [], references: [], omittedCount: 0, truncatedWrittenCount: 0 };

/** A design system repo declaring `@example/ui`'s Button and Badge, and the app repo that imports them, published. */
async function publishLibraryAndApp(pool: import("pg").Pool) {
  const declaredButton = component(repoDeclaration("example-ui", "src/Button.tsx", "Button"), {
    owningPackage: "@example/ui",
    declared: { props: { size: { type: "'sm' | 'lg'" }, tone: {}, variant: { default: "solid" } }, hasRest: false },
  });
  const declaredBadge = component(repoDeclaration("example-ui", "src/Badge.tsx", "default"), {
    owningPackage: "@example/ui",
    declared: { props: { label: {} }, hasRest: true },
  });
  const declaredModal = component(repoDeclaration("example-ui", "src/modal/index.tsx", "default"), {
    owningPackage: "@example/ui",
    declared: { props: { open: {}, onClose: {} }, hasRest: false },
  });
  const declaredTooltip = component(repoDeclaration("example-ui", "src/Tooltip.tsx", "Tooltip"), {
    owningPackage: "@example/ui",
    declared: { props: { content: {}, side: {}, delay: {} }, hasRest: false },
  });
  const internal = component(repoDeclaration("example-ui", "tools/Preview.tsx", "Preview"), { owningPackage: "@example/tools", declared: { props: {}, hasRest: false } });
  await publishScan(pool, artifact({ repoId: "example-ui", scanId: "example-ui-scan", components: [declaredButton, declaredBadge, declaredModal, declaredTooltip, internal], occurrences: [] }), { uploadedByUserId: null });

  const button = component(packageExport("@example/ui", "Button"), {
    props: { size: { values: [{ provenance: "written", value: "lg", count: 1 }], dynamic: 0, omitted: 0 }, onClick: { values: [], dynamic: 1, omitted: 0 } },
  });
  const badge = component(packageExport("@example/ui", "Badge"));
  const card = component(packageExport("@example/ui", "Card"), { props: { title: { values: [], dynamic: 1, omitted: 0 } } });
  // `import Modal from "@example/ui/modal"`.
  const modal = component(packageExport("@example/ui", "default", "modal"), { props: { open: { values: [], dynamic: 1, omitted: 0 } } });
  // `import Dialog from "@example/ui"`: a default import from the package root names no file.
  const rootDefault = component(packageExport("@example/ui", "default"));
  // A package export whose scan read its declared API itself.
  const tooltip = component(packageExport("@example/ui", "Tooltip"), { declared: { props: { content: {} }, hasRest: false } });
  const occurrences = [
    resolvedAt(button, "src/App.tsx", 1, { props: { size: { tier: "written", value: "lg" }, onClick: { tier: "dynamic" } } }),
    resolvedAt(badge, "src/App.tsx", 2),
    resolvedAt(card, "src/App.tsx", 3, { props: { title: { tier: "dynamic" } } }),
    resolvedAt(modal, "src/App.tsx", 4, { props: { open: { tier: "dynamic" } } }),
    resolvedAt(rootDefault, "src/App.tsx", 5),
    resolvedAt(tooltip, "src/App.tsx", 6),
  ];
  await publishScan(pool, artifact({ repoId: "example-app", scanId: "example-app-scan", components: [button, badge, card, modal, rootDefault, tooltip], occurrences }), { uploadedByUserId: null });
  return { button, badge, card, modal, tooltip };
}

describe.skipIf(!process.env.DATABASE_URL)("PostgresDriver package sources", () => {
  it("gives a package's uses the declared props of its source repo's components while the repo is its source", async () => {
    await withReadModelDatabase(async pool => {
      const { button, badge, card, modal, tooltip } = await publishLibraryAndApp(pool);
      const driver = new PostgresDriver(pool);
      const declaredApis = async () => Object.fromEntries((await driver.listComponentsForRepo("example-app", ""))
        .map(row => [row.disambiguator ? `${row.displayName} (${row.disambiguator})` : row.displayName, { apiUsage: row.apiUsage, declaredIn: row.declaredIn }]));

      // A package export with its own declared API keeps it, linked or not.
      const own = { apiUsage: { declaredCount: 1, neverUsedCount: 1 }, declaredIn: undefined };
      const none = { apiUsage: undefined, declaredIn: undefined };
      expect(await declaredApis()).toEqual({ Button: none, Badge: none, Card: none, modal: none, "@example/ui": none, Tooltip: own });

      await driver.setPackageSource("@example/ui", "example-ui");
      expect(await declaredApis()).toEqual({
        // Declared under its own name, as a package's index re-exports it.
        Button: { apiUsage: { declaredCount: 3, neverUsedCount: 2 }, declaredIn: "example-ui" },
        // A named import of a default export, matched by its file's name.
        Badge: { apiUsage: { declaredCount: 1, neverUsedCount: 1 }, declaredIn: "example-ui" },
        // Nothing in the source repo declares a Card.
        Card: none,
        // A default import from `@example/ui/modal`, matched to the default export of src/modal/index.tsx.
        modal: { apiUsage: { declaredCount: 2, neverUsedCount: 1 }, declaredIn: "example-ui" },
        // A default import from the package root names no file to match.
        "@example/ui": none,
        // The source repo declares Tooltip with three props, but the use's own declared API wins.
        Tooltip: own,
      });
      expect(await driver.getComponentDetailHead("example-app", modal.id)).toMatchObject({ hasDeclaredApi: true, declaredIn: "example-ui" });
      const tooltipHead = await driver.getComponentDetailHead("example-app", tooltip.id);
      expect(tooltipHead).toMatchObject({ hasDeclaredApi: true, summary: { apiUsage: { declaredCount: 1 } } });
      expect(tooltipHead).not.toHaveProperty("declaredIn");
      expect(await driver.getComponentDetailHead("example-app", button.id)).toMatchObject({
        hasDeclaredApi: true,
        hasRest: false,
        declaredIn: "example-ui",
        props: [
          { name: "size", status: "used", declared: { type: "'sm' | 'lg'", required: null, default: null } },
          { name: "onClick", status: "undeclared", declared: null, dynamicCount: 1 },
          { name: "tone", ...unwritten, dynamicCount: 0, status: "unused", declared: { type: null, required: null, default: null } },
          { name: "variant", ...unwritten, dynamicCount: 0, status: "unused", declared: { type: null, required: null, default: "solid" } },
        ],
        summary: { apiUsage: { declaredCount: 3, usedCount: 1, neverUsedCount: 2, undeclaredCount: 1 } },
      });
      expect(await driver.getComponentDetailHead("example-app", badge.id)).toMatchObject({ hasDeclaredApi: true, hasRest: true, declaredIn: "example-ui" });
      const cardHead = await driver.getComponentDetailHead("example-app", card.id);
      expect(cardHead).toMatchObject({ hasDeclaredApi: false, props: [{ name: "title", status: null }] });
      expect(cardHead).not.toHaveProperty("declaredIn");

      await driver.removePackageSource("@example/ui", "example-ui");
      expect((await driver.listComponentsForRepo("example-app", "")).find(row => row.componentId === button.id)).not.toHaveProperty("apiUsage");
      expect(await driver.getComponentDetailHead("example-app", button.id)).toMatchObject({ hasDeclaredApi: false });
    });
  });

  it.each([
    { name: "keeps no details", change: "UPDATE scan_read_models SET details_retained = false WHERE scan_id = 'example-ui-scan'" },
    { name: "isn't ready", change: "UPDATE scan_read_models SET state = 'failed' WHERE scan_id = 'example-ui-scan'" },
  ])("leaves a package's uses as they are when its source repo's latest scan $name", async ({ change }) => {
    await withReadModelDatabase(async pool => {
      const { button } = await publishLibraryAndApp(pool);
      const driver = new PostgresDriver(pool);
      await driver.setPackageSource("@example/ui", "example-ui");
      expect((await driver.listComponentsForRepo("example-app", "")).find(row => row.componentId === button.id)).toHaveProperty("declaredIn", "example-ui");
      await pool.query(change);
      expect((await driver.listComponentsForRepo("example-app", "")).find(row => row.componentId === button.id)).not.toHaveProperty("apiUsage");
      expect(await driver.getComponentDetailHead("example-app", button.id)).toMatchObject({ hasDeclaredApi: false, props: [{ status: null }, { status: null }] });
    });
  });

  it("leaves the rows as they are when asked for rows only", async () => {
    await withReadModelDatabase(async pool => {
      const { button } = await publishLibraryAndApp(pool);
      const driver = new PostgresDriver(pool);
      await driver.setPackageSource("@example/ui", "example-ui");
      const row = (await driver.listComponentsForRepo("example-app", "", undefined, { sourceApis: false })).find(r => r.componentId === button.id);
      expect(row).toBeDefined();
      expect(row).not.toHaveProperty("apiUsage");
    });
  });

  it("keeps a package's first source repo when another is marked, lists a repo's, and drops them with the repo", async () => {
    await withReadModelDatabase(async pool => {
      await publishLibraryAndApp(pool);
      const driver = new PostgresDriver(pool);
      expect(await driver.setPackageSource("@example/ui", "example-ui")).toBe("example-ui");
      expect(await driver.setPackageSource("@example/ui", "example-ui")).toBe("example-ui");
      expect(await driver.setPackageSource("@example/ui", "example-app")).toBe("example-ui");
      expect(await driver.setPackageSource("@example/tools", "example-ui")).toBe("example-ui");
      expect(await driver.listPackageSources()).toEqual([
        { packageName: "@example/tools", repoId: "example-ui" },
        { packageName: "@example/ui", repoId: "example-ui" },
      ]);
      expect(await driver.listPackageSources("example-app")).toEqual([]);
      await driver.removePackageSource("@example/ui", "example-app");
      expect(await driver.listPackageSources("example-ui")).toHaveLength(2);
      await pool.query("DELETE FROM repos WHERE repo_id = 'example-ui'");
      expect(await driver.listPackageSources()).toEqual([]);
    });
  });

  it("lists the packages a repo's latest scan declares components of, with how many other repos import each", async () => {
    await withReadModelDatabase(async pool => {
      await publishLibraryAndApp(pool);
      const driver = new PostgresDriver(pool);
      expect(await driver.listDeclaredPackages("example-ui")).toEqual([
        { packageName: "@example/tools", repoCount: 0 },
        { packageName: "@example/ui", repoCount: 1 },
      ]);
      // The app declares nothing: its components are all imports.
      expect(await driver.listDeclaredPackages("example-app")).toEqual([]);
      expect(await driver.listDeclaredPackages("unknown")).toEqual([]);
    });
  });
});
