/**
 * Where an installed package's files live: the `.d.ts` a bare import
 * specifier's entry resolves to, the `.d.ts` a relative import inside a
 * declaration file names, and the JavaScript file a package subpath or an
 * import inside the package's shipped code resolves to, found with
 * `oxc-resolver`.
 */

import { existsSync, readFileSync, realpathSync } from "node:fs";
import { dirname, isAbsolute, join, resolve } from "node:path";
import type { ResolveImport } from "@scoutui/reference-graph";
import { type NapiResolveOptions, ResolverFactory } from "oxc-resolver";

export const isRelativeSpecifier = (specifier: string): boolean => specifier.startsWith(".");

/** `./_x-chunk.js` (or `.mjs`/`.cjs`, `.ts`/`.mts`/`.cts`, or extensionless) -> its sibling `.d.ts`, trying `index.d.ts` for a directory. Null when neither exists. */
export function relativeDtsPath(fromFile: string, source: string): string | null {
  const base = resolve(dirname(fromFile), source).replace(/\.(m|c)?[jt]s$/, "");
  for (const candidate of [`${base}.d.ts`, join(base, "index.d.ts")]) {
    if (existsSync(candidate)) return candidate;
  }
  return null;
}

/**
 * `fromDir`'s installed `specifier` entry typings file, or why there isn't
 * one: `"not-installed"` and `"no-types"` are ordinary (nothing to read),
 * `"unreadable"` is a real problem a user can act on.
 */
export type EntryResolution = { kind: "found"; entryPath: string } | { kind: "not-installed" } | { kind: "no-types" } | { kind: "unreadable"; reason: string };

export function resolvePackageEntry(fromDir: string, specifier: string): EntryResolution {
  const { packageName, subpath } = parseSpecifier(specifier);
  const pkgDir = installedPackageDir(fromDir, packageName);
  if (pkgDir === null) return { kind: "not-installed" };
  return resolveEntryTypesPath(pkgDir, subpath);
}

/**
 * The JavaScript file `subpath` (`""` for the package root) resolves to in the
 * package at `pkgDir`, as a bundler finds it, by the package's own name
 * through `package.json#exports` when present, else relative to `pkgDir`
 * (the root's `module`, else its `main`, else `index`; a deeper subpath's own
 * file; a folder's `index`, each with `.js`, `.mjs` or `.cjs`). In `exports`,
 * it takes the first of the `import`, `module` and `default` conditions the
 * package lists that leads to a file, else `require` or `node`, and of a
 * fallback array, its first entry, as Node does. A subpath written without
 * its extension, as a component's `publicEntry` is, also matches an
 * `exports` key with `.js`, `.mjs` or `.cjs`. Null when there's no such file.
 */
export function resolvePackageCode(pkgDir: string, subpath: string): string | null {
  let pkg: { name?: unknown; exports?: unknown };
  try {
    pkg = JSON.parse(readFileSync(join(pkgDir, "package.json"), "utf8"));
  } catch {
    return null;
  }
  const base = pkg.exports === undefined || pkg.exports === null ? "." : typeof pkg.name === "string" ? pkg.name : null;
  if (base === null) return null;
  const spellings = subpath === "" ? [base] : ["", ...CODE_EXTENSIONS].map((ext) => `${base}/${subpath}${ext}`);
  for (const resolver of [codeResolver, lastResortCodeResolver]) {
    for (const spelling of spellings) {
      const { path } = resolver.sync(pkgDir, spelling);
      if (path !== undefined) return path;
    }
  }
  return null;
}

const CODE_EXTENSIONS = [".js", ".mjs", ".cjs"];

const CODE_RESOLVER_OPTIONS = { mainFields: ["module", "main"], extensions: CODE_EXTENSIONS, symlinks: false, nodePath: false } satisfies NapiResolveOptions;

/** Finds a package's ES module build, and a relative import's file. */
const codeResolver = new ResolverFactory({ ...CODE_RESOLVER_OPTIONS, conditionNames: ["import", "module", "default"] });

/** Finds the `require` or `node` build of a package whose `exports` lead to no ES module build. */
const lastResortCodeResolver = codeResolver.cloneWithOptions({ ...CODE_RESOLVER_OPTIONS, conditionNames: ["require", "node"] });

/** The target `package.json#exports` gives subpath `key` (`"."` or `"./…"`): a string or condition object for the package root only, else the key's entry or a matching `*` pattern. */
function exportsTarget(exports: unknown, key: string): unknown {
  if (typeof exports === "string" || Array.isArray(exports)) return key === "." ? exports : undefined;
  if (exports === null || typeof exports !== "object") return undefined;
  const exportsMap = exports as Record<string, unknown>;
  if (!Object.keys(exportsMap).some((k) => k.startsWith("."))) return key === "." ? exportsMap : undefined;
  return exportsMap[key] ?? matchExportPattern(exportsMap, key);
}

