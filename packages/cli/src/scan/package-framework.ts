/**
 * The framework a package component is written for, read from the manifests
 * of its package and of the repository package that uses it.
 */
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import type { Framework } from "@scoutui/scan-format";
import type { ComponentRow } from "../rollup.js";
import { installedPackageDir } from "./package-types.js";

/** Each framework, by the package a manifest depends on to name it. */
const FRAMEWORK_PACKAGES: readonly (readonly [packageName: string, framework: Framework])[] = [
  ["react", "react"],
  ["vue", "vue"],
  ["@angular/core", "angular"],
];

/**
 * The dependency fields an installed package's manifest names its framework
 * in. Its `devDependencies` aren't installed with it, so they don't count.
 */
const INSTALLED_FIELDS = ["dependencies", "peerDependencies", "optionalDependencies"] as const;

type Manifest = Partial<Record<(typeof INSTALLED_FIELDS)[number], Record<string, string>>>;

/**
 * What the manifests say about a package's framework: the one framework its
 * own installed manifest names (`package`), and the one the scanned
 * repository's manifest names for the file it's first used from (`usedIn`).
 * Each is null when its manifest names none, or more than one.
 */
export type PackageFrameworks = { package: Framework | null; usedIn: Framework | null };

/** Reads what the manifests say about `packageName`'s framework, from its first use's file (a scan-file path), or from the scan's root when there's none. */
export type PackageFrameworkReader = (packageName: string, fromFile: string | undefined) => PackageFrameworks;

/**
 * The reader for a scan whose file paths are relative to `root`. `package`
 * comes from the install Node finds from `fromFile`'s folder
 * (`installedPackageDir`). `usedIn` comes from `declaredIn`: the scanned
 * repository's root `package.json`, else that of the workspace member that
 * owns the file (`createDeclaredDependencyTest`), in any dependency field.
 */
export function packageFrameworkReader(input: {
  root: string;
  declaredIn: (fromFile: string, packageName: string) => string | null;
}): PackageFrameworkReader {
  return (packageName, fromFile) => {
    const from = fromFile !== undefined ? resolve(input.root, fromFile) : input.root;
    const dir = installedPackageDir(fromFile !== undefined ? dirname(from) : input.root, packageName);
    const manifest = dir === null ? null : readManifest(join(dir, "package.json"));
    return {
      package: manifest === null ? null : onlyFramework((name) => INSTALLED_FIELDS.some((field) => manifest[field]?.[name] !== undefined)),
      usedIn: onlyFramework((name) => input.declaredIn(from, name) !== null),
    };
  };
}

/**
 * The rows, with each package export's framework as its package's manifest
 * names it (`read`, from the install found from its package's first use,
 * `fromFiles`). When that manifest names none, or more than one, a row whose
 * use gave it React, as a use in any script file does, takes the framework
 * the repository package it's used in names, when that names one. Every
 * other row keeps the framework its use gave it.
 */
export function withPackageFrameworks(
  rows: readonly ComponentRow[],
  fromFiles: ReadonlyMap<string, string>,
  read: PackageFrameworkReader,
): ComponentRow[] {
  const byPackage = new Map<string, PackageFrameworks>();
  return rows.map((row) => {
    if (row.identity.kind !== "package-export") return row;
    const { packageName } = row.identity;
    let frameworks = byPackage.get(packageName);
    if (frameworks === undefined) {
      frameworks = read(packageName, fromFiles.get(packageName));
      byPackage.set(packageName, frameworks);
    }
    const framework = frameworks.package ?? (row.framework === "react" ? frameworks.usedIn : null) ?? row.framework;
    return framework === row.framework ? row : { ...row, framework };
  });
}

/** The one framework `declares` is true of, else null. */
function onlyFramework(declares: (packageName: string) => boolean): Framework | null {
  const [only, ...others] = FRAMEWORK_PACKAGES.filter(([packageName]) => declares(packageName));
  return only !== undefined && others.length === 0 ? only[1] : null;
}

/** The manifest at `path`, or null when it can't be read. */
function readManifest(path: string): Manifest | null {
  try {
    return JSON.parse(readFileSync(path, "utf8")) as Manifest;
  } catch {
    return null;
  }
}
