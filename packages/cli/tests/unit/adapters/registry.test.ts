import { describe, expect, it } from "vitest";
import type { FrameworkAdapter } from "../../../src/adapters/adapter.js";
import { ADAPTERS, adapterExtensions, adapterFor, isEntryPointPath } from "../../../src/adapters/registry.js";
import { isParsable, parseByExt } from "../../../src/parse-by-ext.js";

const fileRef = (path: string, source: string) => ({ graphKey: path, definitionPath: path, source, parsed: parseByExt(path, source) });

describe("adapter registry", () => {
  it("gives every adapter a manifest of plain data: an id, a model and dotted extensions", () => {
    for (const adapter of ADAPTERS) {
      expect(adapter.manifest.id).toMatch(/^[a-z][a-z0-9-]*$/);
      expect(["jsx", "template"]).toContain(adapter.manifest.model);
      expect(adapter.manifest.extensions.length).toBeGreaterThan(0);
      for (const ext of adapter.manifest.extensions) expect(ext).toMatch(/^\.[a-z]+$/);
      // A manifest must survive a round trip through JSON, as one read from a package.json would.
      expect(JSON.parse(JSON.stringify(adapter.manifest))).toEqual(adapter.manifest);
    }
  });

  it("gives each id to one adapter only", () => {
    const ids = ADAPTERS.map((a) => a.manifest.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("reads only extensions the parser can parse", () => {
    for (const ext of adapterExtensions()) expect(isParsable(`file${ext}`)).toBe(true);
  });

  it("has every optional member called by at least one adapter, so no member is speculative", () => {
    const optional: (keyof FrameworkAdapter)[] = ["indexLocal", "isEntryPoint"];
    for (const member of optional) expect(ADAPTERS.some((a) => a[member] !== undefined), member).toBe(true);
  });

  it("hands a script file to the React adapter", () => {
    expect(adapterFor(fileRef("src/Button.tsx", "export const Button = () => <button />;"))?.manifest.id).toBe("react");
    expect(adapterFor(fileRef("src/util.js", "export const x = 1;"))?.manifest.id).toBe("react");
  });

  it("leaves a Vue single-file component to the Vue path", () => {
    expect(adapterFor(fileRef("src/Button.vue", "<template><button /></template>"))).toBeUndefined();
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
