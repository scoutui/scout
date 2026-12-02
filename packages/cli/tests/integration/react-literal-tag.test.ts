import { describe, it, expect, beforeAll } from "vitest";
import { isKind, type ScanArtifact } from "@scoutui/scan-format";
import { scanFixture } from "../helpers/stage-fixture.js";

// react-literal-tag exercises multiple concurrent identification paths in one
// React fixture:
//   1. Direct React-component import: `Button` from `@example/react-ds` in
//      `app/page.tsx`.
//   2. React import from web-button: `WebButton` from
//      `@example/web-button/dist/react.js`, a package export of its own.
//   3. Reference and written props: `WebButton` in `app/dynamic-page/page.tsx`
//      passes `variant` from a local (a reference) and `disabled={true}` (written).
//   4. A literal `<web-button>` custom element in `app/page.tsx`.
//   5. Declared props from the package's Custom Elements Manifest, for the
//      tag and for the `WebButton` wrapper, a call whose options name the
//      tag. `WebBadge` wraps a tag no manifest declares.
//   6. Defaults the manifest doesn't record, read from the element's shipped
//      class: a decorated `let` that extends a mixin of a base class. Its
//      Lit query fields aren't props.
//      `<web-chip>`'s class extends one that can't be resolved.

describe("integration: react-literal-tag fixture", () => {
  let scan: ScanArtifact;

  beforeAll(async () => {
    ({ artifact: scan } = await scanFixture("react-literal-tag", { args: ["--quiet"] }));
  }, 30_000);

  it("emits WebButton and Button as package exports, and the literal web-button custom element as a tag", () => {
    // (1) WebButton wrapper: a package export.
    const webButton = scan.components.find(
      (c) =>
        c.identity.kind === "package-export" &&
        c.identity.exportName === "WebButton" &&
        c.identity.packageName === "@example/web-button",
    );
    expect(webButton, "WebButton package-export identity must surface").toBeTruthy();

    // (2) The literal `<web-button>`s and `<web-chip>` in app/page.tsx are
    // custom elements: one tag row each, `web-button`'s backed by its two
    // occurrences.
    const tags = scan.components.filter((c) => c.identity.kind === "tag");
    expect(tags.map((c) => c.identity)).toEqual([
      { kind: "tag", tagName: "web-button" },
      { kind: "tag", tagName: "web-chip" },
    ]);
    expect(
      scan.occurrences
        .filter((o) => o.resolution.status === "resolved" && o.resolution.componentId === tags[0]?.id)
        .map((o) => o.filePath),
    ).toEqual(["app/page.tsx", "app/page.tsx"]);

    // (3) Button (react-only DS) is a package export.
    const button = scan.components.find(
      (c) =>
        c.identity.kind === "package-export" &&
        c.identity.exportName === "Button" &&
        c.identity.packageName === "@example/react-ds",
    );
    expect(button, "Button package-export identity must surface").toBeTruthy();

    // (4) Button direct-import occurrence preserved.
    const buttonOcc = scan.occurrences.find(
      (o) =>
        o.resolution.componentId === button?.id &&
        o.credit.kind === "render" &&
        o.trace.some((t) => isKind(t, "import") && t.name === "Button") &&
        o.filePath.endsWith("app/page.tsx"),
    );
    expect(buttonOcc, "Button direct-import in app/page.tsx expected").toBeTruthy();
  });

  it("emits no fabricated rows", () => {
    // Every external and tag row is occurrence-backed; nothing was fabricated.
    expect(
      scan.components.filter(
        (c) => (c.identity.kind === "package-export" || c.identity.kind === "tag") && c.stats.occurrenceCount === 0,
      ),
    ).toHaveLength(0);
  });

  it("identifier prop surfaces as a reference tier in occurrence", () => {
    // app/dynamic-page/page.tsx: `<WebButton variant={variant} disabled={true} />`
    // where `variant` is a plain const identifier → { tier: "reference", ref: "variant" }.
    const dynamicOcc = scan.occurrences.find(
      (o) =>
        o.filePath.endsWith("app/dynamic-page/page.tsx") &&
        o.props &&
        typeof o.props.variant === "object" &&
        o.props.variant !== null &&
        "tier" in (o.props.variant as object),
    );
    expect(dynamicOcc, "identifier-reference occurrence must surface").toBeDefined();
    expect(dynamicOcc?.props.variant).toEqual({ tier: "reference", ref: "variant" });
  });

  it("literal prop is captured as a written tier", () => {
    // app/dynamic-page/page.tsx: disabled={true} → { tier: "written", value: true }.
    const dynamicOcc = scan.occurrences.find((o) =>
      o.filePath.endsWith("app/dynamic-page/page.tsx"),
    );
    expect(dynamicOcc, "dynamic-page occurrence must surface").toBeDefined();
    expect(dynamicOcc?.props.disabled).toEqual({ tier: "written", value: true });
  });

  describe("declared props from the package's Custom Elements Manifest", () => {
    const tag = () => scan.components.find((c) => c.identity.kind === "tag" && c.identity.tagName === "web-button");
    const wrapper = (exportName: string) =>
      scan.components.find(
        (c) => c.identity.kind === "package-export" && c.identity.packageName === "@example/web-button" && c.identity.exportName === exportName,
      );
    const usesOf = (id: string | undefined) =>
      scan.occurrences.filter((o) => o.resolution.status === "resolved" && o.resolution.componentId === id);

    // Own fields merged with attributes, in manifest order, then the
    // superclass's: each default format, and a private `_tone` default for
    // `tone`. `static` and `slot` fields, and the inherited `id`, aren't
    // props. The fields whose default the manifest doesn't record take the
    // shipped class's: `!1` and `-1` read from an imported object in the
    // constructor, `!1` set by the base class; none for `count`, which
    // nothing assigns; unread for `pressed`, assigned in a method, and
    // `value`, a getter in the mixin. `control`, and the base class's
    // `icons`, aren't props: Lit query decorators set them. `count` has
    // another Lit decorator, over the base class's query, `filter` a `query`
    // from another module, and `step` a query on another class.
    const manifestProps = {
      variant: { default: "primary" },
      size: { default: "medium" },
      label: { default: "Default" },
      icon: { hasDefault: false },
      items: { hasDefault: true },
      tone: { default: "neutral" },
      fullWidth: { default: false },
      step: { default: -1 },
      count: { hasDefault: false },
      pressed: {},
      value: {},
      filter: { hasDefault: false },
      disabled: { default: false },
    };

    it("gives the tag its manifest declaration's props, attributes and defaults", () => {
      expect(tag()?.declared).toEqual({ props: manifestProps, hasRest: false, source: "manifest" });
    });

    it("gives the wrapper the props of the tag it names, plus its events, and gives a wrapper of an undeclared tag none", () => {
      expect(wrapper("WebButton")?.declared).toEqual({ props: { ...manifestProps, onPress: { hasDefault: false } }, hasRest: false, source: "manifest" });
      expect(wrapper("WebBadge")).toBeDefined();
      expect(wrapper("WebBadge")?.declared).toBeUndefined();
    });

    it("leaves a default unread when a superclass of the element's class can't be read", () => {
      const chip = scan.components.find((c) => c.identity.kind === "tag" && c.identity.tagName === "web-chip");
      expect(chip?.declared).toEqual({ props: { label: {} }, hasRest: true, source: "manifest" });
    });

    it("records a tag's attribute under the prop it sets, and a wrapper's props as written", () => {
      expect(usesOf(tag()?.id).map((o) => Object.keys(o.props))).toEqual([["variant"], ["fullWidth", "label"]]);
      const wide = usesOf(wrapper("WebButton")?.id).find((o) => o.filePath === "components/submit-button.tsx" && o.line === 10);
      expect(wide?.props).toEqual({ fullWidth: { tier: "written", value: true }, children: { tier: "dynamic" } });
    });
  });
});
