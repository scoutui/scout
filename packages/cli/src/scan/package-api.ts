/**
 * Declared props for components from installed packages, read from what the
 * package ships, at the install the version stamp reads.
 */
import { realpath } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import type { ObjectExpression } from "@oxc-project/types";
import { canonicalTagName } from "@scoutui/reference-graph";
import { parseCompoundExport, type DeclaredPropApi } from "@scoutui/scan-format";
import type { ComponentRow } from "../rollup.js";
import { findPackageRoot } from "../barrels/lazy-resolver.js";
import { staticKeyName } from "../local-index/declared-props.js";
import { readInstalledCem, type CemIndex, type CemIndexEntry, type CemJson } from "./cem-index.js";
import { findCustomElement, manifestApi, type ManifestApi } from "./manifest-props.js";
import { installedPackageDir, resolvePackageCode } from "./package-types.js";
import { shippedModules, wrapperTag } from "./shipped-module.js";
import { packageOf } from "./stamp-version.js";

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
 */
export function packageApiReader(input: { cemIndex: CemIndex; root: string }): PackageApiReader {
  const { cemIndex, root } = input;
  const modules = shippedModules();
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
  const elementApi = async (dir: string, tagName: string): Promise<ManifestApi | null> => {
    const manifest = await manifestAt(dir);
    const element = manifest === null ? null : findCustomElement(manifest, tagName);
    return manifest === null || element === null ? null : manifestApi(manifest, element);
  };

  const tagApi = async (tagName: string, pkg: string, fromDir: string): Promise<PackageApi | null> => {
    const claim = cemIndex.byTag.get(canonicalTagName(tagName))?.find((c) => c.packageName === pkg);
    if (claim === undefined) return null;
    const api = await elementApi(installedPackageDir(fromDir, pkg) ?? claim.dir, tagName);
    return api === null ? null : { declared: { ...api.declared, source: "manifest" }, attributeOf: api.attributeOf };
  };

  const wrapperApi = async (row: ComponentRow, fromDir: string): Promise<PackageApi | null> => {
    if (row.identity.kind !== "package-export" || (row.framework !== "react" && row.framework !== "vue")) return null;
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
    const api = await elementApi(dir, wrapper.tagName);
    if (api === null) return null;
    const declared: DeclaredPropApi = { ...api.declared, source: "manifest" };
    return { declared: row.framework === "react" ? withEvents(declared, wrapper.options) : declared };
  };

  return async (row, fromFile) => {
    const fromDir = fromFile !== undefined ? dirname(resolve(root, fromFile)) : root;
    if (row.identity.kind === "tag") {
      const { attribution } = row;
      if (attribution?.status !== "resolved" || attribution.target.kind !== "package") return null;
      return tagApi(row.identity.tagName, attribution.target.packageName, fromDir);
    }
    return wrapperApi(row, fromDir);
  };
}

/** The claim a wrapper links to: its own package's, else the only one. */
function claimFor(claims: readonly CemIndexEntry[], ownPackage: string | undefined): CemIndexEntry | undefined {
  return claims.find((c) => c.packageName === ownPackage) ?? (claims.length === 1 ? claims[0] : undefined);
}

/**
 * `declared` with each key of the wrapper's `events` object added as a prop
 * with no default fields. Events the scan can't list, such as a spread or an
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
    else if (!Object.hasOwn(props, name)) props[name] = {};
  }
  return { ...declared, props, hasRest };
}
