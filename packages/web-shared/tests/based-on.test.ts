import { describe, expect, it } from "vitest";
import { componentKey } from "@scoutui/scan-format";
import type { Component } from "@scoutui/scan-format";
import { deriveFactScan, deriveReadModelRows, createProjectionContext, reduceComponentRows, reducePackageDetail, reducePackagesAcrossScans } from "../src/index.js";
import { baseTitle } from "../src/display-name.js";
import { artifact, component, packageExport, received, repoDeclaration, resolvedAt } from "./helpers/builders.js";

const CORE = "com.adobe.cq/core.wcm.components";
const core = (exportName: string) => packageExport(CORE, exportName);
const basedOn = (identity: ReturnType<typeof core>, version: string | null = "2.23.0") => ({ id: componentKey(identity), identity, version });

/** An AEM component used `uses` times in `file`, based on `base` when given. */
function aem(identity: Parameters<typeof component>[0], uses: number, base?: Component["basedOn"]): { c: Component; occurrences: ReturnType<typeof resolvedAt>[] } {
  const c = component(identity, { framework: "htl", stats: { occurrenceCount: uses, fileCount: uses > 0 ? 1 : 0 }, usage: uses > 0 ? "direct" : "none", ...(base ? { basedOn: base } : {}) });
  return { c, occurrences: Array.from({ length: uses }, (_, i) => resolvedAt(c, "content/page/.content.xml", i + 1)) };
}

function facts() {
  // wknd: Teaser based on Core Teaser v2 (3 uses); Core Image v2 used directly (1); Title based on the repo's own Base Title.
  const teaser = aem(repoDeclaration("wknd", "apps/wknd/components/teaser", "Teaser"), 3, basedOn(core("teaser/v2")));
  const imageV2 = aem(core("image/v2"), 1);
  imageV2.c.version = "2.23.0";
  const baseTitle = repoDeclaration("wknd", "apps/wknd/components/base-title", "Base Title");
  const title = aem(repoDeclaration("wknd", "apps/wknd/components/title", "Title"), 2, { id: componentKey(baseTitle), identity: baseTitle, version: null });
  const wknd = artifact({ repoId: "wknd", components: [teaser.c, imageV2.c, title.c], occurrences: [...teaser.occurrences, ...imageV2.occurrences, ...title.occurrences] });
  // site: Image and Byline both based on Core Image v3 (5 and 2 uses).
  const image = aem(repoDeclaration("site", "apps/site/components/image", "Image"), 5, basedOn(core("image/v3")));
  const byline = aem(repoDeclaration("site", "apps/site/components/byline", "Byline"), 2, basedOn(core("image/v3")));
  const site = artifact({ repoId: "site", components: [image.c, byline.c], occurrences: [...image.occurrences, ...byline.occurrences] });
  return { wknd, site, list: [wknd, site].map((scan) => ({ ...deriveFactScan(scan), meta: received(scan).meta })) };
}

