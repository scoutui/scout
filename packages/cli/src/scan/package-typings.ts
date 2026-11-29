/**
 * Declared props for React components from installed packages, read from the
 * TypeScript declarations each package ships, with the `typescript` the
 * scanned repo installs.
 */
import { realpathSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import type * as TS from "typescript";
import { parseCompoundExport, type DeclaredProp, type DeclaredPropApi } from "@scoutui/scan-format";
import type { Diagnostic } from "../diagnostic.js";
import type { ComponentRow } from "../rollup.js";
import { findPackageRoot } from "../barrels/lazy-resolver.js";
import { extractReactDeclaredProps } from "../local-index/declared-props.js";
import { installedPackageDir, resolvePackageCode, resolvePackageEntry } from "./package-types.js";
import { shippedModules } from "./shipped-module.js";
import { packageOf } from "./stamp-version.js";

type TypeScript = typeof TS;

/** A package component to read from its package's typings, and the scan-file path its install is found from. */
export type PackageTypesRequest = { row: ComponentRow; fromFile: string | undefined };

/** What reading typings gives: each component's declared API by row id, and a diagnostic when some typings weren't read. */
export type PackageTypesRead = { declared: ReadonlyMap<string, DeclaredPropApi>; diagnostics: Diagnostic[] };

/** Reads the declared API of each component in `requests` from its package's typings, all at once. */
export type PackageTypesReader = (requests: readonly PackageTypesRequest[]) => Promise<PackageTypesRead>;

/** A component whose package ships typings: where they are, and what to look up in them. */
type Target = { row: ComponentRow; packageName: string; publicEntry: string; exportName: string; specifier: string; typesEntry: string; fromDir: string; fromFile: string | undefined };

/** The props a component's typings declare, with `required` from `?`, and whether it takes others. */
type TypedProps = { props: Map<string, { required: boolean }>; hasRest: boolean };

/** The `typescript` a scan reads typings with, or why there's none. */
type LoadedTypeScript = { ts: TypeScript } | { missing: true } | { unsupported: string };

const DECLARATION_FILE = /\.d\.[cm]?ts$/;

/** The TypeScript versions typings are read with, as the diagnostic names them. */
const SUPPORTED = "TypeScript 5.0 to 6.x";

/** React's attributes for every element, which aren't a component's props. */
const RESERVED = new Set(["key", "ref"]);

/**
 * The rows, with the declared API each package component still without one
 * gets from its package's typings (`read`), read from the install found from
 * its package's first use (`fromFiles`), and the diagnostics the read reports.
 */
export async function withPackageTypes(
  rows: readonly ComponentRow[],
  fromFiles: ReadonlyMap<string, string>,
  read: PackageTypesReader,
): Promise<{ rows: ComponentRow[]; diagnostics: Diagnostic[] }> {
  const { declared, diagnostics } = await read(
    rows.flatMap((row) => {
      const pkg = packageOf(row);
      return pkg === undefined || row.declared !== undefined ? [] : [{ row, fromFile: fromFiles.get(pkg) }];
    }),
  );
  return {
    rows: rows.map((row) => {
      const api = declared.get(row.id);
      return api === undefined ? row : { ...row, declared: api };
    }),
    diagnostics,
  };
}

/**
 * Loads `typescript` the way the scanned repo would, when it's 5.0 to 6.x.
 * TypeScript 7's `typescript` exports only its version from its main entry,
 * so with it installed, `@typescript/typescript6` is loaded instead when the
 * repo installs that too.
 */
export function loadTypeScript(configDir: string): LoadedTypeScript {
  const repoRequire = createRequire(join(configDir, "package.json"));
  const load = (name: string): TypeScript | null => {
    try {
      return repoRequire(name) as TypeScript;
    } catch {
      return null;
    }
  };
  const ts = load("typescript");
  if (ts === null) return { missing: true };
  if (isSupported(ts)) return { ts };
  const fallback = majorOf(ts) >= 7 ? load("@typescript/typescript6") : null;
  return fallback !== null && isSupported(fallback) ? { ts: fallback } : { unsupported: String(ts.version) };
}

const majorOf = (ts: TypeScript): number => Number.parseInt(String(ts.version), 10);

const isSupported = (ts: TypeScript): boolean => typeof ts.createProgram === "function" && majorOf(ts) >= 5 && majorOf(ts) <= 6;

/**
 * The reader for a scan whose file paths are relative to `root`, writing
 * `source: "types"`. Each request is a React package export, not a member of
 * one (`Dialog.Popup`); its typings are the declaration file its package's
 * entry gives for the export's entry, read from the install found from the
 * component's first use. All of them are read in one TypeScript program, with
 * the `typescript` installed from `configDir` (see `loadTypeScript`).
 *
 * - **Names and `required`** come from the type of the export's first
 *   parameter (a function or its call signatures, else a class's constructor),
 *   through every member of a union. A default export written `export =` is
 *   the value it names. A prop is declared when it's declared in the
 *   component's own package or in a package of the same npm scope, or for a
 *   prop a mapped type gives, when that type is; `children` is declared
 *   wherever it's declared. `required` unless it's optional, or missing, in
 *   some member.
 * - **`hasRest`** is set by a prop declared anywhere else, such as
 *   `@types/react` or TypeScript's DOM library, and by an index signature.
 *   `key` and `ref` are neither listed nor set it.
 * - **Defaults** come from the destructure that declares the prop in the
 *   package's shipped JavaScript (see `extractReactDeclaredProps`, with
 *   `bodyDestructure`), followed as for `propTypes`. A prop it doesn't name
 *   has its default unread.
 *
 * A component with no prop declared in its own package or scope gets none,
 * whatever its `children`. When some typings can't be read, because
 * `typescript` isn't installed, its version isn't supported or it fails on
 * them, those components get none and the read reports a `typings-not-read`
 * diagnostic.
 */
export function packageTypesReader(input: { configDir: string; root: string; reactMajor: (fromFile: string | undefined) => Promise<number | null> }): PackageTypesReader {
  return async (requests) => {
    const declared = new Map<string, DeclaredPropApi>();
    const targets = requests.flatMap(({ row, fromFile }) => targetOf(row, fromFile, input.root) ?? []);
    if (targets.length === 0) return { declared, diagnostics: [] };
    const loaded = loadTypeScript(input.configDir);
    if (!("ts" in loaded)) {
      const why = "missing" in loaded ? "typescript isn't installed" : `typescript ${loaded.unsupported} isn't supported`;
      return { declared, diagnostics: [typingsNotRead(targets.length, `${why}. Scout reads them with ${SUPPORTED}.`)] };
    }
    let typed: Map<string, TypedProps>;
    let failed: number;
    try {
      ({ typed, failed } = readTypedProps(loaded.ts, targets, input.root));
    } catch {
      return { declared, diagnostics: [typingsNotRead(targets.length, "TypeScript failed on them.")] };
    }
    const modules = shippedModules();
    const declaredByFile = new Map<string, Map<string, DeclaredPropApi>>();
    for (const target of targets) {
      const props = typed.get(target.row.id);
      if (props === undefined) continue;
      const pkgDir = installedPackageDir(target.fromDir, target.packageName);
      const code = pkgDir === null ? null : resolvePackageCode(pkgDir, target.publicEntry);
      const binding = code === null ? null : modules.exportedBinding(code, target.exportName);
      let shipped: DeclaredPropApi | undefined;
      if (binding !== null) {
        const reactMajor = await input.reactMajor(target.fromFile);
        const key = `${binding.file}::${reactMajor}`;
        let inFile = declaredByFile.get(key);
        if (inFile === undefined) {
          const program = modules.program(binding.file);
          inFile = program === null ? new Map() : extractReactDeclaredProps(program, { reactMajor, bodyDestructure: true });
          declaredByFile.set(key, inFile);
        }
        shipped = inFile.get(binding.local);
      }
      const declaredProps: Record<string, DeclaredProp> = {};
      for (const [name, { required }] of props.props) {
        const prop = shipped !== undefined && Object.hasOwn(shipped.props, name) ? shipped.props[name] : undefined;
        declaredProps[name] = { required, ...defaultOf(prop) };
      }
      declared.set(target.row.id, { props: declaredProps, hasRest: props.hasRest, source: "types" });
    }
    return { declared, diagnostics: failed > 0 ? [typingsNotRead(failed, "TypeScript failed on them.")] : [] };
  };
}

/** The `typings-not-read` diagnostic for `count` components, saying `why`. */
function typingsNotRead(count: number, why: string): Diagnostic {
  return {
    code: "typings-not-read",
    severity: "warning",
    filePath: "package.json",
    componentCount: count,
    detail: `The TypeScript declarations of ${count} package component${count === 1 ? "" : "s"} weren't read: ${why}`,
  };
}

/** A React package export's typings, from the install found from `fromFile`; null when it has none or is a member of an export. */
function targetOf(row: ComponentRow, fromFile: string | undefined, root: string): Target | null {
  if (row.identity.kind !== "package-export" || row.framework !== "react") return null;
  const { packageName, publicEntry, exportName } = row.identity;
  if (parseCompoundExport(exportName).isCompound) return null;
  const fromDir = fromFile !== undefined ? dirname(resolve(root, fromFile)) : root;
  const specifier = publicEntry === "" ? packageName : `${packageName}/${publicEntry}`;
  const entry = resolvePackageEntry(fromDir, specifier);
  if (entry.kind !== "found" || !DECLARATION_FILE.test(entry.entryPath)) return null;
  let typesEntry: string;
  try {
    typesEntry = realpathSync(entry.entryPath);
  } catch {
    return null;
  }
  return { row, packageName, publicEntry, exportName, specifier, typesEntry, fromDir, fromFile };
}

/** The default fields of `prop`, or none when it's absent. */
function defaultOf(prop: DeclaredProp | undefined): Pick<DeclaredProp, "default" | "hasDefault" | "defaultRef"> {
  if (prop === undefined) return {};
  const { default: value, hasDefault, defaultRef } = prop;
  return { ...(value !== undefined ? { default: value } : {}), ...(hasDefault !== undefined ? { hasDefault } : {}), ...(defaultRef !== undefined ? { defaultRef } : {}) };
}

/**
 * Each target's typed props, by row id, from one program over every target's
 * typings, and how many targets TypeScript failed on. A target whose typings
 * give it no declared prop, or that TypeScript fails on, is left out.
 */
function readTypedProps(ts: TypeScript, targets: readonly Target[], root: string): { typed: Map<string, TypedProps>; failed: number } {
  const options: TS.CompilerOptions = {
    noEmit: true,
    skipLibCheck: true,
    types: [],
    typeRoots: [],
    target: ts.ScriptTarget.ESNext,
    module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
  };
  const host = ts.createCompilerHost(options);
  host.getCurrentDirectory = () => root;
  if (ts.JSDocParsingMode !== undefined) host.jsDocParsingMode = ts.JSDocParsingMode.ParseNone;
  const program = ts.createProgram({ rootNames: [...new Set(targets.map((t) => t.typesEntry))], options, host });
  const checker = program.getTypeChecker();
  const packageByDir = new Map<string, string | null>();
  const packageOfFile = (file: string): string | null => {
    const dir = dirname(file);
    let name = packageByDir.get(dir);
    if (name === undefined) {
      name = findPackageRoot(file)?.name ?? null;
      packageByDir.set(dir, name);
    }
    return name;
  };
  const fileOf = (declaration: TS.Declaration) => declaration.getSourceFile().fileName;
  /** The files that declare the types among `parts` that have a property `name`: where a mapped type's property, which has no declaration of its own, comes from. */
  const typeFilesOf = (parts: readonly TS.Type[], name: string): string[] =>
    parts.filter((part) => checker.getPropertyOfType(part, name) !== undefined).flatMap((part) => ((part.aliasSymbol ?? part.symbol)?.declarations ?? []).map(fileOf));

  const typedProps = (target: Target): TypedProps | null => {
    const sourceFile = program.getSourceFile(target.typesEntry);
    if (sourceFile === undefined) return null;
    const moduleSymbol = checker.getSymbolAtLocation(sourceFile) ?? checker.getAmbientModules().find((m) => m.name === JSON.stringify(target.specifier));
    if (moduleSymbol === undefined) return null;
    const exported =
      checker.tryGetMemberInModuleExports(target.exportName, moduleSymbol) ??
      (target.exportName === "default" ? moduleSymbol.exports?.get(ts.escapeLeadingUnderscores("export=")) : undefined);
    if (exported === undefined) return null;
    const symbol = exported.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(exported) : exported;
    const type = checker.getTypeOfSymbolAtLocation(symbol, sourceFile);
    const calls = type.getCallSignatures();
    const signatures = calls.length > 0 ? calls : type.getConstructSignatures();
    const propsTypes = new Set<TS.Type>();
    for (const signature of signatures) {
      const first = signature.getParameters()[0];
      if (first !== undefined) propsTypes.add(checker.getTypeOfSymbolAtLocation(first, sourceFile));
    }
    const members = [...propsTypes].flatMap((t) => (t.isUnion() ? t.types : [t]));
    const isOwn = (file: string): boolean => {
      const name = packageOfFile(file);
      return name !== null && (name === target.packageName || (scopeOf(name) !== undefined && scopeOf(name) === scopeOf(target.packageName)));
    };
    const props = new Map<string, { required: boolean; count: number }>();
    let hasRest = false;
    let hasOwn = false;
    for (const member of members) {
      const apparent = checker.getApparentType(member);
      if (checker.getIndexInfosOfType(apparent).length > 0) hasRest = true;
      const parts = member.isIntersection() ? member.types : [member];
      for (const prop of checker.getPropertiesOfType(apparent)) {
        if (RESERVED.has(prop.name)) continue;
        const files = (prop.declarations ?? []).map(fileOf);
        const own = (files.length > 0 ? files : typeFilesOf(parts, prop.name)).some(isOwn);
        if (!own && prop.name !== "children") {
          hasRest = true;
          continue;
        }
        hasOwn ||= own;
        const required = (prop.flags & ts.SymbolFlags.Optional) === 0;
        const seen = props.get(prop.name);
        props.set(prop.name, { required: (seen?.required ?? true) && required, count: (seen?.count ?? 0) + 1 });
      }
    }
    if (!hasOwn) return null;
    return { props: new Map([...props].map(([name, { required, count }]) => [name, { required: required && count === members.length }])), hasRest };
  };

  const typed = new Map<string, TypedProps>();
  let failed = 0;
  for (const target of targets) {
    try {
      const props = typedProps(target);
      if (props !== null) typed.set(target.row.id, props);
    } catch {
      failed++;
    }
  }
  return { typed, failed };
}

/** A scoped package name's scope (`@radix-ui` for `@radix-ui/react-slot`), else undefined. */
const scopeOf = (packageName: string): string | undefined => (packageName.startsWith("@") ? packageName.split("/")[0] : undefined);
