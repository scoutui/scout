/**
 * Declared props for components from installed packages, read from what the
 * package ships, at the install the version stamp reads.
 */
import { realpathSync } from "node:fs";
import { realpath } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import type { ObjectExpression } from "@oxc-project/types";
import { canonicalTagName } from "@scoutui/reference-graph";
import { parseCompoundExport, type DeclaredPropApi } from "@scoutui/scan-format";
import type { CemModule } from "./cem-index.js";
import type { ComponentRow } from "../rollup.js";
import { findPackageRoot } from "../barrels/lazy-resolver.js";
import { extractReactDeclaredProps, staticKeyName } from "../local-index/declared-props.js";
import { readInstalledCem, type CemIndex, type CemIndexEntry, type CemJson } from "./cem-index.js";
import { findCustomElement, manifestApi, modulePathOf, type ManifestApi, type ManifestElement } from "./manifest-props.js";
import { installedPackageDir, resolvePackageCode } from "./package-types.js";
import { readShippedClass, shippedDefaultOf, type ShippedClass } from "./shipped-defaults.js";
import { isClassNode, shippedModules, wrapperTag, type ShippedModules, type ShippedValue } from "./shipped-module.js";
import { readShippedPropsOption } from "./shipped-props-option.js";
import { packageOf } from "./stamp-version.js";
import { readsPackageApi } from "../adapters/registry.js";

/** A package component's declared API, and for a tag each attribute whose name differs from the prop it sets, attribute → prop. */
export type PackageApi = { declared: DeclaredPropApi; attributeOf?: ReadonlyMap<string, string> };

/** Reads a package component's declared API from the install found from `fromFile` (a scan-file path), or from the scan's root when there's none; null when nothing it ships declares one. */
export type PackageApiReader = (row: ComponentRow, fromFile: string | undefined) => Promise<PackageApi | null>;

/**
 * The rows, with the declared API of each package component that has none
 * yet (`read`), read from the install found from its package's first use
 * (`fromFiles`, as `firstUseFiles` gives them).
 */
export async function withPackageApis(
  rows: readonly ComponentRow[],
  fromFiles: ReadonlyMap<string, string>,
  read: PackageApiReader,
): Promise<ComponentRow[]> {
  return Promise.all(
    rows.map(async (row) => {
      const pkg = packageOf(row);
      if (pkg === undefined || row.declared !== undefined) return row;
      const api = await read(row, fromFiles.get(pkg));
      if (api === null) return row;
      return { ...row, declared: api.declared, ...(api.attributeOf !== undefined ? { attributeOf: api.attributeOf } : {}) };
    }),
  );
}

/**
 * The reader for a scan whose file paths are relative to `root`. Today it
 * reads the Custom Elements Manifest, and writes `source: "manifest"`:
 *
 * - **A tag** attributed to a package gets the declaration that package's
 *   manifest gives it. The manifest is read from the install Node finds
 *   from the tag's first use, else from the install that gave the CEM index
 *   its claim. A tag attributed to anything else gets none.
 * - **A React or Vue package export** gets the declaration of the custom
 *   element it wraps. The export's value must be a call whose first argument
 *   names a tag (`wrapperTag`), and a manifest must claim that tag: the
 *   wrapper's own package when it does, else the only package that does. A
 *   React wrapper's `events` keys are declared props too.
 *
 * A manifest prop whose default is left unread is then read from the
 * element's shipped class (`withShippedClass`): for a wrapper, the class
 * its `elementClass` names; for a tag, the export of the package's main entry
 * that the manifest names for the element. A field that class sets with a Lit
 * query decorator isn't a prop.
 *
 * A React or Vue package export that wraps no element gets the declaration
 * of a Vue component's `props` option, `source: "propsOption"`, when the
 * value its package's ES module build exports is such a component
 * (`readShippedPropsOption`). The row's framework isn't decisive: a Vue
 * component the scan first meets in a script file's `h()` call is a React row.
 *
 * A React package export that wraps no element gets the declaration its
 * shipped JavaScript gives it, `source: "propTypes"`, when the component sets
 * `propTypes` (see `extractReactDeclaredProps`). The export is followed from
 * the package's entry, through ES module re-exports and imports, to the file
 * that declares it; a CommonJS build isn't followed. `reactMajor`
 * gives React's installed major version from a scan-file path, which decides
 * whether a function component's `defaultProps` applies.
 */
