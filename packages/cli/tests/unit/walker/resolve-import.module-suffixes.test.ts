// React Native's platform files: tsconfig `moduleSuffixes` make `./Button` resolve to `Button.ios.tsx`
// before `Button.tsx`, the way `tsc` does. Without them, nothing changes.
import { mkdtempSync, mkdirSync, writeFileSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createImportResolver } from "../../../src/walker/resolve-import.js";
import { loadTsconfigChain } from "../../../src/walker/tsconfig-loader.js";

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

  it("ignores a moduleSuffixes value that isn't a list of strings", () => {
    expect(loadTsconfigChain(tsconfig({ moduleSuffixes: ".ios" })).moduleSuffixes).toBeUndefined();
    expect(loadTsconfigChain(tsconfig({ moduleSuffixes: [] })).moduleSuffixes).toBeUndefined();
  });
});
