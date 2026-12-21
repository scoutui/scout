/**
 * The built-in framework adapters, in claim order: the first adapter whose
 * `claim` returns true reads the file.
 */
import type { FileRef, FrameworkAdapter } from "./adapter.js";
import { reactAdapter } from "./react.js";

export const ADAPTERS: readonly FrameworkAdapter[] = [reactAdapter];

/** The adapter that reads this file, or `undefined` when none claims it. */
export function adapterFor(file: FileRef, adapters: readonly FrameworkAdapter[] = ADAPTERS): FrameworkAdapter | undefined {
  return adapters.find((a) => a.claim(file));
}

/** Every extension some adapter reads, from the manifests alone. */
export function adapterExtensions(adapters: readonly FrameworkAdapter[] = ADAPTERS): Set<string> {
  return new Set(adapters.flatMap((a) => a.manifest.extensions));
}

/** Whether some adapter treats this output-root-relative path as a framework entry point. */
export function isEntryPointPath(filePath: string, adapters: readonly FrameworkAdapter[] = ADAPTERS): boolean {
  return adapters.some((a) => a.isEntryPoint?.(filePath) === true);
}