export function packageApiReader(input: { cemIndex: CemIndex; root: string; reactMajor: (fromFile: string | undefined) => Promise<number | null> }): PackageApiReader {
  const { cemIndex, root } = input;
  const modules = shippedModules();
  const declaredByFile = new Map<string, Map<string, DeclaredPropApi>>();
  const read = new Map<string, Promise<CemJson | null>>();
  const manifestAt = async (dir: string): Promise<CemJson | null> => {
    const real = await realpath(dir).catch(() => null);
    if (real === null) return null;
    const indexed = cemIndex.manifests.get(real);
    if (indexed !== undefined) return indexed;
    let found = read.get(real);
    if (found === undefined) {
      found = readInstalledCem(real);
      read.set(real, found);
    }
    return found;
  };
  const elementApi = async (dir: string, tagName: string, elementClass?: ShippedValue | null): Promise<ManifestApi | null> => {
    const manifest = await manifestAt(dir);
    const element = manifest === null ? null : findCustomElement(manifest, tagName);
    const api = manifest === null || element === null ? null : manifestApi(manifest, element);
    if (manifest === null || element === null || api === null) return null;
    if (Object.values(api.declared.props).every(statesDefault)) return api;
    const cls = elementClass === undefined ? exportedClass(modules, dir, manifest, element) : elementClass !== null && isClassNode(elementClass.node) ? elementClass : null;
    const shipped = cls === null ? null : readShippedClass(modules, cls);
    return shipped === null ? api : { ...api, declared: withShippedClass(api.declared, shipped) };
  };

  const tagApi = async (tagName: string, pkg: string, fromDir: string): Promise<PackageApi | null> => {
    const claim = cemIndex.byTag.get(canonicalTagName(tagName))?.find((c) => c.packageName === pkg);
    if (claim === undefined) return null;
    const api = await elementApi(installedPackageDir(fromDir, pkg) ?? claim.dir, tagName);
    return api === null ? null : { declared: { ...api.declared, source: "manifest" }, attributeOf: api.attributeOf };
  };

  const wrapperApi = async (row: ComponentRow, fromDir: string): Promise<PackageApi | null> => {
    if (row.identity.kind !== "package-export" || !readsPackageApi(row.framework, "wrapper-tags")) return null;
    const { packageName, publicEntry, exportName } = row.identity;
    if (cemIndex.byTag.size === 0 || parseCompoundExport(exportName).isCompound) return null;
    const pkgDir = installedPackageDir(fromDir, packageName);
    const entry = pkgDir === null ? null : resolvePackageCode(pkgDir, publicEntry);
    const value = entry === null ? null : modules.exportedValue(entry, exportName);
    const wrapper = value === null ? null : wrapperTag(modules, value);
    if (value === null || wrapper === null) return null;
    const own = findPackageRoot(value.file);
    const claim = claimFor(cemIndex.byTag.get(canonicalTagName(wrapper.tagName)) ?? [], own?.name);
    if (claim === undefined) return null;
    const dir = claim.packageName === own?.name ? own.dir : (installedPackageDir(dirname(value.file), claim.packageName) ?? claim.dir);
    const elementClass = wrapper.options === null ? null : optionValue(modules, value.file, wrapper.options, "elementClass");
    const api = await elementApi(dir, wrapper.tagName, elementClass);
    if (api === null) return null;
    const declared: DeclaredPropApi = { ...api.declared, source: "manifest" };
    return { declared: readsPackageApi(row.framework, "wrapper-events") ? withEvents(declared, wrapper.options) : declared };
  };

  const propsOptionApi = (row: ComponentRow, fromDir: string): PackageApi | null => {
    if (row.identity.kind !== "package-export" || !readsPackageApi(row.framework, "props-option")) return null;
    const { packageName, publicEntry, exportName } = row.identity;
    if (parseCompoundExport(exportName).isCompound) return null;
    const pkgDir = installedPackageDir(fromDir, packageName);
    const entry = pkgDir === null ? null : resolvePackageCode(pkgDir, publicEntry);
    const value = entry === null ? null : modules.exportedValue(entry, exportName);
    const declared = value === null ? null : readShippedPropsOption(modules, value);
    return declared === null ? null : { declared: { ...declared, source: "propsOption" } };
  };

  const propTypesApi = async (row: ComponentRow, fromDir: string, fromFile: string | undefined): Promise<PackageApi | null> => {
    if (row.identity.kind !== "package-export" || !readsPackageApi(row.framework, "prop-types")) return null;
    const { packageName, publicEntry, exportName } = row.identity;
    if (parseCompoundExport(exportName).isCompound) return null;
    const pkgDir = installedPackageDir(fromDir, packageName);
    const entry = pkgDir === null ? null : resolvePackageCode(pkgDir, publicEntry);
    const binding = entry === null ? null : modules.exportedBinding(entry, exportName);
    if (binding === null) return null;
    const reactMajor = await input.reactMajor(fromFile);
    const key = `${binding.file}::${reactMajor}`;
    let declared = declaredByFile.get(key);
    if (declared === undefined) {
      const program = modules.program(binding.file);
      declared = program === null ? new Map() : extractReactDeclaredProps(program, { reactMajor, onlyWithPropTypes: true });
      declaredByFile.set(key, declared);
    }
    const api = declared.get(binding.local);
    return api === undefined ? null : { declared: { ...api, source: "propTypes" } };
  };

  return async (row, fromFile) => {
    const fromDir = fromFile !== undefined ? dirname(resolve(root, fromFile)) : root;
    if (row.identity.kind === "tag") {
      const { attribution } = row;
      if (attribution?.status !== "resolved" || attribution.target.kind !== "package") return null;
      return tagApi(row.identity.tagName, attribution.target.packageName, fromDir);
    }
    return (await wrapperApi(row, fromDir)) ?? propsOptionApi(row, fromDir) ?? propTypesApi(row, fromDir, fromFile);
  };
}

