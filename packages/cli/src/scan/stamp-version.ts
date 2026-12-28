import { readFile } from "node:fs/promises";
import { join, dirname, resolve } from "node:path";
import { resolvedOccurrences, type Component, type Occurrence } from "@scoutui/scan-format";
import { installedPackageDir } from "./package-types.js";

/** The package a component comes from: its own, or its tag's attributed package. */
export function packageOf(c: Pick<Component, "identity" | "attribution">): string | undefined {
  if (c.identity.kind === "package-export") return c.identity.packageName;
  if (c.attribution?.status === "resolved" && c.attribution.target.kind === "package") {
    return c.attribution.target.packageName;
  }
  return undefined;
}

/** Reads a package's installed `version`, from the folder of `fromFile` (a scan-file path), or from the scan's root when there's none. */
export type PackageVersionReader = (packageName: string, fromFile: string | undefined) => Promise<string | null>;

/**
 * The installed-version reader: Node-style module resolution from the folder
 * of `fromFile` under `root`, else from `root`. `root` is the root the scan
 * file's paths are relative to. Starting inside the sub-app that uses the
 * package handles monorepos that install dependencies per app
 * (`apps/web/node_modules/`) rather than at the workspace root.
 */
export function installedVersionReader(root: string): PackageVersionReader {
  return (packageName, fromFile) =>
    resolvePackageVersion(fromFile !== undefined ? dirname(resolve(root, fromFile)) : root, packageName);
}

/**
 * The components with the installed `version` of the package each comes
 * from (a package export's package, or a tag's attributed package). The
 * version is read from where the package's first use that finds its install
 * is (`firstUseFiles`, with file paths relative to `root`), once per package
 * (`readVersion`). A tag whose package isn't installed on that file's lookup
 * path takes the version its manifest evidence records. Repository
 * declarations and tags attributed to no package keep `version: null`.
 */
export async function withInstalledVersions(
  components: readonly Component[],
  occurrences: readonly Occurrence[],
  readVersion: PackageVersionReader,
  root: string,
): Promise<Component[]> {
  const fromFileByPackage = firstUseFiles(components, occurrences, root);
  const packages = new Set(components.flatMap((c) => packageOf(c) ?? []));

  const versionByPackage = new Map<string, string | null>();
  await Promise.all(
    [...packages].map(async (name) => {
      versionByPackage.set(name, await readVersion(name, fromFileByPackage.get(name)));
    }),
  );

  return components.map((c) => {
    const pkg = packageOf(c);
    return { ...c, version: pkg ? (versionByPackage.get(pkg) ?? manifestVersion(c, pkg)) : null };
  });
}

/**
 * Each package's first use that finds its install: package name → the file
 * of the first resolved occurrence of a component from it (`packageOf`)
 * whose folder, under `root`, has the package on its lookup path
 * (`installedPackageDir`). When none does, it's the first use's file. A
 * package with no occurrence has no entry, and is read from the scan's root.
 */
export function firstUseFiles(
  components: readonly Pick<Component, "id" | "identity" | "attribution">[],
  occurrences: readonly Occurrence[],
  root: string,
): Map<string, string> {
  const pkgByComponentId = new Map<string, string>();
  for (const c of components) {
    const pkg = packageOf(c);
    if (pkg) pkgByComponentId.set(c.id, pkg);
  }
  const firstFileByPackage = new Map<string, string>();
  const fromFileByPackage = new Map<string, string>();
  const installedFrom = new Map<string, boolean>();
  for (const o of resolvedOccurrences(occurrences)) {
    const pkg = pkgByComponentId.get(o.resolution.componentId);
    if (!pkg || fromFileByPackage.has(pkg)) continue;
    if (!firstFileByPackage.has(pkg)) firstFileByPackage.set(pkg, o.filePath);
    const dir = dirname(resolve(root, o.filePath));
    const key = `${dir}\0${pkg}`;
    let found = installedFrom.get(key);
    if (found === undefined) {
      found = installedPackageDir(dir, pkg) !== null;
      installedFrom.set(key, found);
    }
    if (found) fromFileByPackage.set(pkg, o.filePath);
  }
  for (const [pkg, file] of firstFileByPackage) {
    if (!fromFileByPackage.has(pkg)) fromFileByPackage.set(pkg, file);
  }
  return fromFileByPackage;
}

/** The version a tag's Custom Elements Manifest or tag map evidence records for `packageName`, or null. */
function manifestVersion(c: Component, packageName: string): string | null {
  for (const e of c.attribution?.evidence ?? []) {
    if ((e.source === "cem" || e.source === "tag-map") && "packageName" in e.locator && e.locator.packageName === packageName && e.locator.version !== null) {
      return e.locator.version;
    }
  }
  return null;
}

/**
 * The `version` in the `package.json` of `packageName`'s install, found from
 * `startDir` (`installedPackageDir`). Null when it isn't installed on that
 * path, or its `package.json` can't be read.
 */
async function resolvePackageVersion(startDir: string, packageName: string): Promise<string | null> {
  const dir = installedPackageDir(startDir, packageName);
  if (dir === null) return null;
  try {
    const pkg = JSON.parse(await readFile(join(dir, "package.json"), "utf8")) as { version?: string };
    return pkg.version ?? null;
  } catch {
    return null;
  }
}

/** A version's leading major number (`19.0.0-rc.1` → 19), or `null` for none,
 *  an unreadable one, or `0.0.0-…` (React's experimental and canary builds). */
export function majorVersion(version: string | null): number | null {
  const match = version === null ? null : /^\s*v?(\d+)\./.exec(version);
  const major = match ? Number(match[1]) : 0;
  return major > 0 ? major : null;
}