/**
 * The resolver for reading a package's shipped JavaScript: a relative or
 * absolute specifier names a file beside `from` (the file itself, with `.js`,
 * `.mjs` or `.cjs` added, or a folder's entry), and a bare specifier names
 * the package installed on `from`'s lookup path (`installedPackageDir`), then
 * a file in it (`resolvePackageCode`). Returns the file's realpath, as Node
 * runs it, or null.
 */
export const shippedModuleResolver: ResolveImport = (from, spec) => {
  let file: string | null;
  if (isRelativeSpecifier(spec) || isAbsolute(spec)) {
    file = codeResolver.sync(dirname(from), spec).path ?? null;
  } else {
    const { packageName, subpath } = parseSpecifier(spec);
    const pkgDir = installedPackageDir(dirname(from), packageName);
    file = pkgDir === null ? null : resolvePackageCode(pkgDir, subpath);
  }
  if (file === null) return null;
  try {
    return realpathSync(file);
  } catch {
    return null;
  }
};

/** The JavaScript file the bare `specifier` (`@scope/pkg/sub`) resolves to from `fromDir`, as `resolvePackageCode` finds it; null when the package isn't installed or has no such file. */
export function resolveSpecifierCode(fromDir: string, specifier: string): string | null {
  const { packageName, subpath } = parseSpecifier(specifier);
  const pkgDir = installedPackageDir(fromDir, packageName);
  return pkgDir === null ? null : resolvePackageCode(pkgDir, subpath);
}

/** A bare import specifier split into its package name (handling a `@scope/name` prefix) and subpath (`""` for the package root). */
function parseSpecifier(specifier: string): { packageName: string; subpath: string } {
  const segments = specifier.split("/");
  if (specifier.startsWith("@")) return { packageName: segments.slice(0, 2).join("/"), subpath: segments.slice(2).join("/") };
  return { packageName: segments[0] ?? specifier, subpath: segments.slice(1).join("/") };
}

/** `packageName`'s install directory, walking up from `fromDir` the way Node resolves `node_modules`. Null when it isn't installed anywhere on that path. */
export function installedPackageDir(fromDir: string, packageName: string): string | null {
  let dir = fromDir;
  while (true) {
    const candidate = join(dir, "node_modules", packageName);
    if (existsSync(join(candidate, "package.json"))) return candidate;
    const parent = dirname(dir);
    if (parent === dir) return null;
    dir = parent;
  }
}

/**
 * The typings `subpath` resolves to in the package at `pkgDir`, as TypeScript
 * finds them: through `package.json#exports` when present; otherwise the root's
 * `types` (or `typings`), else the `.d.ts` beside its `main`; and a deeper
 * subpath's own `.d.ts` beside the file it names.
 */
function resolveEntryTypesPath(pkgDir: string, subpath: string): EntryResolution {
  let pkg: { exports?: unknown; types?: unknown; typings?: unknown; main?: unknown };
  try {
    pkg = JSON.parse(readFileSync(join(pkgDir, "package.json"), "utf8"));
  } catch {
    return { kind: "unreadable", reason: "its package.json is missing or isn't valid JSON" };
  }

  const key = subpath === "" ? "." : `./${subpath}`;
  let typesRel: string | undefined;
  if (pkg.exports !== undefined && pkg.exports !== null && typeof pkg.exports === "object" && !Array.isArray(pkg.exports)) {
    const target = exportsTarget(pkg.exports, key);
    typesRel = typesFromTarget(pkgDir, target) ?? siblingTypesOf(pkgDir, codeFromTarget(pkgDir, target));
  } else if (subpath === "") {
    typesRel =
      typeof pkg.types === "string" ? pkg.types
      : typeof pkg.typings === "string" ? pkg.typings
      : siblingTypesOf(pkgDir, typeof pkg.main === "string" ? pkg.main : "index.js");
  } else {
    typesRel = siblingTypesOf(pkgDir, subpath);
  }

  // No `types` condition for this subpath at all: a plain JS library, or one
  // that simply doesn't publish typings for this entry. Ordinary, not a
  // problem to report.
  if (typesRel === undefined) return { kind: "no-types" };
  const entryPath = resolve(pkgDir, typesRel);
  if (!existsSync(entryPath)) return { kind: "unreadable", reason: `its declared types file "${typesRel}" doesn't exist` };
  return { kind: "found", entryPath };
}

