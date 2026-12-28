import { describe, expect, it } from "vitest";
import type { ComponentId } from "../../src/index.js";
import { createGraphBuilder, resolve } from "../../src/index.js";

// Keyed uses: an adapter finds a use by a key it resolves itself (an AEM content
// node by its resource type), so it hands the engine the component and the owner.
const teaser: ComponentId = { kind: "htl-component", export: "Teaser", source: { type: "local", filePath: "ui.apps/src/main/content/jcr_root/apps/site/components/teaser" } };
const container: ComponentId = { kind: "htl-component", export: "Container", source: { type: "local", filePath: "ui.apps/src/main/content/jcr_root/apps/site/components/container" } };
const coreTitle: ComponentId = { kind: "htl-component", export: "title/v2", source: { type: "external", package: "com.adobe.cq/core.wcm.components" } };

const PAGE = "ui.content/src/main/content/jcr_root/content/site/en/.content.xml";

function build(emit: (fb: ReturnType<ReturnType<typeof createGraphBuilder>["beginFile"]>) => void) {
  const gb = createGraphBuilder({ moduleResolver: () => null, dialects: { htl: { model: "template" } } });
  emit(gb.beginFile(PAGE, "htl"));
  return resolve(gb.build()).occurrences;
}

describe("keyed usages", () => {
  it("records each use at its position, with its component, owner, props and a keyed via", () => {
    const occurrences = build((fb) => {
      fb.addKeyedUsage({ key: "site/components/container", componentId: container, loc: { line: 10, column: 9 }, props: [], owner: null });
      fb.addKeyedUsage({
        key: "site/components/teaser",
        componentId: teaser,
        loc: { line: 12, column: 13 },
        props: [{ name: "titleFromPage", tier: "written", value: true }, { name: "description", tier: "dynamic" }],
        owner: container,
      });
    });
    expect(occurrences).toHaveLength(2);
    const [outer, inner] = occurrences;
    expect(outer).toMatchObject({ rawComponentId: container, filePath: PAGE, line: 10, column: 9, via: { kind: "keyed", key: "site/components/container" } });
    expect(outer?.rawOwnerComponentId).toBeUndefined();
    expect(inner).toMatchObject({ rawComponentId: teaser, rawOwnerComponentId: container, line: 12, column: 13, viaChain: [{ kind: "keyed", key: "site/components/teaser" }] });
    expect(Object.keys(inner?.props ?? {})).toEqual(["titleFromPage", "description"]);
  });

  it("keeps an external component's identity as given", () => {
    const [occ] = build((fb) => fb.addKeyedUsage({ key: "core/wcm/components/title/v2/title", componentId: coreTitle, loc: { line: 4, column: 5 }, props: [], owner: null }));
    expect(occ?.rawComponentId).toEqual(coreTitle);
  });

  it("records a repeat of the same use once, but two uses at different positions twice", () => {
    const occurrences = build((fb) => {
      const use = { key: "site/components/teaser", componentId: teaser, props: [], owner: container };
      fb.addKeyedUsage({ ...use, loc: { line: 12, column: 13 } });
      fb.addKeyedUsage({ ...use, loc: { line: 12, column: 13 } });
      fb.addKeyedUsage({ ...use, loc: { line: 20, column: 13 } });
    });
    expect(occurrences.map((o) => o.line)).toEqual([12, 20]);
  });

  it("adds nothing to a file without keyed usages", () => {
    expect(build(() => {})).toEqual([]);
  });
});
