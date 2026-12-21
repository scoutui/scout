import { existsSync, readFileSync, statSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, isAbsolute, join, relative, resolve as pathResolve } from "node:path";
import { posixPath } from "@scoutui/reference-graph";
import { parse as parseJsonc, type ParseError } from "jsonc-parser";

/** Compiled alias record consumed by `createImportResolver`. */
export type AliasEntry = {
  /** Anchored regex matching the specifier; capture group 1 is the wildcard expansion. */
  pattern: RegExp;
  /** Substitution targets in declaration order. `*` is replaced with the captured wildcard. */
  targets: string[];
  /** Absolute directory anchoring `targets` (the effective baseUrl of the file that declared `paths`). */
  base: string;
};

export type LoadTsconfigChainResult = {
  entries: AliasEntry[];
  /** Absolute effective `baseUrl` directory of the chain; undefined when no file in it sets `baseUrl`. */
  baseUrlDir: string | undefined;
  /**
   * `compilerOptions.moduleSuffixes` of the chain (React Native's `[".ios", ".android", ".native", ""]`):
   * suffixes tried before each extension, in order, the way `tsc` does. Undefined when no file in it sets them.
   */
  moduleSuffixes: string[] | undefined;
  warnings: string[];
};

type ParsedTsconfig = {
  compilerOptions?: {
    baseUrl?: string;
    paths?: Record<string, string[]>;
    moduleSuffixes?: unknown;
  };
  extends?: string | string[];
  files?: string[];
  include?: string[];
  references?: Array<{ path: string }>;
};

const REGEX_META = /[.+?^${}()|[\]\\]/g;

/**
 * Load a tsconfig and its `extends` chain, returning a flat list of alias
 * entries and the effective `baseUrl` directory, ready for
 * `createImportResolver`. Non-fatal failures (missing files, JSONC errors,
 * cycles) go to `warnings` rather than being thrown.
 *
 * Inheritance semantics match TypeScript:
 *   - `extends` is a string or an array of strings; arrays apply in order,
 *     later overrides earlier.
 *   - `compilerOptions.paths` is replaced, not merged. If the child defines
 *     `paths`, the child wins entirely; otherwise the parent's flows through.
 *   - `compilerOptions.baseUrl` is replaced too, anchored to the file that
 *     defines it.
 *   - Each `AliasEntry.base` pins to the effective baseUrl of the file that
 *     contributed its `paths` (so the resolver doesn't need to know which
 *     file produced which entry).
 *
 * A solution-style tsconfig (`files: []`, no `include`, and `references`)
 * compiles nothing itself, so its aliases are those of the projects it
 * references, in reference order, then its own and its `extends` chain's:
 * the first to declare a pattern wins it, and the first to set `baseUrl`
 * sets `baseUrlDir`. A referenced project that doesn't exist, such as a
 * framework's generated tsconfig before its codegen has run, contributes
 * nothing.
 *
 * Warnings name files relative to `root` when it's given and holds them.
 */
export function loadTsconfigChain(absPath: string, root?: string): LoadTsconfigChainResult {
  const warnings: string[] = [];
  const show = (path: string) => shownPath(path, root);
  const entries: AliasEntry[] = [];
  const declared = new Set<string>();
  let baseUrlDir: string | undefined;
  let moduleSuffixes: string[] | undefined;
  for (const project of solutionProjects(absPath)) {
    const merged = loadChainInner(project, undefined, new Set<string>(), warnings, show);
    if (!merged) continue;
    baseUrlDir ??= merged.baseUrlDir;
    moduleSuffixes ??= merged.moduleSuffixes;
    for (const [pattern, targets] of Object.entries(merged.paths ?? {})) {
      if (declared.has(pattern)) continue;
      declared.add(pattern);
      entries.push({
        pattern: compileAliasPattern(pattern),
        targets,
        base: merged.baseDir,
      });
    }
  }
  return { entries, baseUrlDir, moduleSuffixes, warnings };
}

/** The existing projects a solution-style tsconfig references, then the tsconfig itself; or just the tsconfig. */
function solutionProjects(absPath: string): string[] {
  const parsed = readAndParse(absPath, undefined, [], (path) => path);
  if (parsed?.files?.length !== 0 || parsed.include !== undefined || !parsed.references?.length) return [absPath];
  const references = parsed.references.map((ref) => referencedTsconfig(absPath, ref.path)).filter((path) => existsSync(path));
  return [...references, absPath];
}

/** A reference names a tsconfig file, or a directory holding `tsconfig.json`. */
function referencedTsconfig(fromAbs: string, refPath: string): string {
  const target = pathResolve(dirname(fromAbs), refPath);
  return existsSync(target) && statSync(target).isDirectory() ? join(target, "tsconfig.json") : target;
}

type MergedPaths = {
  paths: Record<string, string[]> | undefined;
  /** Directory used to anchor `paths` when constructing AliasEntry.base. */
  baseDir: string;
  /** Directory of the nearest `baseUrl` in the chain; undefined when none sets it. */
  baseUrlDir: string | undefined;
  /** The nearest `moduleSuffixes` in the chain; undefined when none sets them. */
  moduleSuffixes: string[] | undefined;
};

/** `path` relative to `root`, with `/` separators, when `root` holds it; otherwise `path`. */
function shownPath(path: string, root: string | undefined): string {
  if (root === undefined) return path;
  const rel = relative(root, path);
  return rel === "" || rel.startsWith("..") || isAbsolute(rel) ? path : posixPath(rel);
}

