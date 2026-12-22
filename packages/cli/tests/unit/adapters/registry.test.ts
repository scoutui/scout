import { describe, expect, it } from "vitest";
import type { FrameworkAdapter } from "../../../src/adapters/adapter.js";
import { ADAPTERS, IMMEDIATE_ADAPTERS, createAdapters, adapterById, adapterExtensions, adapterFor, isEntryPointPath, isScannable, parseFile, readsPackageApi } from "../../../src/adapters/registry.js";
import { isParsable, parseByExt } from "../../../src/parse-by-ext.js";

const fileRef = (path: string, source: string) => ({ graphKey: path, definitionPath: path, absPath: `/repo/${path}`, source, parsed: parseByExt(path, source) });

describe("adapter registry", () => {
  it("gives every adapter a manifest of plain data: an id, a model and dotted extensions", () => {
    for (const adapter of ADAPTERS) {
      expect(adapter.manifest.id).toMatch(/^[a-z][a-z0-9-]*$/);
      expect(["jsx", "template"]).toContain(adapter.manifest.model);
      // An adapter that parses files owns at least one extension; one that only claims another's files (Angular) owns none.
      expect(adapter.manifest.extensions.length > 0).toBe(adapter.parse !== undefined);
      for (const ext of adapter.manifest.extensions) expect(ext).toMatch(/^\.[a-z]+$/);
      // A manifest must survive a round trip through JSON, as one read from a package.json would.
      expect(JSON.parse(JSON.stringify(adapter.manifest))).toEqual(adapter.manifest);
    }
  });

  it("gives each id to one adapter only", () => {
    const ids = ADAPTERS.map((a) => a.manifest.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("has an adapter that parses every extension a manifest lists", () => {
    for (const ext of adapterExtensions()) {
      expect(ADAPTERS.some((a) => a.parse !== undefined && a.manifest.extensions.includes(ext)), ext).toBe(true);
    }
    // Script and Vue files are still parsed by the shared parser.
    for (const ext of [".tsx", ".ts", ".jsx", ".js", ".vue"]) expect(isParsable(`file${ext}`), ext).toBe(true);
  });

  it("has every optional member called by at least one adapter, so no member is speculative", () => {
    const optional: (keyof FrameworkAdapter)[] = ["parse", "collect", "prepare", "indexLibraries", "indexLocal", "isEntryPoint", "normalisePropName"];
    for (const member of optional) expect(ADAPTERS.some((a) => a[member] !== undefined), member).toBe(true);
  });

  it("hands a script file that declares an Angular component to the Angular adapter, and any other to React", () => {
    const ng = `import { Component } from "@angular/core";\n@Component({ selector: "app-x", template: "" })\nexport class X {}`;
    expect(adapterFor(fileRef("src/x.component.ts", ng), createAdapters())?.manifest.id).toBe("angular");
    // The decorator alone isn't Angular's: Stencil uses the same name.
    const stencil = `import { Component } from "@stencil/core";\n@Component({ tag: "my-x" })\nexport class X {}`;
    expect(adapterFor(fileRef("src/x.tsx", stencil), createAdapters())?.manifest.id).toBe("react");
  });

  it("gives each scan its own Angular adapter, so no state leaks between scans", () => {
    const [a] = createAdapters();
    const [b] = createAdapters();
    expect(a).not.toBe(b);
    expect(IMMEDIATE_ADAPTERS.some((x) => x.prepare !== undefined)).toBe(false);
  });

  it("hands a script file to the React adapter", () => {
    expect(adapterFor(fileRef("src/Button.tsx", "export const Button = () => <button />;"))?.manifest.id).toBe("react");
    expect(adapterFor(fileRef("src/util.js", "export const x = 1;"))?.manifest.id).toBe("react");
  });

  it("hands a Vue single-file component to the Vue adapter", () => {
    expect(adapterFor(fileRef("src/Button.vue", "<template><button /></template>"))?.manifest.id).toBe("vue");
  });

  it("gives each extension to one adapter, which parses it", () => {
    const owners = ADAPTERS.flatMap((a) => a.manifest.extensions);
    expect(new Set(owners).size).toBe(owners.length);
    expect(parseFile("src/A.tsx", "export const A = () => <div/>;").kind).toBe("babel");
    expect(parseFile("src/A.vue", "<template><div/></template>").kind).toBe("vue");
    expect(parseFile("src/A.svelte", "<div/>").kind).toBe("unsupported");
  });

  it("scans the files some adapter parses, and no others", () => {
    for (const path of ["a.tsx", "a.ts", "a.jsx", "a.js", "a.mts", "a.mjs", "a.cts", "a.cjs", "a.vue", "a.html", "a.xml"]) {
      expect(isScannable(path), path).toBe(true);
    }
    for (const path of ["a.svelte", "a.css", "a.json"]) expect(isScannable(path), path).toBe(false);
  });

  it("leaves HTML and XML outside an AEM jcr_root unparsed, so they are not scanned", () => {
    expect(parseFile("src/app/app.component.html", "<div data-sly-test></div>").kind).toBe("unsupported");
    expect(parseFile("pom.xml", "<project/>").kind).toBe("unsupported");
    expect(parseFile("ui.apps/jcr_root/apps/site/components/x/x.html", "<div></div>").kind).toBe("unsupported");
    expect(parseFile("ui.apps/jcr_root/apps/site/components/x/x.html", "<div data-sly-test></div>").kind).toBe("htl");
    expect(parseFile("ui.apps/jcr_root/apps/site/.content.xml", "<jcr:root/>").kind).toBe("aem-xml");
    expect(parseFile("ui.content/jcr_root/content/dam/site/.content.xml", "<jcr:root/>").kind).toBe("unsupported");
  });

  it("finds an adapter by a component row's framework", () => {
    expect(adapterById("vue")?.manifest.id).toBe("vue");
    expect(adapterById("angular")?.manifest.id).toBe("angular");
    expect(adapterById("svelte")).toBeUndefined();
    expect(adapterById(undefined)).toBeUndefined();
  });

  it("applies the shared package-API readers by framework", () => {
    expect(readsPackageApi("react", "prop-types")).toBe(true);
    expect(readsPackageApi("vue", "props-option")).toBe(true);
    expect(readsPackageApi("vue", "prop-types")).toBe(false);
    expect(readsPackageApi("vue", "wrapper-events")).toBe(false);
    expect(readsPackageApi("angular", "wrapper-tags")).toBe(false);
  });

  it("normalises written prop names for Vue only", () => {
    expect(adapterById("vue")?.normalisePropName?.("foo-bar")).toBe("fooBar");
    expect(adapterById("react")?.normalisePropName).toBeUndefined();
  });

  it("asks the adapters which files are framework entry points", () => {
    expect(isEntryPointPath("apps/web/app/dashboard/page.tsx")).toBe(true);
    expect(isEntryPointPath("apps/web/pages/index.tsx")).toBe(true);
    expect(isEntryPointPath("apps/web/pages/api/hello.tsx")).toBe(false);
    expect(isEntryPointPath("src/components/Button.tsx")).toBe(false);
  });

  it("returns no adapter from an empty registry", () => {
    expect(adapterFor(fileRef("src/Button.tsx", "export const a = 1;"), [])).toBeUndefined();
    expect(isEntryPointPath("pages/index.tsx", [])).toBe(false);
  });
});
