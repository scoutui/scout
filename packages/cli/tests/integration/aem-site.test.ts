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

  beforeAll(async () => {
    ({ artifact: scan } = await scanFixture("aem-site", { args: ["--quiet"] }));
  }, 120_000);

  const component = (folder: string) =>
    scan.components.find((c) => c.identity.kind === "repository-declaration" && c.identity.filePath === `${APPS}/${folder}`);
  const usesOf = (id: string | undefined) => scan.occurrences.filter((o) => o.resolution.status === "resolved" && o.resolution.componentId === id);

  it("records each used component folder as an htl component named by its title", () => {
    for (const [folder, name, uses] of [["page", "Page", 2], ["container", "Container", 2], ["title", "Title", 3]] as const) {
      const c = component(folder);
      expect(c?.identity).toMatchObject({ kind: "repository-declaration", exportName: name });
      expect(c?.framework).toBe("htl");
      expect(c?.stats.occurrenceCount).toBe(uses);
    }
  });

  it("leaves out components nothing uses, as for any framework (a proxy's base, an unused teaser)", () => {
    expect(component("base-title")).toBeUndefined();
    expect(component("teaser")).toBeUndefined();
  });

  it("reads a dialog's fields as declared props: required, a typed default, and none from @-suffixed helpers", () => {
    expect(component("title")?.declared).toEqual({ props: { text: { required: true }, level: { default: 2 } }, hasRest: true });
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
    expect(scan.occurrences).toHaveLength(8);
    expect(scan.occurrences.every((o) => o.resolution.status === "resolved")).toBe(true);
  });
});
