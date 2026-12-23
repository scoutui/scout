// React Native's platform files: tsconfig `moduleSuffixes` make `./Button` resolve to `Button.ios.tsx`
// before `Button.tsx`, the way `tsc` does. Without them, nothing changes.
import { mkdtempSync, mkdirSync, writeFileSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createImportResolver } from "../../../src/walker/resolve-import.js";
import { buildPackageAliasLayers } from "../../../src/walker/package-alias-layers.js";
import { loadTsconfigChain } from "../../../src/walker/tsconfig-loader.js";
import { buildWorkspaceGraph } from "../../../src/workspace/build-graph.js";

let root: string;
beforeEach(() => {
  root = realpathSync(mkdtempSync(join(tmpdir(), "cc-resolve-suffixes-")));
  mkdirSync(join(root, "src/Button"), { recursive: true });
  mkdirSync(join(root, "src/Card"), { recursive: true });
  for (const f of ["src/Button.tsx", "src/Button.ios.tsx", "src/Button.android.tsx", "src/Picker.native.tsx", "src/Card/index.tsx", "src/Card/index.android.tsx", "src/App.tsx"]) {
    writeFileSync(join(root, f), "");
  }
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

const tsconfig = (compilerOptions: Record<string, unknown>, name = "tsconfig.json", extra: Record<string, unknown> = {}) => {
  writeFileSync(join(root, name), JSON.stringify({ ...extra, compilerOptions }));
  return join(root, name);
};
const from = () => join(root, "src/App.tsx");

describe("createImportResolver: tsconfig moduleSuffixes", () => {
  it("resolves a relative import to the first platform file in suffix order", () => {
    const resolve = createImportResolver({ repoRoot: root, tsconfigPath: tsconfig({ moduleSuffixes: [".ios", ".native", ""] }) });
    expect(resolve(from(), "./Button")).toBe(join(root, "src/Button.ios.tsx"));
    expect(resolve(from(), "./Picker")).toBe(join(root, "src/Picker.native.tsx"));
  });

  it("picks the other platform's file under the other platform's suffixes", () => {
    const resolve = createImportResolver({ repoRoot: root, tsconfigPath: tsconfig({ moduleSuffixes: [".android", ".native", ""] }) });
    expect(resolve(from(), "./Button")).toBe(join(root, "src/Button.android.tsx"));
    expect(resolve(from(), "./Card")).toBe(join(root, "src/Card/index.android.tsx"));
  });

  it("falls back to the plain file when no platform file exists", () => {
    const resolve = createImportResolver({ repoRoot: root, tsconfigPath: tsconfig({ moduleSuffixes: [".web", ""] }) });
    expect(resolve(from(), "./Button")).toBe(join(root, "src/Button.tsx"));
    expect(resolve(from(), "./Card")).toBe(join(root, "src/Card/index.tsx"));
  });

  it("applies the suffixes through path aliases too", () => {
    const resolve = createImportResolver({ repoRoot: root, tsconfigPath: tsconfig({ moduleSuffixes: [".ios", ""], paths: { "#/*": ["./src/*"] } }) });
    expect(resolve(from(), "#/Button")).toBe(join(root, "src/Button.ios.tsx"));
  });

  it("lets the scan's own moduleSuffixes override the tsconfig's", () => {
    const resolve = createImportResolver({ repoRoot: root, tsconfigPath: tsconfig({ moduleSuffixes: [".ios", ""] }), moduleSuffixes: [".android", ""] });
    expect(resolve(from(), "./Button")).toBe(join(root, "src/Button.android.tsx"));
    // With no tsconfig at all, as an Expo app without moduleSuffixes in its tsconfig.
    expect(createImportResolver({ repoRoot: root, moduleSuffixes: [".ios", ".native", ""] })(from(), "./Picker")).toBe(join(root, "src/Picker.native.tsx"));
  });

  it("finds platform files written in JavaScript, which Node's own resolution would pass over", () => {
    mkdirSync(join(root, "src/Sheet"), { recursive: true });
    for (const f of ["src/Menu.js", "src/Menu.ios.js", "src/Sheet/index.js", "src/Sheet/index.ios.js", "src/Plain.js"]) writeFileSync(join(root, f), "");
    const resolve = createImportResolver({ repoRoot: root, moduleSuffixes: [".ios", ".native", ""] });
    expect(resolve(from(), "./Menu")).toBe(join(root, "src/Menu.ios.js"));
    expect(resolve(from(), "./Sheet")).toBe(join(root, "src/Sheet/index.ios.js"));
    // An import that spells the extension takes the platform file too, as `tsc` does.
    expect(resolve(from(), "./Menu.js")).toBe(join(root, "src/Menu.ios.js"));
    expect(resolve(from(), "./Plain")).toBe(join(root, "src/Plain.js"));
    // Without suffixes, Node's resolution stands.
    expect(createImportResolver({ repoRoot: root })(from(), "./Menu")).toBe(join(root, "src/Menu.js"));
  });

  it("uses a workspace member's own moduleSuffixes for its files, and the root's elsewhere", () => {
    for (const dir of ["apps/mobile/src", "apps/web/src"]) mkdirSync(join(root, dir), { recursive: true });
    for (const app of ["mobile", "web"]) {
      for (const f of ["src/Tile.tsx", "src/Tile.ios.tsx", "src/App.tsx"]) writeFileSync(join(root, "apps", app, f), "");
      writeFileSync(join(root, "apps", app, "package.json"), JSON.stringify({ name: app }));
    }
    writeFileSync(join(root, "apps/mobile/tsconfig.json"), JSON.stringify({ compilerOptions: { moduleSuffixes: [".ios", ""] } }));
    writeFileSync(join(root, "apps/web/tsconfig.json"), JSON.stringify({ compilerOptions: {} }));
    writeFileSync(join(root, "package.json"), JSON.stringify({ name: "root", workspaces: ["apps/*"] }));
    const graph = buildWorkspaceGraph(root, "example-repo");
    const resolve = createImportResolver({ repoRoot: root, packageAliasLayers: buildPackageAliasLayers(graph).layers });
    expect(resolve(join(root, "apps/mobile/src/App.tsx"), "./Tile")).toBe(join(root, "apps/mobile/src/Tile.ios.tsx"));
    expect(resolve(join(root, "apps/web/src/App.tsx"), "./Tile")).toBe(join(root, "apps/web/src/Tile.tsx"));
    // The scan's own setting still overrides every tsconfig.
    const forced = createImportResolver({ repoRoot: root, packageAliasLayers: buildPackageAliasLayers(graph).layers, moduleSuffixes: [""] });
    expect(forced(join(root, "apps/mobile/src/App.tsx"), "./Tile")).toBe(join(root, "apps/mobile/src/Tile.tsx"));
  });

  it("changes nothing without moduleSuffixes: the plain file, as before", () => {
    const resolve = createImportResolver({ repoRoot: root, tsconfigPath: tsconfig({}) });
    expect(resolve(from(), "./Button")).toBe(join(root, "src/Button.tsx"));
    expect(resolve(from(), "./Picker")).toBeNull();
    expect(createImportResolver({ repoRoot: root })(from(), "./Button")).toBe(join(root, "src/Button.tsx"));
  });

  it("inherits moduleSuffixes through extends, and a child's own list wins", () => {
    tsconfig({ moduleSuffixes: [".ios", ""] }, "tsconfig.base.json");
    const child = tsconfig({}, "tsconfig.json", { extends: "./tsconfig.base.json" });
    expect(loadTsconfigChain(child).moduleSuffixes).toEqual([".ios", ""]);
    const own = tsconfig({ moduleSuffixes: [".android", ""] }, "tsconfig.android.json", { extends: "./tsconfig.base.json" });
    expect(loadTsconfigChain(own).moduleSuffixes).toEqual([".android", ""]);
  });

  it("ignores a moduleSuffixes value that isn't a list of strings, and reads an empty list as no suffixes", () => {
    expect(loadTsconfigChain(tsconfig({ moduleSuffixes: ".ios" })).moduleSuffixes).toBeUndefined();
    expect(loadTsconfigChain(tsconfig({ moduleSuffixes: [] })).moduleSuffixes).toEqual([""]);
    // So a child can switch its parent's suffixes off.
    tsconfig({ moduleSuffixes: [".ios", ""] }, "tsconfig.base.json");
    expect(loadTsconfigChain(tsconfig({ moduleSuffixes: [] }, "tsconfig.web.json", { extends: "./tsconfig.base.json" })).moduleSuffixes).toEqual([""]);
  });
});
