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
import type { ComponentRow } from "../rollup.js";
import { findPackageRoot } from "../barrels/lazy-resolver.js";
import { extractReactDeclaredProps } from "../local-index/declared-props.js";
import { installedPackageDir, resolvePackageCode, resolvePackageEntry } from "./package-types.js";
import { shippedModules } from "./shipped-module.js";

type TypeScript = typeof TS;

/** A package component to read from its package's typings, and the scan-file path its install is found from. */
export type PackageTypesRequest = { row: ComponentRow; fromFile: string | undefined };

/** Reads the declared API of each component in `requests` from its package's typings, all at once; keyed by row id. */
export type PackageTypesReader = (requests: readonly PackageTypesRequest[]) => Promise<ReadonlyMap<string, DeclaredPropApi>>;

/** A component whose package ships typings: where they are, and what to look up in them. */
type Target = { row: ComponentRow; packageName: string; publicEntry: string; exportName: string; specifier: string; typesEntry: string; fromDir: string; fromFile: string | undefined };

/** The props a component's typings declare in its own package, with `required` from `?`, and whether it takes others. */
type TypedProps = { props: Map<string, { required: boolean }>; hasRest: boolean };

const DECLARATION_FILE = /\.d\.[cm]?ts$/;

/** Loads `typescript` the way the scanned repo would, or null when it isn't installed there or can't build a program. */
export function loadTypeScript(configDir: string): TypeScript | null {
  try {
    const ts = createRequire(join(configDir, "package.json"))("typescript") as TypeScript;
    return typeof ts.createProgram === "function" ? ts : null;
  } catch {
    return null;
  }
}

/**
 * The reader for a scan whose file paths are relative to `root`, writing
 * `source: "types"`. Each request is a React package export, not a member of
 * one (`Dialog.Popup`); its typings are the declaration file its package's
 * entry gives for the export's entry, read from the install found from the
 * component's first use. All of them are read in one TypeScript program, with
 * the `typescript` installed from `configDir`; with none installed, or when
 * TypeScript fails, nothing is read.
 *
 * - **Names and `required`** come from the type of the export's first
 *   parameter (a function or its call signatures, else a class's constructor),
 *   through every member of a union. A prop declared in the component's own
 *   package, or in a package of the same npm scope, is declared; `required`
 *   unless it's optional in every member that has it.
 * - **`hasRest`** is set by a prop declared anywhere else, such as
 *   `@types/react` or TypeScript's DOM library, or whose declaration can't be
 *   found, and by an index signature.
 * - **Defaults** come from the destructure that declares the prop in the
 *   package's shipped JavaScript (see `extractReactDeclaredProps`, with
 *   `bodyDestructure`), followed as for `propTypes`. A prop it doesn't name
 *   has its default unread.
 *
 * A component with no declared prop gets none.
 */
export function packageTypesReader(input: { configDir: string; root: string; reactMajor: (fromFile: string | undefined) => Promise<number | null> }): PackageTypesReader {
  return async (requests) => {
    const found = new Map<string, DeclaredPropApi>();
    const targets = requests.flatMap(({ row, fromFile }) => targetOf(row, fromFile, input.root) ?? []);
    if (targets.length === 0) return found;
    const ts = loadTypeScript(input.configDir);
    if (ts === null) return found;
    let typed: Map<string, TypedProps>;
    try {
      typed = readTypedProps(ts, targets, input.root);
    } catch {
      return found;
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
        let declared = declaredByFile.get(key);
        if (declared === undefined) {
          const program = modules.program(binding.file);
          declared = program === null ? new Map() : extractReactDeclaredProps(program, { reactMajor, bodyDestructure: true });
          declaredByFile.set(key, declared);
        }
        shipped = declared.get(binding.local);
      }
      const declaredProps: Record<string, DeclaredProp> = {};
      for (const [name, { required }] of props.props) {
        const prop = shipped !== undefined && Object.hasOwn(shipped.props, name) ? shipped.props[name] : undefined;
        declaredProps[name] = { required, ...defaultOf(prop) };
      }
      found.set(target.row.id, { props: declaredProps, hasRest: props.hasRest, source: "types" });
    }
    return found;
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

/** Each target's typed props, by row id, from one program over every target's typings. A target whose props can't be read is left out. */
function readTypedProps(ts: TypeScript, targets: readonly Target[], root: string): Map<string, TypedProps> {
  const options: TS.CompilerOptions = {
    noEmit: true,
    skipLibCheck: true,
    types: [],
    typeRoots: [],
    target: ts.ScriptTarget.ESNext,
    module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Bundler ?? ts.ModuleResolutionKind.NodeJs,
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

  const typed = new Map<string, TypedProps>();
  for (const target of targets) {
    const sourceFile = program.getSourceFile(target.typesEntry);
    if (sourceFile === undefined) continue;
    const moduleSymbol = checker.getSymbolAtLocation(sourceFile) ?? checker.getAmbientModules().find((m) => m.name === JSON.stringify(target.specifier));
    const exported = moduleSymbol === undefined ? undefined : checker.tryGetMemberInModuleExports(target.exportName, moduleSymbol);
    if (exported === undefined) continue;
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
    for (const member of members) {
      const apparent = checker.getApparentType(member);
      if (checker.getIndexInfosOfType(apparent).length > 0) hasRest = true;
      for (const prop of checker.getPropertiesOfType(apparent)) {
        const files = (prop.declarations ?? []).map((d) => d.getSourceFile().fileName);
        if (!files.some(isOwn)) {
          hasRest = true;
          continue;
        }
        const required = (prop.flags & ts.SymbolFlags.Optional) === 0;
        const seen = props.get(prop.name);
        props.set(prop.name, { required: (seen?.required ?? true) && required, count: (seen?.count ?? 0) + 1 });
      }
    }
    if (props.size === 0) continue;
    typed.set(target.row.id, {
      props: new Map([...props].map(([name, { required, count }]) => [name, { required: required && count === members.length }])),
      hasRest,
    });
  }
  return typed;
}

/** A scoped package name's scope (`@radix-ui` for `@radix-ui/react-slot`), else undefined. */
const scopeOf = (packageName: string): string | undefined => (packageName.startsWith("@") ? packageName.split("/")[0] : undefined);