/** The merged paths of `absPath` and its `extends` chain. `from` is the tsconfig that extends `absPath`, if any. */
function loadChainInner(
  absPath: string,
  from: string | undefined,
  seen: Set<string>,
  warnings: string[],
  show: (path: string) => string,
): MergedPaths | null {
  seen.add(absPath);

  const parsed = readAndParse(absPath, from, warnings, show);
  if (!parsed) return null;

  // Resolve parents first, then apply this file's overrides on top.
  let inherited: MergedPaths | null = null;
  if (parsed.extends) {
    const parents = Array.isArray(parsed.extends) ? parsed.extends : [parsed.extends];
    for (const ext of parents) {
      const parentAbs = resolveExtends(absPath, ext, warnings, show);
      if (!parentAbs) continue;
      if (seen.has(parentAbs)) {
        warnings.push(
          `${show(absPath)} extends ${show(parentAbs)}, which loops back to it, so path aliases past it aren't followed. Fix "extends" in ${show(absPath)} and scan again.`,
        );
        continue;
      }
      const parentResult = loadChainInner(parentAbs, absPath, seen, warnings, show);
      if (!parentResult) continue;
      inherited = mergeOverride(inherited, parentResult);
    }
  }

  const ownBaseDir = effectiveBaseDir(absPath, parsed);
  const own: MergedPaths = {
    paths: parsed.compilerOptions?.paths,
    baseDir: ownBaseDir,
    baseUrlDir: parsed.compilerOptions?.baseUrl ? ownBaseDir : undefined,
    moduleSuffixes: suffixList(parsed.compilerOptions?.moduleSuffixes),
  };
  return mergeOverride(inherited, own);
}

function readAndParse(
  absPath: string,
  from: string | undefined,
  warnings: string[],
  show: (path: string) => string,
): ParsedTsconfig | null {
  let raw: string;
  try {
    raw = readFileSync(absPath, "utf8");
  } catch (err) {
    const code = (err as NodeJS.ErrnoException).code;
    warnings.push(
      code !== "ENOENT"
        ? `Couldn't read ${show(absPath)}, so its path aliases aren't followed. Check that it's a readable file and scan again.`
        : from !== undefined
          ? `${show(from)} points to ${show(absPath)}, which doesn't exist, so its path aliases aren't followed. ${posixPath(absPath).includes("/.nuxt/") ? "Fix the path, or for Nuxt run npx nuxt prepare, and scan again." : "Fix the path and scan again."}`
          : `${show(absPath)} doesn't exist, so its path aliases aren't followed. Check "tsconfigPath" in scout.config.json and scan again.`,
    );
    return null;
  }
  const errors: ParseError[] = [];
  const parsed = parseJsonc(raw, errors, {
    allowTrailingComma: true,
    disallowComments: false,
  });
  if (errors.length > 0) {
    warnings.push(`${show(absPath)} has JSON syntax errors, so some of its path aliases may be missing. Fix them and scan again.`);
    if (parsed === undefined) return null;
  }
  if (parsed === null || typeof parsed !== "object") {
    warnings.push(`${show(absPath)} isn't a JSON object, so its path aliases aren't followed. Fix it and scan again.`);
    return null;
  }
  return parsed as ParsedTsconfig;
}

function resolveExtends(
  fromAbs: string,
  spec: string,
  warnings: string[],
  show: (path: string) => string,
): string | null {
  // Relative paths resolve from the importing file's directory. Bare specs
  // (e.g. "@tsconfig/node20/tsconfig.json") go through Node module resolution
  // anchored at the same location.
  const fromDir = dirname(fromAbs);
  if (spec.startsWith(".") || isAbsolute(spec)) {
    const candidate = isAbsolute(spec) ? spec : pathResolve(fromDir, spec);
    // TS conventions: if the path ends without .json, try appending it.
    const withExt = candidate.endsWith(".json") ? candidate : `${candidate}.json`;
    return withExt;
  }
  try {
    const req = createRequire(fromAbs);
    return req.resolve(spec);
  } catch (err) {
    warnings.push(`${show(fromAbs)} extends "${spec}", which isn't installed, so its path aliases aren't followed. Install your dependencies and scan again.`);
    return null;
  }
}

function effectiveBaseDir(absPath: string, parsed: ParsedTsconfig): string {
  const fileDir = dirname(absPath);
  const baseUrl = parsed.compilerOptions?.baseUrl;
  if (!baseUrl) return fileDir;
  return pathResolve(fileDir, baseUrl);
}

function mergeOverride(parent: MergedPaths | null, child: MergedPaths): MergedPaths {
  // TS replace semantics: if child has paths, child wins entirely; otherwise
  // parent's paths flow through. Each MergedPaths carries the baseDir tied to
  // the *paths* it owns. `baseUrlDir` is replaced independently: the child's
  // own `baseUrl` wins, otherwise the parent's flows through.
  const baseUrlDir = child.baseUrlDir ?? parent?.baseUrlDir;
  // `moduleSuffixes` is replaced the same way: the child's own wins.
  const moduleSuffixes = child.moduleSuffixes ?? parent?.moduleSuffixes;
  if (child.paths) return { ...child, baseUrlDir, moduleSuffixes };
  if (parent?.paths) return { ...parent, baseUrlDir, moduleSuffixes };
  return { ...child, baseUrlDir, moduleSuffixes };
}

/** A `moduleSuffixes` value as a list of strings, or undefined when it isn't one (or is empty). */
function suffixList(value: unknown): string[] | undefined {
  if (!Array.isArray(value) || value.length === 0 || !value.every((v) => typeof v === "string")) return undefined;
  return value as string[];
}

/** Compile a TS-paths-style alias pattern into an anchored RegExp. The single
 *  `*` wildcard becomes capture group 1, available for substitution into the
 *  target. Shared between tsconfig-derived and config-derived alias entries. */
export function compileAliasPattern(pattern: string): RegExp {
  return new RegExp(`^${pattern.replace(REGEX_META, "\\$&").replace(/\*/g, "(.*)")}$`);
}
