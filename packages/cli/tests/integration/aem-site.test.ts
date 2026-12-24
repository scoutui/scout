import { describe, it, expect, beforeAll } from "vitest";
import type { ScanArtifact } from "@scoutui/scan-format";
import { scanFixture } from "../helpers/stage-fixture.js";

/**
 * An AEM project read from git: components under `jcr_root/apps`, two exported pages under `jcr_root/content`, an HTL
 * include, a dialog, a Core Component used directly, and things that must not count (a DAM folder, a front-end HTML
 * file outside `jcr_root`, a resource type no component has).
 */
const APPS = "ui.apps/src/main/content/jcr_root/apps/example-site/components";
const CONTENT = "ui.content/src/main/content/jcr_root/content/example-site";

describe("integration: an AEM project", () => {
  let scan: ScanArtifact;
  let withoutCore: ScanArtifact;

  beforeAll(async () => {
    ({ artifact: scan } = await scanFixture("aem-site", { args: ["--quiet"] }));
    ({ artifact: withoutCore } = await scanFixture("aem-site", { args: ["--quiet", "--config", "scout.nocore.config.json"] }));
  }, 180_000);

  const component = (folder: string) =>
    scan.components.find((c) => c.identity.kind === "repository-declaration" && c.identity.filePath === `${APPS}/${folder}`);
  const usesOf = (id: string | undefined) => scan.occurrences.filter((o) => o.resolution.status === "resolved" && o.resolution.componentId === id);

  it("records each used component folder as an htl component named by its title", () => {
    for (const [folder, name, uses] of [["page", "Page", 2], ["container", "Container", 2], ["title", "Title", 3], ["teaser", "Teaser", 1]] as const) {
      const c = component(folder);
      expect(c?.identity).toMatchObject({ kind: "repository-declaration", exportName: name });
      expect(c?.framework).toBe("htl");
      expect(c?.stats.occurrenceCount).toBe(uses);
    }
  });

  it("leaves out components nothing uses, as for any framework (a proxy's base)", () => {
    expect(component("base-title")).toBeUndefined();
  });

  it("reads a dialog's fields as declared props: required, a typed default, and none from @-suffixed helpers", () => {
    // Title's chain (Title → Base Title, which has no dialog and no super type) is read to its end: nothing unlisted.
    expect(component("title")?.declared).toEqual({ props: { text: { required: true }, level: { default: 2 } }, hasRest: false });
  });

  it("merges a proxy's dialog with its Core Component's, as AEM does: hidden fields gone, style tab ignored", () => {
    // A checkbox's default is its `checked` state: Actions is ticked by default; Title from page only says what it submits.
    expect(component("teaser")?.declared).toEqual({
      props: { titleFromPage: {}, linkURL: { required: true }, actionsEnabled: { default: true }, variant: {} },
      hasRest: false,
    });
  });

  it("reads a dialog in each of FileVault's forms: its own folder, one file, or inside the component's file", () => {
    expect(component("title")?.declared?.props).toHaveProperty("text");
    expect(component("quote")?.declared).toEqual({ props: { author: { required: true } }, hasRest: false });
    // Banner's inline dialog adds `headline` to what Core Teaser v2 declares.
    expect(Object.keys(component("banner")?.declared?.props ?? {})).toEqual(["pretitle", "titleFromPage", "linkURL", "actionsEnabled", "headline"]);
  });

  it("matches a resource type written as an absolute path, in content, in a template and as a super type", () => {
    const quote = usesOf(component("quote")?.id);
    expect(quote.map((o) => o.filePath.split("/").at(-1)).sort()).toEqual([".content.xml", "container.html"]);
    expect(quote.find((o) => o.filePath.endsWith("container.html"))).toMatchObject({ line: 5, ownerComponentId: component("container")?.id });
    expect(component("banner")?.basedOn?.identity).toMatchObject({ kind: "package-export", exportName: "teaser/v2" });
  });

  it("says a component may have unlisted props when its chain leaves what Scout can read", () => {
    // Page → Core Page v3 → wcm/foundation, which no checkout holds.
    expect(component("page")?.declared).toEqual({ props: { navTitle: {} }, hasRest: true });
    expect(component("container")?.declared).toBeUndefined();
  });

  it("without a Core Components checkout, lists only a proxy's own fields and flags the rest", () => {
    const teaser = withoutCore.components.find((c) => c.identity.kind === "repository-declaration" && c.identity.exportName === "Teaser");
    expect(teaser?.declared).toEqual({ props: { variant: {} }, hasRest: true });
    expect(withoutCore.components.find((c) => c.identity.kind === "repository-declaration" && c.identity.exportName === "Page")?.declared).toBeUndefined();
  });

  it("records what each component is based on: a Core Component at the pom's version, or a project component", () => {
    expect(component("teaser")?.basedOn).toMatchObject({
      identity: { kind: "package-export", packageName: "com.adobe.cq/core.wcm.components", exportName: "teaser/v2" },
      version: "2.23.0",
      // Core's own title, from the checkout: its resource path can't say where words break.
      title: "Teaser (v2)",
    });
    expect(component("page")?.basedOn?.title).toBe("Page (v3)");
    // A project base has no Core title; without a checkout there is none either.
    expect(component("title")?.basedOn?.title).toBeUndefined();
    expect(withoutCore.components.find((c) => c.identity.kind === "repository-declaration" && c.identity.exportName === "Teaser")?.basedOn?.title).toBeUndefined();
    expect(component("page")?.basedOn?.identity).toMatchObject({ kind: "package-export", exportName: "page/v3" });
    expect(component("title")?.basedOn).toMatchObject({
      identity: { kind: "repository-declaration", filePath: `${APPS}/base-title`, exportName: "Base Title" },
      version: null,
    });
    expect(component("container")?.basedOn).toBeUndefined();
    // basedOn names, it doesn't count: the Core Teaser has no row of its own and no uses were added.
    expect(scan.components.some((c) => c.identity.kind === "package-export" && c.identity.exportName === "teaser/v2")).toBe(false);
  });

  it("finds uses in exported pages, owned by the enclosing component node, through nodes that name no component", () => {
    const page = component("page")?.id;
    const container = component("container")?.id;
    const title = component("title")?.id;
    const [home] = usesOf(title).filter((o) => o.filePath === `${CONTENT}/en/.content.xml`);
    expect(home).toMatchObject({ line: 16, column: 17, ownerComponentId: container, credit: { kind: "render" }, trace: [] });
    expect(usesOf(container).every((o) => o.ownerComponentId === page)).toBe(true);
    expect(usesOf(page).every((o) => o.ownerComponentId === undefined)).toBe(true);
  });

  it("records a node's own properties as prop values: typed, arrays, and rich or long text as dynamic", () => {
    const title = component("title")?.id;
    const byFile = (file: string) => usesOf(title).find((o) => o.filePath === file)?.props;
    expect(byFile(`${CONTENT}/en/.content.xml`)).toEqual({
      text: { tier: "written", value: "Welcome & hello" },
      level: { tier: "written", value: 2 },
      showLink: { tier: "written", value: true },
    });
    expect(byFile(`${CONTENT}/en/about/.content.xml`)).toEqual({
      text: { tier: "dynamic" },
      tags: { tier: "written", valueSet: ["team", "history"] },
    });
  });

  it("counts an HTL include, owned by the template's component", () => {
    const include = usesOf(component("title")?.id).find((o) => o.filePath === `${APPS}/container/container.html`);
    expect(include).toMatchObject({ line: 3, column: 42, ownerComponentId: component("container")?.id });
  });

  it("records a Core Component used directly as the Core Components package's, at the pom's version", () => {
    const image = scan.components.find((c) => c.identity.kind === "package-export" && c.identity.exportName === "image/v3");
    expect(image?.identity).toMatchObject({ packageName: "com.adobe.cq/core.wcm.components" });
    expect(image?.version).toBe("2.23.0");
    expect(image?.stats.occurrenceCount).toBe(1);
    expect(usesOf(image?.id)[0]?.props).toEqual({ fileReference: { tier: "written", value: "/content/dam/example-site/hero.png" }, alt: { tier: "dynamic" } });
  });

  it("reads nothing outside jcr_root, nothing under DAM, and no use of a resource type no component has", () => {
    expect(scan.occurrences.some((o) => o.filePath.startsWith("ui.frontend/"))).toBe(false);
    expect(scan.occurrences.some((o) => o.filePath.includes("/content/dam/"))).toBe(false);
    expect(scan.occurrences).toHaveLength(12);
    expect(scan.occurrences.some((o) => o.filePath.startsWith("core-components/"))).toBe(false);
    expect(scan.occurrences.every((o) => o.resolution.status === "resolved")).toBe(true);
  });
});