describe("based on: a component credits the component it's based on", () => {
  it("names the base on the repo's row, with a Core Component's readable name and package", () => {
    const [wknd] = facts().list;
    if (!wknd) throw new Error("no facts");
    const rows = reduceComponentRows(wknd, "");
    expect(rows.find((r) => r.displayName === "Teaser")?.basedOn).toEqual({ componentId: componentKey(core("teaser/v2")), displayName: "Teaser v2", packageName: CORE });
    expect(rows.find((r) => r.displayName === "Title")?.basedOn).toMatchObject({ displayName: "Base Title", packageName: null });
    expect(rows.find((r) => r.displayName === "Image v2")?.basedOn).toBeUndefined();
  });

  it("reads a fact projected before basedOn existed (null) as having none", () => {
    const [wknd] = facts().list;
    if (!wknd) throw new Error("no facts");
    const old = { ...wknd, components: wknd.components.map((c) => ({ ...c, basedOn: null as never })) };
    expect(reduceComponentRows(old, "").every((r) => r.basedOn === undefined)).toBe(true);
  });

  it("credits the Core package on the Packages list: direct and through uses, repos, components, version", () => {
    const summary = reducePackagesAcrossScans(facts().list).find((p) => p.packageName === CORE);
    // 1 direct (Image v2) + 3 through Teaser + 5 through Image + 2 through Byline.
    expect(summary).toMatchObject({ totalOccurrences: 11, consumerCount: 2, componentCount: 3, distinctVersionCount: 1 });
  });

  it("gives each Core Component its direct uses, its uses through others and the components it's used through", () => {
    const detail = reducePackageDetail(facts().list, CORE);
    expect(detail?.totalOccurrences).toBe(11);
    const byName = new Map(detail?.components.map((c) => [c.displayName, c]));
    expect(byName.get("Image v3")).toMatchObject({
      totalOccurrences: 7, directOccurrences: 0, consumerCount: 1, usage: "direct", kind: "htl-component",
      through: [
        { displayName: "Image", repoId: "site", occurrenceCount: 5 },
        { displayName: "Byline", repoId: "site", occurrenceCount: 2 },
      ],
    });
    expect(byName.get("Teaser v2")).toMatchObject({ totalOccurrences: 3, directOccurrences: 0, through: [{ displayName: "Teaser", repoId: "wknd" }] });
    // Used only directly: no through fields.
    expect(byName.get("Image v2")?.through).toBeUndefined();
    expect(byName.get("Image v2")?.totalOccurrences).toBe(1);
    // A repo's own base credits no package, and a proxy never shows as a package component.
    expect([...byName.keys()].sort()).toEqual(["Image v2", "Image v3", "Teaser v2"]);
  });

  it("keeps a repo that uses a base only through a proxy out of its direct repos, and carries the base's version", () => {
    // Repo A uses Core Teaser v2 directly; repo B only through its own Teaser.
    const direct = aem(core("teaser/v2"), 1);
    direct.c.version = "2.23.0";
    const a = artifact({ repoId: "a", components: [direct.c], occurrences: direct.occurrences });
    const proxy = aem(repoDeclaration("b", "apps/b/components/teaser", "Teaser"), 3, basedOn(core("teaser/v2"), "2.32.4"));
    const b = artifact({ repoId: "b", components: [proxy.c], occurrences: proxy.occurrences });
    const row = reducePackageDetail([a, b].map((scan) => ({ ...deriveFactScan(scan), meta: received(scan).meta })), CORE)?.components[0];
    expect(row).toMatchObject({ totalOccurrences: 4, directOccurrences: 1, consumerCount: 2 });
    expect(row?.repos).toEqual([{ repoId: "a", version: "2.23.0", occurrenceCount: 1 }]);
    expect(row?.through).toEqual([{ componentId: proxy.c.id, displayName: "Teaser", repoId: "b", version: "2.32.4", occurrenceCount: 3 }]);
  });

  it("writes a through contribution row only for a base in another package", () => {
    const { wknd } = facts();
    const rows = [...deriveReadModelRows(wknd, createProjectionContext(wknd))].filter((r) => r.kind === "package");
    expect(rows.filter((r) => "through" in r && r.through)).toEqual([
      expect.objectContaining({ packageName: CORE, componentId: componentKey(repoDeclaration("wknd", "apps/wknd/components/teaser", "Teaser")), versions: ["2.23.0"], occurrenceCount: 3 }),
    ]);
  });

  it("names a base by its own title where the scan carries one, here and on its direct row", () => {
    const fragment = core("contentfragment/v1");
    const proxy = aem(repoDeclaration("wknd", "apps/wknd/components/contentfragment", "Content Fragment"), 4, { ...basedOn(fragment), title: "Content Fragment (v1)" });
    const direct = aem(fragment, 1);
    const scan = artifact({ repoId: "wknd", components: [proxy.c, direct.c], occurrences: [...proxy.occurrences, ...direct.occurrences] });
    const fact = { ...deriveFactScan(scan), meta: received(scan).meta };
    expect(reduceComponentRows(fact, "").find((r) => r.displayName === "Content Fragment")?.basedOn?.displayName).toBe("Content Fragment v1");
    const row = reducePackageDetail([fact], CORE)?.components[0];
    expect(row).toMatchObject({ displayName: "Content Fragment v1", directOccurrences: 1, totalOccurrences: 5 });
  });
});

describe("baseTitle", () => {
  it("reads a Core title's version as the export's, adding it when the title has none", () => {
    expect(baseTitle("Content Fragment (v1)", "contentfragment/v1")).toBe("Content Fragment v1");
    expect(baseTitle("ContentAI Supported Search", "contentaisearch/v1")).toBe("ContentAI Supported Search v1");
    expect(baseTitle("Teaser v2", "teaser/v2")).toBe("Teaser v2");
    expect(baseTitle("Base Title", "Base Title")).toBe("Base Title");
  });
});