/** A `"./icons/*": "./types/icons/*.d.ts"`-style pattern key of `exportsMap` matching `key`, substituted; undefined when none matches. */
function matchExportPattern(exportsMap: Record<string, unknown>, key: string): unknown {
  for (const [pattern, target] of Object.entries(exportsMap)) {
    const star = pattern.indexOf("*");
    if (star === -1) continue;
    const prefix = pattern.slice(0, star);
    const suffix = pattern.slice(star + 1);
    if (key.length >= prefix.length + suffix.length && key.startsWith(prefix) && key.endsWith(suffix)) {
      return substituteWildcard(target, key.slice(prefix.length, key.length - suffix.length));
    }
  }
  return undefined;
}

function substituteWildcard(value: unknown, wildcard: string): unknown {
  if (typeof value === "string") return value.replaceAll("*", wildcard);
  if (Array.isArray(value)) return value.map((v) => substituteWildcard(v, wildcard));
  if (value !== null && typeof value === "object" && !Array.isArray(value)) {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) out[k] = substituteWildcard(v, wildcard);
    return out;
  }
  return value;
}

/** An `exports` subpath target's condition object, as far as `typesFromTarget` reads it. */
type ExportConditions = { types?: unknown; import?: unknown; module?: unknown; require?: unknown; default?: unknown; node?: unknown };

/**
 * The `types` condition's value out of an `exports` subpath target: a string
 * target itself (no explicit `types` condition, so none), or an object's
 * `types`, else the first of `import`/`module`/`require`/`default`/`node`
 * that has one. Of a fallback array, as a target or as a `types` value, it's
 * the first whose file exists in the package at `pkgDir`.
 */
function typesFromTarget(pkgDir: string, target: unknown): string | undefined {
  if (Array.isArray(target)) return firstExisting(pkgDir, target.map((t) => typesFromTarget(pkgDir, t)));
  if (target === null || typeof target !== "object") return undefined;
  const obj = target as ExportConditions;
  const types = Array.isArray(obj.types) ? firstExisting(pkgDir, obj.types) : obj.types;
  if (typeof types === "string") return types;
  for (const condition of ["import", "module", "require", "default", "node"] as const) {
    const nested = typesFromTarget(pkgDir, obj[condition]);
    if (nested !== undefined) return nested;
  }
  return undefined;
}

/** The JavaScript file an `exports` subpath target points at: a string target itself, or the first of `import`/`module`/`require`/`default`/`node` that has one. Of a fallback array, it's the first whose file exists in the package at `pkgDir`. */
function codeFromTarget(pkgDir: string, target: unknown): string | undefined {
  if (typeof target === "string") return target;
  if (Array.isArray(target)) return firstExisting(pkgDir, target.map((t) => codeFromTarget(pkgDir, t)));
  if (target === null || typeof target !== "object") return undefined;
  const obj = target as ExportConditions;
  for (const condition of ["import", "module", "require", "default", "node"] as const) {
    const nested = codeFromTarget(pkgDir, obj[condition]);
    if (nested !== undefined) return nested;
  }
  return undefined;
}

/** The first of `paths`, relative to `pkgDir`, whose file exists. */
function firstExisting(pkgDir: string, paths: readonly unknown[]): string | undefined {
  return paths.find((path): path is string => typeof path === "string" && existsSync(resolve(pkgDir, path)));
}

const SIBLING_TYPES_EXTENSIONS: ReadonlyArray<readonly [string, string]> = [
  [".js", ".d.ts"],
  [".mjs", ".d.mts"],
  [".cjs", ".d.cts"],
];

/**
 * The `.d.ts` file next to `codeRel` (`./dist/index.js` -> `./dist/index.d.ts`)
 * when it exists, as TypeScript finds typings for an `exports` target that
 * has no `types` condition (`@ionic/angular` publishes its typings this way).
 * Any other `codeRel`, extensionless or with a dot in its name such as
 * `dist/entry.nostyle`, names `<codeRel>.d.ts` or `<codeRel>/index.d.ts`.
 * Undefined when there's no such file.
 */
function siblingTypesOf(pkgDir: string, codeRel: string | undefined): string | undefined {
  if (codeRel === undefined) return undefined;
  for (const [codeExt, typesExt] of SIBLING_TYPES_EXTENSIONS) {
    if (!codeRel.endsWith(codeExt)) continue;
    const typesRel = codeRel.slice(0, -codeExt.length) + typesExt;
    return existsSync(resolve(pkgDir, typesRel)) ? typesRel : undefined;
  }
  return [`${codeRel}.d.ts`, `${codeRel}/index.d.ts`].find((typesRel) => existsSync(resolve(pkgDir, typesRel)));
}

