/**
 * The built-in framework adapters, in claim order: the first adapter whose
 * `claim` returns true reads the file.
 */
import { extname } from "node:path";
import type { SyntaxErrorReporter, ParsedFile } from "../parse-by-ext.js";
import type { FileRef, FrameworkAdapter, PackageApiReader } from "./adapter.js";
import { aemAdapter } from "./aem.js";
import { createAngularAdapter } from "./angular.js";
import { reactAdapter } from "./react.js";
import { vueAdapter } from "./vue.js";

/**
 * A fresh set of adapters for one scan. Angular comes before React: it claims the script files that declare
 * Angular components, and React reads every other one. AEM reads only the FileVault XML and HTL it parsed.
 */
export function createAdapters(): readonly FrameworkAdapter[] {
  return [createAngularAdapter(), reactAdapter, vueAdapter, aemAdapter];
}

/** The adapters for lookups that hold no scan state (manifests, package readers, prop names, entry points). */
export const ADAPTERS: readonly FrameworkAdapter[] = createAdapters();

/** The adapters that emit a file as soon as it is read: the bounded definition resolver's, which has no prepare phase. */
export const IMMEDIATE_ADAPTERS: readonly FrameworkAdapter[] = ADAPTERS.filter((a) => a.prepare === undefined);

/** The adapter that reads this file, or `undefined` when none claims it. */
export function adapterFor(file: FileRef, adapters: readonly FrameworkAdapter[] = ADAPTERS): FrameworkAdapter | undefined {
  return adapters.find((a) => a.claim(file));
}

/** The adapter whose manifest has this id (a component row's framework), if any. */
export function adapterById(id: string | undefined, adapters: readonly FrameworkAdapter[] = ADAPTERS): FrameworkAdapter | undefined {
  return id === undefined ? undefined : adapters.find((a) => a.manifest.id === id);
}

/** Every extension some adapter parses, from the manifests alone. */
export function adapterExtensions(adapters: readonly FrameworkAdapter[] = ADAPTERS): Set<string> {
  return new Set(adapters.flatMap((a) => a.manifest.extensions));
}

const extensionsOf = new WeakMap<readonly FrameworkAdapter[], Set<string>>();

/** Whether some adapter parses files with this path's extension. */
export function isScannable(filePath: string, adapters: readonly FrameworkAdapter[] = ADAPTERS): boolean {
  let extensions = extensionsOf.get(adapters);
  if (extensions === undefined) {
    extensions = adapterExtensions(adapters);
    extensionsOf.set(adapters, extensions);
  }
  return extensions.has(extname(filePath));
}

/** Parse a file with the adapter that owns its extension; `unsupported` when none does. */
export function parseFile(filePath: string, source: string, onSyntaxErrors?: SyntaxErrorReporter, adapters: readonly FrameworkAdapter[] = ADAPTERS): ParsedFile {
  const ext = extname(filePath);
  const owner = adapters.find((a) => a.parse !== undefined && a.manifest.extensions.includes(ext));
  return owner?.parse === undefined ? { kind: "unsupported" } : owner.parse(filePath, source, onSyntaxErrors);
}

/** Whether a shared package-API reader applies to components of this framework. */
export function readsPackageApi(framework: string | undefined, reader: PackageApiReader, adapters: readonly FrameworkAdapter[] = ADAPTERS): boolean {
  return adapterById(framework, adapters)?.manifest.packageApi?.includes(reader) === true;
}

/** Whether some adapter treats this output-root-relative path as a framework entry point. */
export function isEntryPointPath(filePath: string, adapters: readonly FrameworkAdapter[] = ADAPTERS): boolean {
  return adapters.some((a) => a.isEntryPoint?.(filePath) === true);
}
