import { describe, expect, it } from "vitest";
import { createGraphBuilder, dialectProfile, isTemplateFile, MODULE_SCOPE, resolve } from "../../src/index.js";

// A dialect the engine has never heard of: a framework adapter registers its
// profile with the builder, and the engine needs no change.
describe("a dialect registered by an adapter", () => {
  const usage = (symbol: string) => ({
    ref: { symbol, scope: MODULE_SCOPE, memberChain: [], loc: { line: 3, column: 5 } },
    loc: { line: 3, column: 5 },
    props: [],
  });

  it("names its components after the dialect", () => {
    const gb = createGraphBuilder({ moduleResolver: () => null, dialects: { svelte: { model: "template", templateOwner: "default-export" } } });
    const fb = gb.beginFile("Page.svelte", "svelte");
    fb.addImport({ specifier: "svelte-ui", imported: "Button", local: "Button", loc: { line: 1, column: 1 } });
    fb.addJsxUsage(usage("Button"));
    const { occurrences } = resolve(gb.build());
    expect(occurrences[0]?.rawComponentId).toMatchObject({ kind: "svelte-component", export: "Button", source: { type: "external", package: "svelte-ui" } });
  });

  it("is a template dialect when its profile says so, and owns a local use unconditionally", () => {
    const gb = createGraphBuilder({ moduleResolver: () => null, dialects: { astro: { model: "template", templateOwner: "every-declaration" } } });
    const fb = gb.beginFile("Card.astro", "astro");
    fb.addDeclaration({ symbol: "Local", value: { kind: "Function", returns: [{ kind: "JSX" }] }, loc: { line: 1, column: 1 }, isExported: false });
    fb.addJsxUsage(usage("Local"));
    const graph = gb.build();
    expect(isTemplateFile(graph.files.get("Card.astro")!)).toBe(true);
    const { occurrences } = resolve(graph);
    expect(occurrences).toHaveLength(1);
    expect(occurrences[0]?.rawComponentId).toMatchObject({ kind: "astro-component", export: "Local", source: { type: "local", filePath: "Card.astro" } });
  });

  it("is judged exactly like React when its profile is the JSX model", () => {
    // `Plain` doesn't return JSX, so only being rendered as a tag makes it a component.
    const scan = (dialect: string) => {
      const gb = createGraphBuilder({ moduleResolver: () => null, dialects: { solid: { model: "jsx" } } });
      const fb = gb.beginFile("App.tsx", dialect);
      fb.addImport({ specifier: "ui-kit", imported: "Button", local: "Button", loc: { line: 1, column: 1 } });
      fb.addDeclaration({ symbol: "Card", value: { kind: "Function", returns: [{ kind: "JSX" }] }, loc: { line: 2, column: 1 }, isExported: true, exportedAs: "Card" });
      fb.addDeclaration({ symbol: "Plain", value: { kind: "Function", returns: [{ kind: "Str", value: "text" }] }, loc: { line: 3, column: 1 }, isExported: false });
      fb.addJsxUsage(usage("Card"));
      fb.addJsxUsage({ ...usage("Plain"), loc: { line: 4, column: 5 } });
      fb.addJsxUsage({ ...usage("Button"), loc: { line: 5, column: 5 } });
      const { occurrences, registry } = resolve(gb.build());
      return { occurrences, roster: registry.localEntries() };
    };
    const solid = scan("solid");
    expect(solid.roster.map((entry) => [entry.symbol, entry.kind])).toEqual([["Card", "solid-component"], ["Plain", "solid-component"]]);
    expect(solid.occurrences).toHaveLength(3);
    expect(JSON.stringify(solid).replaceAll("solid-component", "react-component")).toBe(JSON.stringify(scan("react")));
  });

  it("keeps the built-in profiles, and treats an unregistered dialect as a template", () => {
    expect(dialectProfile("react").model).toBe("jsx");
    expect(dialectProfile("vue")).toEqual({ model: "template", templateOwner: "default-export" });
    expect(dialectProfile("angular")).toEqual({ model: "template", templateOwner: "every-declaration" });
    expect(dialectProfile("unknown").model).toBe("template");
    // A registered profile wins over a built-in one.
    expect(dialectProfile("react", { react: { model: "template" } }).model).toBe("template");
  });
});
