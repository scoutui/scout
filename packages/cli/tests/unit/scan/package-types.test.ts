import { afterEach, describe, expect, it } from "vitest";
import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { resolvePackageCode, shippedModuleResolver } from "../../../src/scan/package-types.js";

const dirs: string[] = [];

afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

/** Writes `files` into a fresh `node_modules/<name>` folder, with `pkgJson` as its `package.json`, and returns that folder. */
function installPackage(name: string, pkgJson: Record<string, unknown>, files: Record<string, string>): string {
  const root = mkdtempSync(join(tmpdir(), "cc-package-types-"));
  dirs.push(root);
  const pkgDir = join(root, "node_modules", name);
  for (const [path, content] of Object.entries({ "package.json": JSON.stringify({ name, ...pkgJson }), ...files })) {
    mkdirSync(dirname(join(pkgDir, path)), { recursive: true });
    writeFileSync(join(pkgDir, path), content);
  }
  return pkgDir;
}

describe("resolvePackageCode", () => {
  it.each([
    {
      title: "a folder subpath of a package without `exports` resolves to the folder's `index.mjs`",
      pkgJson: { module: "es/index.mjs" },
      files: { "es/index.mjs": "", "es/card/index.mjs": "" },
      subpath: "es/card",
      expected: "es/card/index.mjs",
    },
    {
      title: "a pattern export's fallback array resolves to its first entry",
      pkgJson: { exports: { "./dist/*": { import: ["./dist/*.js", "./dist/*/index.js"] } } },
      files: { "dist/button/index.js": "" },
      subpath: "dist/button/index",
      expected: "dist/button/index.js",
    },
    {
      title: "`default` wins over a `require` listed before it",
      pkgJson: { exports: { ".": { require: "./index.cjs", default: "./index.mjs" } } },
      files: { "index.cjs": "", "index.mjs": "" },
      subpath: "",
      expected: "index.mjs",
    },
    {
      title: "of `import`, `module` and `default`, the one the package lists first wins",
      pkgJson: { exports: { ".": { module: "./dist/index.esm.js", import: "./dist/index.cjs.mjs", default: "./dist/index.cjs.js" } } },
      files: { "dist/index.esm.js": "", "dist/index.cjs.mjs": "", "dist/index.cjs.js": "" },
      subpath: "",
      expected: "dist/index.esm.js",
    },
    {
      title: "`require` is the last resort when nothing else leads to a file",
      pkgJson: { exports: { ".": { require: "./index.cjs" } } },
      files: { "index.cjs": "" },
      subpath: "",
      expected: "index.cjs",
    },
    {
      title: "a subpath written without its extension matches an `exports` key with `.js`",
      pkgJson: { exports: { "./button.js": "./dist/button.js" } },
      files: { "dist/button.js": "" },
      subpath: "button",
      expected: "dist/button.js",
    },
  ])("$title", ({ pkgJson, files, subpath, expected }) => {
    const pkgDir = installPackage("@example/kit", pkgJson, files);

    expect(resolvePackageCode(pkgDir, subpath)).toBe(join(pkgDir, expected));
  });

  it("gives the file under the folder it's given, not under the folder a symlink points to", () => {
    const target = installPackage("@example/kit", { exports: { ".": { import: "./index.mjs" } } }, { "index.mjs": "" });
    const linked = join(dirname(dirname(dirname(target))), "linked");
    symlinkSync(target, linked);

    expect(resolvePackageCode(linked, "")).toBe(join(linked, "index.mjs"));
  });
});

describe("shippedModuleResolver", () => {
  it("resolves a relative import of a folder to the realpath of its `index.mjs`", () => {
    const pkgDir = installPackage("@example/kit", { module: "es/index.mjs" }, { "es/index.mjs": "", "es/card/index.mjs": "" });

    expect(shippedModuleResolver(join(pkgDir, "es/index.mjs"), "./card")).toBe(realpathSync(join(pkgDir, "es/card/index.mjs")));
  });
});
