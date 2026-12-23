/** The built-in framework adapters, in the order they're asked to claim a file. */
import { extname } from "node:path";
import type { SyntaxErrorReporter, ParsedFile } from "../parse-by-ext.js";
import type { FileRef, FrameworkAdapter, PackageApiReader } from "./adapter.js";
import { reactAdapter } from "./react.js";
import { vueAdapter } from "./vue.js";

export const ADAPTERS: readonly FrameworkAdapter[] = [reactAdapter, vueAdapter];

export function adapterFor(file: FileRef, adapters: readonly FrameworkAdapter[] = ADAPTERS): FrameworkAdapter | undefined {
  return adapters.find((a) => a.claim(file));
}

/** The adapter for a component row's framework. */
export function adapterById(id: string | undefined, adapters: readonly FrameworkAdapter[] = ADAPTERS): FrameworkAdapter | undefined {
  return id === undefined ? undefined : adapters.find((a) => a.manifest.id === id);
}

type Parse = FrameworkAdapter["parse"];
const parsersOf = new WeakMap<readonly FrameworkAdapter[], Map<string, Parse>>();

/** Each extension's parser: the first adapter's that lists it. */
function parsersByExtension(adapters: readonly FrameworkAdapter[]): Map<string, Parse> {
  let parsers = parsersOf.get(adapters);
  if (parsers === undefined) {
    parsers = new Map();
    for (const adapter of adapters) {
      for (const ext of adapter.manifest.extensions) if (!parsers.has(ext)) parsers.set(ext, adapter.parse);
    }
    parsersOf.set(adapters, parsers);
  }
  return parsers;
}

export function isScannable(filePath: string, adapters: readonly FrameworkAdapter[] = ADAPTERS): boolean {
  return parsersByExtension(adapters).has(extname(filePath));
}

/** `unsupported` for an extension no adapter parses. */
export function parseFile(filePath: string, source: string, onSyntaxErrors?: SyntaxErrorReporter, adapters: readonly FrameworkAdapter[] = ADAPTERS): ParsedFile {
  const parse = parsersByExtension(adapters).get(extname(filePath));
  return parse === undefined ? { kind: "unsupported" } : parse(filePath, source, onSyntaxErrors);
}

export function readsPackageApi(framework: string | undefined, reader: PackageApiReader, adapters: readonly FrameworkAdapter[] = ADAPTERS): boolean {
  return adapterById(framework, adapters)?.manifest.packageApi?.includes(reader) === true;
}

export function isEntryPointPath(filePath: string, adapters: readonly FrameworkAdapter[] = ADAPTERS): boolean {
  return adapters.some((a) => a.isEntryPoint?.(filePath) === true);
}
