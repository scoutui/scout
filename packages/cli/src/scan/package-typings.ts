/**
 * Declared props for React and Vue components from installed packages, read
 * from the TypeScript declarations each package ships, with the `typescript`
 * the scanned repo installs.
 */
import { realpathSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import type * as TS from "typescript";
import { camelize } from "@scoutui/parser-vue";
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
 * The types Vue's `PublicProps` joins, which give every Vue component the
 * same props (`key`, `ref`, `class`, `style` and the `onVnode…` hooks), and
 * whichever props an app or library adds to every component by augmenting
 * `ComponentCustomProps`.
 */
const VUE_PUBLIC_PROPS = new Set(["VNodeProps", "AllowedComponentProps", "ComponentCustomProps"]);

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
 * `source: "types"`. Each request is a React or Vue package export, not a
 * member of one (`Dialog.Popup`); its typings are the declaration file its
 * package's entry gives for the export's entry, read from the install found
 * from the component's first use. All of them are read in one TypeScript
 * program, with the `typescript` installed from `configDir` (see
 * `loadTypeScript`).
 *
 * - **The props type** of a React component is the type of the export's first
 *   parameter: a function's or its call signatures', else a class's
 *   constructor's. A Vue component's is the `$props` of the instance its
 *   constructors build, as `defineComponent` and `DefineSetupFnComponent`
 *   type it, else the first parameter of its call signatures, as a functional
 *   or generic component is typed (see `vuePropsTypes`).
 * - **Names and `required`** come from the props type, through every member
 *   of a union. A default export written `export =` is the value it names. A
 *   prop is declared when it's declared in the component's own package or in a
 *   package of the same npm scope, or for a prop a mapped type gives, when that
 *   type is. `required` unless it's optional, or missing, in some member. A Vue
 *   prop is named in camelCase, as Vue names it, so typings that declare both
 *   `strokeWidth` and `stroke-width` give one prop, `required` only when both
 *   are.
 * - **`hasRest`** is set by a prop declared anywhere else, such as
 *   `@types/react` or TypeScript's DOM library, and by an index signature.
 *   `key` and `ref` are neither listed nor set it. Nor, for a Vue component,
 *   are the props Vue gives every component (`VUE_PUBLIC_PROPS`), even when
 *   its own package augments them, unless the component's props type also
 *   declares them, or the listener props of the events it emits (`onClick` for
 *   `click`): an event isn't a prop, as with a `props` option.
 * - **Defaults** of a React component's props come from the destructure that
 *   declares the prop in the package's shipped JavaScript (see
 *   `extractReactDeclaredProps`, with `bodyDestructure`), followed as for
 *   `propTypes`. A prop it doesn't name has its default unread, as every prop
 *   of a Vue component does.
 *
 * A component with no declared prop gets none. Without `typescript`
 * installed, no component gets any. When its version isn't supported, or it
 * fails on some typings, those components get none and the read reports a
 * `typings-not-read` diagnostic.
 */
