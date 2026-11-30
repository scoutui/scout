/**
 * Semantic gate for the angular-app fixture: one repository holding Angular
 * component shapes, each under `src/<shape>/`, scanned once per supported
 * Angular major (19-22; the compiler's template parser is the only Angular
 * runtime code this suite exercises).
 *
 * Scout only gives a `components[]` entry to a declared component that
 * renders something or is itself rendered (same rule vue-app.test.ts's
 * "script-only" case proves for Vue) - a lone root/page component that
 * nothing in the fixture renders won't appear unless something uses it.
 * `bootstrap-root`'s AppRootComponent is the exception: `bootstrapApplication`
 * counts as rendering it, with `usage: "root"`.
 */
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { isDeepStrictEqual } from "node:util";
import type { ScanArtifact } from "@scoutui/scan-format";
import type { Diagnostic } from "../../src/diagnostic.js";
import { scanFixture } from "../helpers/stage-fixture.js";

const VERSIONS = [19, 20, 21, 22] as const;

const inShape = (shape: string, filePath: string) => filePath.startsWith(`src/${shape}/`);

const pkg = (packageName: string, publicEntry: string, exportName: string) => ({
  kind: "package-export",
  packageName,
  publicEntry,
  exportName,
});
const local = (shape: string, file: string, exportName: string) => ({
  kind: "repository-declaration",
  repoId: "angular-app",
  filePath: `src/${shape}/${file}`,
  exportName,
});
const tag = (tagName: string) => ({ kind: "tag", tagName });
const imported = (specifier: string, name: string) => ({ kind: "import", specifier, name });

/** One expected occurrence; `at` is `<file>:<line>:<column>` within its shape. */
function row(
  at: string,
  component: unknown,
  owner: unknown,
  trace: unknown[],
  props: Record<string, unknown> = {},
  events?: string[],
) {
  return { at, component, owner, credit: { kind: "render" }, trace, props, events };
}

