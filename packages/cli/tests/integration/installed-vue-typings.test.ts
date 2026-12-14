import { describe, it, expect, beforeAll } from "vitest";
import type { ScanArtifact } from "@scoutui/scan-format";
import { scanFixture } from "../helpers/stage-fixture.js";

// installed-vue-typings renders each component of `@example/vue-typings-ui`,
// a Vue package whose typings declare its components in the shapes Vue's
// `defineComponent`, `tsc` and `vue-tsc` write, and whose shipped `props`
// options a helper given two arguments builds, so they can't be read.
// `vue` is a stand-in for the Vue types those typings use. The package also
// adds `trackId` to every component by augmenting Vue's
// `ComponentCustomProps`. The fixture's `typescript` loads the compiler from
// SCOUT_TEST_TYPESCRIPT. `src/toolbar.ts` renders the components with `h()`.

describe("integration: installed-vue-typings fixture", () => {
  let scan: ScanArtifact;

  beforeAll(async () => {
    ({ artifact: scan } = await scanFixture("installed-vue-typings", {
      args: ["--quiet"],
      env: { ...process.env, SCOUT_TEST_TYPESCRIPT: require.resolve("typescript") },
    }));
  }, 30_000);

  const componentOf = (exportName: string) =>
    scan.components.find((c) => c.identity.kind === "package-export" && c.identity.packageName === "@example/vue-typings-ui" && c.identity.exportName === exportName);

  it.each([
    [
      "Button: a setup-function component's props, without the listener of the `click` it emits",
      "Button",
      { props: { label: { required: true }, size: { required: false }, htmlType: { required: false }, prefixCls: { required: false } }, hasRest: false, source: "types" },
    ],
    [
      "Card: an options-API component's `$props`, with a default making a prop optional, and a listener it declares as a prop",
      "Card",
      { props: { title: { required: true }, headerExtraClass: { required: false }, bordered: { required: false }, onClose: { required: false } }, hasRest: false, source: "types" },
    ],
    [
      "Tabs: a single-file component an install helper wraps, without the listener its typings write for the event it emits",
      "Tabs",
      { props: { activeKey: { required: false }, tabPosition: { required: false } }, hasRest: false, source: "types" },
    ],
    [
      "Table: a generic component's call signature, with a `style` prop it declares itself",
      "Table",
      { props: { data: { required: true }, rowKey: { required: false }, style: { required: false } }, hasRest: false, source: "types" },
    ],
    [
      "Icon: a functional component's props, with a kebab-case twin named in camelCase and attributes from `vue` setting `hasRest`",
      "Icon",
      { props: { size: { required: false }, strokeWidth: { required: false } }, hasRest: true, source: "types" },
    ],
  ])("reads %s", (_title, exportName, declared) => {
    expect(componentOf(exportName)?.declared).toEqual(declared);
  });

  it("reads nothing for a component whose only props are the ones Vue gives every component", () => {
    const divider = componentOf("Divider");
    expect([divider !== undefined, divider?.declared]).toEqual([true, undefined]);
  });

  const usesIn = (file: string) =>
    Object.fromEntries(
      ["Button", "Card", "Tabs", "Table", "Icon", "Divider"].flatMap((name) => {
        const id = componentOf(name)?.id;
        const use = scan.occurrences.find((o) => o.filePath === file && o.resolution.status === "resolved" && o.resolution.componentId === id);
        return use === undefined ? [] : [[name, [Object.keys(use.props).sort(), use.events]]];
      }),
    );

  it("records a template's kebab-case attributes under the props they set, a listener as a prop only when the component declares it as one, and an undeclared listener prop as its event, once", () => {
    expect(usesIn("src/page.vue")).toEqual({
      Button: [["htmlType", "label"], ["click"]],
      Card: [["headerExtraClass", "onClose", "title"], ["expand"]],
      Tabs: [["activeKey"], ["tab-change"]],
      Table: [["data", "rowKey"], ["row-click"]],
      Icon: [["size", "strokeWidth"], ["load"]],
      Divider: [[], undefined],
    });
  });

  it("records an h() call's undeclared listener props as events, a declared one as a prop, and every listener prop of a component with no declared props as written", () => {
    expect(usesIn("src/toolbar.ts")).toEqual({
      Table: [["data"], ["row-click"]],
      Tabs: [["activeKey"], ["update:activeKey"]],
      Button: [["label"], ["click.once"]],
      Card: [["onClose", "title"], undefined],
      Divider: [["onToggle"], undefined],
    });
  });
});