/** Whether a declared prop states its default, read as a value or as none. */
const statesDefault = (prop: DeclaredPropApi["props"][string]): boolean => prop.default !== undefined || prop.hasDefault !== undefined;

/**
 * `declared` without the fields its element's shipped class sets with a Lit
 * query decorator, and with each prop whose default is unread filled from
 * that class: the default the class sets; else `hasDefault: false` when the
 * whole chain was read, the prop isn't an accessor anywhere in it and nothing
 * assigns it; else still unread.
 */
function withShippedClass(declared: DeclaredPropApi, shipped: ShippedClass): DeclaredPropApi {
  const props: DeclaredPropApi["props"] = {};
  for (const [name, prop] of Object.entries(declared.props)) {
    if (shipped.queries.has(name)) continue;
    const state = statesDefault(prop) ? undefined : shippedDefaultOf(shipped, name);
    props[name] = state === undefined ? prop : { ...prop, ...state };
  }
  return { ...declared, props };
}

/**
 * The class the package installed at `dir` exports for `element` from its
 * main entry, under a name one of the manifest's `js` exports gives the
 * element's declaration; null when none leads to a class.
 */
function exportedClass(modules: ShippedModules, dir: string, manifest: CemJson, element: ManifestElement): ShippedValue | null {
  let entry: string | null;
  try {
    entry = resolvePackageCode(realpathSync(dir), "");
  } catch {
    entry = null;
  }
  if (entry === null) return null;
  for (const mod of (Array.isArray(manifest.modules) ? manifest.modules : []) as CemModule[]) {
    for (const exported of Array.isArray(mod.exports) ? mod.exports : []) {
      const { kind, name, declaration } = (exported ?? {}) as { kind?: unknown; name?: unknown; declaration?: { name?: unknown; module?: unknown } };
      if (kind !== "js" || typeof name !== "string" || declaration === undefined || declaration.name !== element.decl.name) continue;
      if (typeof declaration.module === "string" && modulePathOf(declaration.module) !== element.modulePath) continue;
      const value = modules.exportedValue(entry, name);
      if (value !== null && isClassNode(value.node)) return value;
    }
  }
  return null;
}

/** The value an options object's `key` property holds, followed through the bindings of `file`. */
function optionValue(modules: ShippedModules, file: string, options: ObjectExpression, key: string): ShippedValue | null {
  const property = options.properties.find((p) => p.type === "Property" && staticKeyName(p) === key);
  if (property?.type !== "Property") return null;
  return property.value.type === "Identifier" ? modules.bindingValue(file, property.value.name) : { file, node: property.value };
}

/** The claim a wrapper links to: its own package's, else the only one. */
function claimFor(claims: readonly CemIndexEntry[], ownPackage: string | undefined): CemIndexEntry | undefined {
  return claims.find((c) => c.packageName === ownPackage) ?? (claims.length === 1 ? claims[0] : undefined);
}

/**
 * `declared` with each key of the wrapper's `events` object added as a prop
 * with no default. Events the scan can't list, such as a spread or an
 * `events` that isn't an object literal, set `hasRest`.
 */
function withEvents(declared: DeclaredPropApi, options: ObjectExpression | null): DeclaredPropApi {
  const events = options?.properties.find((p) => p.type === "Property" && staticKeyName(p) === "events");
  if (events?.type !== "Property") return declared;
  if (events.value.type !== "ObjectExpression") return { ...declared, hasRest: true };
  const props = { ...declared.props };
  let hasRest = declared.hasRest;
  for (const p of events.value.properties) {
    const name = p.type === "Property" ? staticKeyName(p) : undefined;
    if (name === undefined) hasRest = true;
    else if (!Object.hasOwn(props, name)) props[name] = { hasDefault: false };
  }
  return { ...declared, props, hasRest };
}
