import { describe, it, expect, beforeAll } from "vitest";
import type { ScanArtifact } from "@scoutui/scan-format";
import { scanFixture } from "../helpers/stage-fixture.js";

// installed-vue-props renders each component of `@example/vue-props-ui`, a
// Vue package whose ES module build declares its components' `props` option
// in the shapes published builds write it, and whose package.json names `vue`
// as a peer dependency. `Button` is rendered through `h()` in a script file
// before the page's template uses it. `Icon` comes from a factory and declares
// no props, and `Modal`'s props come from a helper given two arguments.

describe("integration: installed-vue-props fixture", () => {
  let scan: ScanArtifact;

  beforeAll(async () => {
    ({ artifact: scan } = await scanFixture("installed-vue-props", { args: ["--quiet"] }));
  }, 30_000);

  const componentOf = (exportName: string) =>
    scan.components.find((c) => c.identity.kind === "package-export" && c.identity.packageName === "@example/vue-props-ui" && c.identity.exportName === exportName);

  it.each([
    [
      "Badge: a compiled `<script setup>` component, with a quoted kebab-case key and a listener",
      "Badge",
      {
        props: {
          label: { type: "String", required: true, hasDefault: false },
          tone: { type: "String", required: false, default: "info" },
          isRound: { type: "Boolean", required: false, hasDefault: false },
          count: { type: "Number", required: false, hasDefault: false },
          max: { type: "Number", required: false, hasDefault: true },
          iconPosition: { type: "String", required: false, default: "start" },
          onClose: {},
        },
        hasRest: false,
        source: "propsOption",
      },
    ],
    [
      "Card: an install helper around the component, and props spread from an import that spreads a value the scan can't read",
      "Card",
      {
        props: {
          size: { type: "String" },
          elevated: { type: "Boolean", hasDefault: false },
          title: { type: "String", hasDefault: false },
          bordered: { type: "Boolean", default: true },
        },
        hasRest: true,
        source: "propsOption",
      },
    ],
    [
      "Button: props built by a call around the object",
      "Button",
      {
        props: {
          type: { type: "String", default: "" },
          disabled: { type: "Boolean" },
          loading: { type: "Boolean", required: true },
          nativeType: { type: "String", default: "button" },
          "onUpdate:modelValue": {},
        },
        hasRest: false,
        source: "propsOption",
      },
    ],
    [
      "Space: props a function with no parameters returns",
      "Space",
      { props: { wrap: { type: "Boolean", default: false }, gap: { type: "Number", hasDefault: false } }, hasRest: false, source: "propsOption" },
    ],
    [
      "Tabs: the options `defineComponent` takes after a setup function, with a computed key",
      "Tabs",
      { props: { activeKey: { type: "String" }, centered: { type: "Boolean", hasDefault: false } }, hasRest: true, source: "propsOption" },
    ],
    [
      "Select: a component with mixins",
      "Select",
      { props: { options: { type: "Array", hasDefault: true } }, hasRest: true, source: "propsOption" },
    ],
  ])("reads %s", (_title, exportName, declared) => {
    expect(componentOf(exportName)?.declared).toEqual(declared);
  });

  it("labels every component of the package Vue, as its package.json names, including one a script file renders through `h()` first", () => {
    const frameworks = scan.components.flatMap((c) =>
      c.identity.kind === "package-export" && c.identity.packageName === "@example/vue-props-ui" ? [[c.identity.exportName, c.framework]] : [],
    );
    expect(frameworks.sort()).toEqual(["Badge", "Button", "Card", "Icon", "Modal", "Select", "Space", "Tabs"].map((name) => [name, "vue"]));
  });

  it("records a template's kebab-case attribute and listener under the props they set, read from a props option", () => {
    const button = componentOf("Button");
    const use = scan.occurrences.find((o) => o.resolution.status === "resolved" && o.resolution.componentId === button?.id && o.filePath === "src/page.vue");
    expect(Object.keys(use?.props ?? {}).sort()).toEqual(["loading", "nativeType", "onUpdate:modelValue"]);
  });

  it("reads nothing for a component without a `props` option, or whose props a helper builds from more than one argument", () => {
    const [icon, modal] = [componentOf("Icon"), componentOf("Modal")];
    expect([icon !== undefined, icon?.declared, modal !== undefined, modal?.declared]).toEqual([true, undefined, true, undefined]);
  });
});