describe.each(VERSIONS)("integration: angular-app fixture (Angular %d)", (ngVersion) => {
  let out: ScanArtifact<Diagnostic>;
  const prevEnv = process.env.SCOUT_TEST_ANGULAR_COMPILER;

  beforeAll(async () => {
    process.env.SCOUT_TEST_ANGULAR_COMPILER = require.resolve(`@angular/compiler-${ngVersion}`);
    ({ artifact: out } = await scanFixture("angular-app"));
  }, 120_000);

  afterAll(() => {
    // biome-ignore lint/performance/noDelete: process.env coerces an `undefined` assignment to the string "undefined"; delete is the only way to truly unset it.
    if (prevEnv === undefined) delete process.env.SCOUT_TEST_ANGULAR_COMPILER;
    else process.env.SCOUT_TEST_ANGULAR_COMPILER = prevEnv;
  });

  const identityOf = () => new Map(out.components.map((c) => [c.id, c.identity]));

  /** Every occurrence under `src/<shape>/`, in source order, with ids replaced by identities. */
  function rendersIn(shape: string) {
    const identity = identityOf();
    return out.occurrences
      .filter((o) => inShape(shape, o.filePath))
      .sort((a, b) => (a.filePath < b.filePath ? -1 : a.filePath > b.filePath ? 1 : a.line - b.line || a.column - b.column))
      .map((o) => ({
        at: `${o.filePath.slice(`src/${shape}/`.length)}:${o.line}:${o.column}`,
        component: o.resolution.status === "resolved" ? identity.get(o.resolution.componentId) : o.resolution,
        owner: o.ownerComponentId === undefined ? undefined : identity.get(o.ownerComponentId),
        credit: o.credit,
        trace: o.trace,
        props: o.props,
        events: o.events,
      }));
  }

  const componentOf = (identity: object) => out.components.find((c) => isDeepStrictEqual(c.identity, identity));

  describe("standalone-import", () => {
    const S = "standalone-import";
    const appComponent = local(S, "app.component.ts", "AppComponent");
    const buttonComponent = local(S, "button.component.ts", "ButtonComponent");

    it("credits the templateUrl's element use to the imported standalone component, in the .html file, owned by AppComponent", () => {
      expect(rendersIn(S)).toEqual([
        row("app.component.html:2:3", buttonComponent, appComponent, [imported("./button.component", "ButtonComponent")], {
          label: { tier: "written", value: "Save" },
          disabled: { tier: "reference", ref: "busy" },
        }, ["pressed"]),
      ]);
    });

    it("declares ButtonComponent's input() props as its declared API", () => {
      expect(componentOf(buttonComponent)?.declared).toEqual({
        props: { label: { default: "" }, variant: { default: "primary" }, disabled: { default: false } },
        hasRest: false,
      });
      expect(componentOf(buttonComponent)?.framework).toBe("angular");
    });
  });

  describe("inline-template", () => {
    const S = "inline-template";
    const card = local(S, "card.component.ts", "CardComponent");
    const tagComponent = local(S, "tag.component.ts", "TagComponent");

    it("locates a multi-line inline template's use at its real position inside the .ts file", () => {
      expect(rendersIn(S)).toEqual([
        row("card.component.ts:9:7", tagComponent, card, [imported("./tag.component", "TagComponent")], {
          text: { tier: "written", value: "New" },
        }),
      ]);
    });
  });

  describe("ng-module-scope", () => {
    const S = "ng-module-scope";
    const widget = local(S, "widget.component.ts", "WidgetComponent");
    const panel = local(S, "panel.component.ts", "PanelComponent");

    it("resolves a non-standalone component used by another module's component through imports: [SharedModule]", () => {
      expect(rendersIn(S)).toEqual([
        row("panel.component.html:1:1", widget, panel, [imported("./widget.component", "WidgetComponent")]),
      ]);
      expect(componentOf(widget)?.framework).toBe("angular");
    });
  });

  describe("decorator-io", () => {
    const S = "decorator-io";
    const toggle = local(S, "toggle.component.ts", "ToggleComponent");
    const page = local(S, "decorator-io-page.component.ts", "DecoratorIoPageComponent");

    it("reads @Input()/@Input('alias') bindings and @Output() listeners off the template use", () => {
      expect(rendersIn(S)).toEqual([
        row(
          "decorator-io-page.component.ts:7:14",
          toggle,
          page,
          [imported("./toggle.component", "ToggleComponent")],
          {
            label: { tier: "written", value: "Dark mode" },
            checkedState: { tier: "written", value: true },
          },
          ["toggled"],
        ),
      ]);
    });

    it("declares the aliased input under its alias, not its property name", () => {
      expect(componentOf(toggle)?.declared).toEqual({
        props: { label: { default: "" }, checkedState: { default: false } },
        hasRest: false,
      });
    });
  });

  describe("signal-io", () => {
    const S = "signal-io";
    const counter = local(S, "counter.component.ts", "CounterComponent");
    const page = local(S, "signal-io-page.component.ts", "SignalIoPageComponent");

    it("reads a signal input() literal binding as written, and a [(model)] two-way binding to a plain identifier as a reference", () => {
      expect(rendersIn(S)).toEqual([
        row(
          "signal-io-page.component.ts:7:14",
          counter,
          page,
          [imported("./counter.component", "CounterComponent")],
          {
            step: { tier: "written", value: 2 },
            value: { tier: "reference", ref: "total" },
          },
          ["valueChange"],
        ),
      ]);
    });

    it("declares model()'s backing property as an input, plus its generated <name>Change output", () => {
      expect(componentOf(counter)?.declared).toEqual({
        props: { step: { default: 1 }, value: { default: 0 } },
        hasRest: false,
      });
    });
  });

  describe("control-flow", () => {
    const S = "control-flow";
    const item = local(S, "item.component.ts", "ItemComponent");
    const flow = local(S, "control-flow.component.ts", "ControlFlowComponent");

    // Angular 21 renamed `SwitchBlock.cases` to `SwitchBlock.groups` (each
    // group holding its own `.children`); packages/parser-angular's
    // emit-template.ts CHILD_KEYS includes both, so @switch/@case/@for work
    // on every supported major.
    it("follows @for/@switch/@case/@defer/@placeholder/@let into their child content and finds every <app-item> use", () => {
      const rows = rendersIn(S);
      expect(rows).toHaveLength(2);
      expect(rows.every((r) => isDeepStrictEqual(r.component, item) && isDeepStrictEqual(r.owner, flow))).toBe(true);
      expect(rows.map((r) => r.props.text)).toEqual([
        { tier: "reference", ref: "item" }, // inside @for, bound to the loop variable
        { tier: "written", value: "deferred" }, // inside @defer
      ]);
    });

    // This part of the template (@defer/@placeholder) is unaffected by the
    // @switch/@case gap above and should pass on every version.
    it("finds the @defer block's <app-item>, regardless of the @switch/@case gap", () => {
      const rows = rendersIn(S).filter((r) => isDeepStrictEqual(r.component, item));
      expect(rows.some((r) => isDeepStrictEqual(r.props.text, { tier: "written", value: "deferred" }))).toBe(true);
    });
  });

  describe("attribute-selector", () => {
    const S = "attribute-selector";
    const iconButton = local(S, "icon-button.component.ts", "IconButtonComponent");
    const toolbar = local(S, "toolbar.component.ts", "ToolbarComponent");

    it("matches a `button[app-icon-button]` attribute selector against <button app-icon-button>", () => {
      expect(rendersIn(S)).toEqual([
        row("toolbar.component.ts:7:14", iconButton, toolbar, [imported("./icon-button.component", "IconButtonComponent")]),
      ]);
    });
  });

  describe("ng-content-projection", () => {
    const S = "ng-content-projection";
    const frame = local(S, "frame.component.ts", "FrameComponent");
    const badge = local(S, "badge.component.ts", "BadgeComponent");
    const page = local(S, "projection-page.component.ts", "ProjectionPageComponent");

    it("credits a component projected as another component's content, owned by the page that wrote both", () => {
      expect(rendersIn(S)).toEqual([
        row("projection-page.component.ts:8:14", frame, page, [imported("./frame.component", "FrameComponent")]),
        row("projection-page.component.ts:8:25", badge, page, [imported("./badge.component", "BadgeComponent")], {
          text: { tier: "written", value: "New" },
        }),
      ]);
    });
  });

  describe("unimported-tag", () => {
    const S = "unimported-tag";
    const page = local(S, "unimported-tag-page.component.ts", "UnimportedTagPageComponent");

    it("reports a hyphenated tag no component declares as a tag usage, in the web-component lane", () => {
      expect(rendersIn(S)).toEqual([row("unimported-tag-page.component.ts:5:14", tag("x-widget"), page, [])]);
    });

    // Negative/positive pair: an ordinary HTML element and Angular's own
    // built-ins never appear as occurrences; only `<x-widget>` does.
    it("does not report a plain element as a usage of anything", () => {
      expect(rendersIn(S).every((r) => (r.component as { tagName?: string }).tagName !== "div")).toBe(true);
    });
  });

  describe("tag-map", () => {
    it("attributes a tag the typings of a component file's side-effect import declare to their package", () => {
      const ngUi = { kind: "package", packageName: "@example/ng-ui" };
      expect(componentOf(tag("ex-widget"))?.attribution).toEqual({
        status: "resolved",
        target: ngUi,
        confidence: "declared",
        evidence: [
          { source: "tag-map", strength: "declared", locator: { packageName: "@example/ng-ui", version: "0.0.0-test" }, target: ngUi, disposition: "supports" },
        ],
      });
    });
  });

  describe("selector-conflict", () => {
    const S = "selector-conflict";

    it("counts no occurrence for <app-thing> when two exported, unimported components share its selector", () => {
      expect(rendersIn(S)).toEqual([]);
    });

    it("reports the ambiguity as a diagnostic naming both candidates, instead of guessing one", () => {
      const diag = out.diagnostics?.find(
        (d) => (d as { code?: string }).code === "angular-selector-ambiguous" && (d as { tagName?: string }).tagName === "app-thing",
      );
      expect(diag).toMatchObject({
        tagName: "app-thing",
        candidates: [
          "src/selector-conflict/one/thing.component.ts#ThingOneComponent",
          "src/selector-conflict/two/thing.component.ts#ThingTwoComponent",
        ],
      });
    });

    it("declares no component in this shape (its only use never resolved, so nothing renders or is rendered)", () => {
      expect(componentOf(local(S, "one/thing.component.ts", "ThingOneComponent"))).toBeUndefined();
      expect(componentOf(local(S, "two/thing.component.ts", "ThingTwoComponent"))).toBeUndefined();
    });
  });

  describe("bootstrap-root", () => {
    const S = "bootstrap-root";
    const appRoot = local(S, "app-root.component.ts", "AppRootComponent");

    it("marks bootstrapApplication(AppRootComponent)'s argument as the app's root, usage \"root\"", () => {
      expect(componentOf(appRoot)?.usage).toBe("root");
    });
  });

  describe("bootstrap-module", () => {
    const S = "bootstrap-module";
    const rootView = local(S, "root-view.component.ts", "RootViewComponent");

    it("platformBrowserDynamic().bootstrapModule(RootModule) resolves through RootModule's bootstrap: [RootViewComponent], usage \"root\"", () => {
      expect(componentOf(rootView)?.usage).toBe("root");
    });
  });

  describe("app-ts-naming", () => {
    const S = "app-ts-naming";

    it("detects a v20+-style app.ts file (class App, selector app-root2) same as any other component file", () => {
      const app = componentOf(local(S, "app.ts", "App"));
      expect(app).toBeDefined();
      expect(app?.framework).toBe("angular");
      expect(rendersIn(S)).toEqual([
        row("app-host.component.ts:7:14", local(S, "app.ts", "App"), local(S, "app-host.component.ts", "AppHostComponent"), [
          imported("./app", "App"),
        ]),
      ]);
    });
  });

  describe("imports-spread", () => {
    const S = "imports-spread";
    const card = local(S, "card.component.ts", "SpreadCardComponent");
    const spreadButton = local(S, "spread-button.component.ts", "SpreadButtonComponent");
    const page = local(S, "imports-spread-page.component.ts", "ImportsSpreadPageComponent");

    // `imports: [SpreadCardComponent, ...SHARED_UI]`: the scope is
    // SpreadCardComponent plus every member of SHARED_UI, a const array in
    // another file that holds SpreadButtonComponent.
    it("resolves both the plainly-imported component and the one only reachable through the spread", () => {
      expect(rendersIn(S)).toEqual([
        row("imports-spread-page.component.ts:11:5", card, page, [imported("./card.component", "SpreadCardComponent")]),
        row("imports-spread-page.component.ts:12:5", spreadButton, page, [imported("./spread-button.component", "SpreadButtonComponent")]),
      ]);
    });
  });

  describe("library-const-array", () => {
    const S = "library-const-array";
    const page = local(S, "page.component.ts", "LibraryConstArrayPageComponent");

    // The library modules are listed only in a decorator-free file's const
    // array, which the component spreads into `imports`.
    it("resolves a library component reached only through a const array in a file with no Angular decorator", () => {
      expect(rendersIn(S)).toEqual([
        row("page.component.ts:7:14", pkg("@example/ng-ui", "badge", "ExBadge"), page, [imported("@example/ng-ui/badge", "ExBadge")]),
      ]);
    });
  });

  describe("const-array-scope", () => {
    const S = "const-array-scope";
    const widget = local(S, "widget.component.ts", "ConstWidgetComponent");
    const widgetImport = imported("./widget.component", "ConstWidgetComponent");

    // `imports` names constants that hold the classes (a bare name, a spread,
    // a nested constant), or has an entry the scan can't read. The scope is
    // what those hold, so the same-selector decoy that no page imports never
    // makes the use ambiguous.
    it("resolves <app-const-widget> within the scope a const array of imports gives, bare or spread", () => {
      expect(rendersIn(S)).toEqual([
        row("bare-page.component.ts:7:14", widget, local(S, "bare-page.component.ts", "ConstBarePageComponent"), [widgetImport]),
        row("partial-page.component.ts:12:14", widget, local(S, "partial-page.component.ts", "ConstPartialPageComponent"), [widgetImport]),
        row("spread-page.component.ts:7:14", widget, local(S, "spread-page.component.ts", "ConstSpreadPageComponent"), [widgetImport]),
        // `appHighlight` on the same element: a directive the spread array brings in, its own use.
        row("spread-page.component.ts:7:14", local(S, "highlight.directive.ts", "HighlightDirective"), local(S, "spread-page.component.ts", "ConstSpreadPageComponent"), [
          imported("./highlight.directive", "HighlightDirective"),
        ]),
      ]);
    });

    it("reports no ambiguity for the decoy's selector", () => {
      const ambiguous = (out.diagnostics ?? []).filter((d) => (d as { code?: string }).code === "angular-selector-ambiguous");
      expect(ambiguous.filter((d) => (d as { tagName?: string }).tagName === "app-const-widget")).toEqual([]);
    });
  });

  describe("package-const-array", () => {
    const S = "package-const-array";
    const badge = pkg("@example/ng-imports", "", "ExampleBadge");
    const badgeImport = imported("@example/ng-imports", "ExampleBadge");

    // `@example/ng-imports` exports `ExampleImports`, a const array its typings
    // declare but don't spell out. The scope can't read what it holds, so it
    // is partial, not complete-and-empty: the package's own <ex-badge> is
    // still found, bare or spread, instead of being dropped as out of scope.
    it("resolves <ex-badge> when a page lists a const array the package exports, bare or spread", () => {
      expect(rendersIn(S)).toEqual([
        row("bare-page.component.ts:8:14", badge, local(S, "bare-page.component.ts", "PkgArrayBarePageComponent"), [badgeImport]),
        row("spread-page.component.ts:8:14", badge, local(S, "spread-page.component.ts", "PkgArraySpreadPageComponent"), [badgeImport]),
      ]);
    });

    it("reports no <ex-badge> as out of scope", () => {
      const outOfScope = (out.diagnostics ?? []).filter((d) => (d as { code?: string }).code === "angular-not-in-scope");
      expect(outOfScope.filter((d) => (d as { tagName?: string }).tagName === "ex-badge")).toEqual([]);
    });
  });

  describe("directives", () => {
    const S = "directives";
    const page = local(S, "page.component.ts", "DirectivesPageComponent");
    const partialPage = local(S, "partial-page.component.ts", "DirectivesPartialPageComponent");
    const field = local(S, "field.directive.ts", "FieldDirective");
    const tip = local(S, "tip.directive.ts", "TipDirective");
    const track = local(S, "track.directive.ts", "TrackDirective");
    const button = local(S, "dir-button.component.ts", "DirButtonComponent");
    const exTooltip = pkg("@example/ng-ui", "tooltip", "ExTooltip");
    const exForm = pkg("@example/ng-ui", "tooltip", "ExForm");
    const ngModel = pkg("@angular/forms", "", "NgModel");
    const written = (value: string) => ({ tier: "written", value });
    const label = (c: unknown) => (c as { exportName?: string }).exportName ?? "";
    /** Uses at one element come in the order the matcher finds them; sort them by name so the test doesn't depend on it. */
    const sorted = (rows: ReturnType<typeof rendersIn>) => [...rows].sort((a, b) => (a.at === b.at ? label(a.component).localeCompare(label(b.component)) : 0));

    // One template writes each kind of directive use: an element directive and its attribute form, an attribute
    // directive whose selector attribute is also an input, a component with two directives on it, a structural
    // directive, a library directive, `NgForm`-style selectors on a bare and a marked `<form>`, and Angular's own
    // `NgModel` with `NgControlStatus` riding along on it.
    it("counts each directive written on an element as its own use, with its inputs as props", () => {
      expect(sorted(rendersIn(S).filter((r) => r.at.startsWith("page.component.html")))).toEqual([
        row("page.component.html:1:1", field, page, [imported("./field.directive", "FieldDirective")], { label: written("Name") }),
        row("page.component.html:2:1", field, page, [imported("./field.directive", "FieldDirective")]),
        row("page.component.html:3:1", tip, page, [imported("./tip.directive", "TipDirective")], {
          appTip: { tier: "reference", ref: "message" },
          tipPosition: written("above"),
        }),
        row("page.component.html:4:1", tip, page, [imported("./tip.directive", "TipDirective")]),
        row("page.component.html:5:1", button, page, [imported("./dir-button.component", "DirButtonComponent")]),
        row("page.component.html:5:1", tip, page, [imported("./tip.directive", "TipDirective")], { appTip: written("Save") }),
        row("page.component.html:5:1", track, page, [imported("./track.directive", "TrackDirective")], {}, ["tracked"]),
        row("page.component.html:7:1", exTooltip, page, [imported("@example/ng-ui/tooltip", "ExTooltip")], {
          exTooltip: written("Hi"),
          exTooltipPosition: written("left"),
        }),
        row("page.component.html:9:1", exForm, page, [imported("@example/ng-ui/tooltip", "ExForm")]),
        row("page.component.html:10:1", ngModel, page, [imported("@angular/forms", "NgModel")], { ngModel: { tier: "reference", ref: "value" } }),
      ]);
    });

    it("declares a library directive's inputs by the names templates bind, and none for a directive with no inputs", () => {
      // Defaults from the shipped class: `position` is set in the constructor; `message` sits behind a getter and setter, so it's left unread.
      expect(componentOf(exTooltip)?.declared).toEqual({ props: { exTooltip: {}, exTooltipPosition: { default: "below" } }, hasRest: false, source: "metadata" });
      expect(componentOf(exForm)?.declared).toEqual({ props: {}, hasRest: false, source: "metadata" });
    });

    it("counts no directive a library exports only under a private ɵ name", () => {
      // `ExTooltipModule` brings `ɵExTooltipPatch` into scope, and its `[exTooltip]` selector matches line 7.
      expect(out.components.filter((c) => (c.identity as { exportName?: string }).exportName?.startsWith("ɵ"))).toEqual([]);
    });

    it("counts no structural directive, no bare <form>, and no directive that only rides along on another's input", () => {
      const lines = rendersIn(S).map((r) => r.at);
      expect(lines).not.toContain("page.component.html:6:1"); // <p *appIf>
      expect(lines).not.toContain("page.component.html:8:1"); // <form>
      expect(out.components.filter((c) => (c.identity as { exportName?: string }).exportName === "NgControlStatus")).toEqual([]);
    });

    it("with a partly read scope, counts a directive one class answers to, and neither of two that share a selector", () => {
      expect(rendersIn(S).filter((r) => r.at.startsWith("partial-page"))).toEqual([
        row("partial-page.component.ts:10:14", tip, partialPage, [imported("./tip.directive", "TipDirective")]),
      ]);
      const ambiguous = (out.diagnostics ?? []).filter((d) => (d as { code?: string }).code === "angular-selector-ambiguous");
      expect(ambiguous.filter((d) => (d as { filePath?: string }).filePath === `src/${S}/partial-page.component.ts`)).toHaveLength(1);
    });
  });

  describe("alias-import", () => {
    const S = "alias-import";
    const badge = local(S, "shared/components/alias-badge.component.ts", "AliasBadgeComponent");
    const page = local(S, "alias-page.component.ts", "AliasPageComponent");

    // The page imports the badge through a tsconfig path alias that points at a
    // barrel, as Angular apps commonly do (`@shared`). The alias must resolve
    // to the badge's own file for the template use to be in scope.
    it("resolves a component imported through a tsconfig path alias and a barrel", () => {
      expect(rendersIn(S)).toEqual([
        row("alias-page.component.ts:7:14", badge, page, [imported("@alias-shared", "AliasBadgeComponent")], {
          text: { tier: "written", value: "New" },
        }),
      ]);
    });
  });

  describe("library-components", () => {
    const S = "library-components";
    const appComponent = local(S, "app.component.ts", "AppComponent");
    const exCard = pkg("@example/ng-ui", "card", "ExCard");
    const exButton = pkg("@example/ng-ui", "", "ExButton");

    it("resolves a component declared in an installed library's subpath entry, crediting the subpath it was imported from", () => {
      expect(rendersIn(S)).toEqual([
        row(
          "app.component.html:1:1",
          exCard,
          appComponent,
          [imported("@example/ng-ui/card", "ExCard")],
          {
            elevation: { tier: "written", value: "2" },
            title: { tier: "reference", ref: "t" },
          },
          ["closed"],
        ),
        row("app.component.html:2:1", exButton, appComponent, [imported("@example/ng-ui", "ExButton")], {
          // ExButton declares no inputs of its own; `color`/`disabled` come from
          // ExButtonBase, which it `extends` (see _button-chunk.d.ts).
          color: { tier: "written", value: "primary" },
          disabled: { tier: "reference", ref: "busy" },
        }),
      ]);
    });

    it("declares the library component's inputs by their template-facing alias, the same as a repo component", () => {
      // Read from the library's typings: `cardTitle` is bound in templates as `title`, and marked required.
      // Defaults from its shipped class: `elevation = input(1)`, and `cardTitle = input.required()` sets none.
      expect(componentOf(exCard)?.declared).toEqual({ props: { elevation: { default: 1 }, title: { required: true, hasDefault: false } }, hasRest: false, source: "metadata" });
      expect(componentOf(exCard)?.framework).toBe("angular");
    });

    it("declares the inputs a library component inherits from its base class", () => {
      // Defaults from the base class in its shipped JavaScript: `color` is set in the constructor, `disabled` is a getter and setter.
      expect(componentOf(exButton)?.declared).toEqual({ props: { color: { default: "primary" }, disabled: {} }, hasRest: false, source: "metadata" });
    });
  });

  describe("monorepo-modules", () => {
    const S = "monorepo-modules";
    const headerOne = local(S, "app-one/header.component.ts", "OneHeaderComponent");
    const rootOne = local(S, "app-one/app-root.component.ts", "AppRootComponent");
    const headerTwo = local(S, "app-two/header.component.ts", "TwoHeaderComponent");
    const rootTwo = local(S, "app-two/app-root.component.ts", "AppRootComponent");

    // The bug this reproduces: two apps in a monorepo each name their root
    // module "AppModule" (Angular CLI's own default) and each declare a
    // class named "AppRootComponent" - same class names, different files.
    // Keying module scope by class name alone lets one app's "AppModule" map
    // entry overwrite the other's, so `declaringModule("AppRootComponent")`
    // answers from the wrong file: app-one's <app-header> use ends up
    // crediting app-two's header component, exactly the maintainer's "I got
    // one app's elements credited to the other's components".
    it("resolves each app's <app-header> use to that app's own header component (positive)", () => {
      const rows = rendersIn(S);
      const oneRow = rows.find((r) => r.at === "app-one/app-root.component.ts:6:14");
      const twoRow = rows.find((r) => r.at === "app-two/app-root.component.ts:6:14");
      expect(oneRow?.component).toEqual(headerOne);
      expect(oneRow?.owner).toEqual(rootOne);
      expect(twoRow?.component).toEqual(headerTwo);
      expect(twoRow?.owner).toEqual(rootTwo);
    });

    it("never credits one app's <app-header> use to the other app's header component (negative)", () => {
      const rows = rendersIn(S);
      const oneRow = rows.find((r) => r.at === "app-one/app-root.component.ts:6:14");
      const twoRow = rows.find((r) => r.at === "app-two/app-root.component.ts:6:14");
      expect(oneRow?.component).not.toEqual(headerTwo);
      expect(twoRow?.component).not.toEqual(headerOne);
    });
  });

  describe("every declared component gets a row, none it shouldn't", () => {
    it("lists every repository-declaration that renders or is rendered in this fixture", () => {
      // selector-conflict's three files are deliberately absent: an
      // unresolved use (see that describe block) counts toward nothing, so
      // nothing there renders or is rendered either.
      const declared = out.components.flatMap((c) => (c.identity.kind === "repository-declaration" ? [c.identity.filePath] : []));
      expect(declared.sort()).toEqual(
        [
          "src/app-ts-naming/app-host.component.ts",
          "src/app-ts-naming/app.ts",
          "src/attribute-selector/icon-button.component.ts",
          "src/attribute-selector/toolbar.component.ts",
          "src/bootstrap-module/root-view.component.ts",
          "src/bootstrap-root/app-root.component.ts",
          "src/control-flow/control-flow.component.ts",
          "src/control-flow/item.component.ts",
          "src/decorator-io/decorator-io-page.component.ts",
          "src/decorator-io/toggle.component.ts",
          "src/directives/dir-button.component.ts",
          "src/directives/field.directive.ts",
          "src/directives/page.component.ts",
          "src/directives/partial-page.component.ts",
          "src/directives/tip.directive.ts",
          "src/directives/track.directive.ts",
          "src/alias-import/alias-page.component.ts",
          "src/const-array-scope/bare-page.component.ts",
          "src/const-array-scope/highlight.directive.ts",
          "src/const-array-scope/partial-page.component.ts",
          "src/const-array-scope/spread-page.component.ts",
          "src/const-array-scope/widget.component.ts",
          "src/alias-import/shared/components/alias-badge.component.ts",
          "src/library-components/app.component.ts",
          "src/library-const-array/page.component.ts",
          "src/imports-spread/card.component.ts",
          "src/imports-spread/imports-spread-page.component.ts",
          "src/imports-spread/spread-button.component.ts",
          "src/inline-template/card.component.ts",
          "src/inline-template/tag.component.ts",
          "src/monorepo-modules/app-one/app-root.component.ts",
          "src/monorepo-modules/app-one/header.component.ts",
          "src/monorepo-modules/app-two/app-root.component.ts",
          "src/monorepo-modules/app-two/header.component.ts",
          "src/ng-content-projection/badge.component.ts",
          "src/ng-content-projection/frame.component.ts",
          "src/ng-content-projection/projection-page.component.ts",
          "src/ng-module-scope/panel.component.ts",
          "src/ng-module-scope/widget.component.ts",
          "src/package-const-array/bare-page.component.ts",
          "src/package-const-array/spread-page.component.ts",
          "src/signal-io/counter.component.ts",
          "src/signal-io/signal-io-page.component.ts",
          "src/standalone-import/app.component.ts",
          "src/standalone-import/button.component.ts",
          "src/tag-map/tag-map-page.component.ts",
          "src/unimported-tag/unimported-tag-page.component.ts",
        ].sort(),
      );
    });
  });
});