export function packageTypesReader(input: { configDir: string; root: string; reactMajor: (fromFile: string | undefined) => Promise<number | null> }): PackageTypesReader {
  return async (requests) => {
    const declared = new Map<string, DeclaredPropApi>();
    const targets = requests.flatMap(({ row, fromFile }) => targetOf(row, fromFile, input.root) ?? []);
    if (targets.length === 0) return { declared, diagnostics: [] };
    const loaded = loadTypeScript(input.configDir);
    if ("missing" in loaded) return { declared, diagnostics: [] };
    if ("unsupported" in loaded) {
      return { declared, diagnostics: [typingsNotRead(targets.length, `typescript ${loaded.unsupported} isn't supported. Scout reads them with ${SUPPORTED}.`)] };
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
      const pkgDir = target.row.framework !== "react" ? null : installedPackageDir(target.fromDir, target.packageName);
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

/** A React or Vue package export's typings, from the install found from `fromFile`; null when it has none or is a member of an export. */
function targetOf(row: ComponentRow, fromFile: string | undefined, root: string): Target | null {
  if (row.identity.kind !== "package-export" || (row.framework !== "react" && row.framework !== "vue")) return null;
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
  /** Whether `declaration` is a member of one of the types Vue's `PublicProps` joins (`VUE_PUBLIC_PROPS`). */
  const isVuePublicProp = (declaration: TS.Declaration): boolean => {
    const owner = ts.isTypeLiteralNode(declaration.parent) ? declaration.parent.parent : declaration.parent;
    return (ts.isInterfaceDeclaration(owner) || ts.isTypeAliasDeclaration(owner)) && VUE_PUBLIC_PROPS.has(owner.name.text);
  };

  /** A React component's props types: the first parameter of each of its call signatures, else of its constructors. */
  const reactPropsTypes = (type: TS.Type, at: TS.Node): Set<TS.Type> => {
    const calls = type.getCallSignatures();
    const propsTypes = new Set<TS.Type>();
    for (const signature of calls.length > 0 ? calls : type.getConstructSignatures()) {
      const first = signature.getParameters()[0];
      if (first !== undefined) propsTypes.add(checker.getTypeOfSymbolAtLocation(first, at));
    }
    return propsTypes;
  };

  /**
   * A Vue component's props types, and the listener props of the events it
   * emits. With constructors, the props types are the `$props` of the
   * instances they build, and the events are what the instances' `$emit`
   * takes. Otherwise they're the first parameter of each call signature, and
   * the events are what the `emit` of its second parameter, the setup
   * context, takes. An event's listener prop is `on` and its name capitalized,
   * as Vue's `EmitsToProps` writes it (`onUpdate:open` for `update:open`).
   */
  const vuePropsTypes = (type: TS.Type, at: TS.Node): { propsTypes: Set<TS.Type>; listeners: Set<string> } => {
    const propsTypes = new Set<TS.Type>();
    const listeners = new Set<string>();
    const addListeners = (emit: TS.Symbol | undefined) => {
      if (emit === undefined) return;
      for (const signature of checker.getApparentType(checker.getTypeOfSymbolAtLocation(emit, at)).getCallSignatures()) {
        const event = signature.getParameters()[0];
        if (event === undefined) continue;
        const names = checker.getTypeOfSymbolAtLocation(event, at);
        for (const name of names.isUnion() ? names.types : [names]) {
          if (name.isStringLiteral()) listeners.add(`on${name.value.charAt(0).toUpperCase()}${name.value.slice(1)}`);
        }
      }
    };
    for (const signature of type.getConstructSignatures()) {
      const instance = signature.getReturnType();
      const $props = checker.getPropertyOfType(instance, "$props");
      if ($props === undefined) continue;
      propsTypes.add(checker.getTypeOfSymbolAtLocation($props, at));
      addListeners(checker.getPropertyOfType(instance, "$emit"));
    }
    if (propsTypes.size > 0) return { propsTypes, listeners };
    for (const signature of type.getCallSignatures()) {
      const [props, context] = signature.getParameters();
      if (props === undefined) continue;
      propsTypes.add(checker.getTypeOfSymbolAtLocation(props, at));
      if (context !== undefined) addListeners(checker.getPropertyOfType(checker.getNonNullableType(checker.getTypeOfSymbolAtLocation(context, at)), "emit"));
    }
    return { propsTypes, listeners };
  };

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
    const vue = target.row.framework === "vue";
    const { propsTypes, listeners } = vue ? vuePropsTypes(type, sourceFile) : { propsTypes: reactPropsTypes(type, sourceFile), listeners: new Set<string>() };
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
      const parts = member.isIntersection() ? member.types : [member];
      const inMember = new Map<string, boolean>();
      for (const prop of checker.getPropertiesOfType(apparent)) {
        if (RESERVED.has(prop.name) || listeners.has(prop.name)) continue;
        const declarations = prop.declarations ?? [];
        if (vue && declarations.length > 0 && declarations.every(isVuePublicProp)) continue;
        const files = declarations.map(fileOf);
        const own = (files.length > 0 ? files : typeFilesOf(parts, prop.name)).some(isOwn);
        if (!own) {
          hasRest = true;
          continue;
        }
        const name = vue ? camelize(prop.name) : prop.name;
        inMember.set(name, (inMember.get(name) ?? true) && (prop.flags & ts.SymbolFlags.Optional) === 0);
      }
      for (const [name, required] of inMember) {
        const seen = props.get(name);
        props.set(name, { required: (seen?.required ?? true) && required, count: (seen?.count ?? 0) + 1 });
      }
    }
    if (props.size === 0) return null;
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
