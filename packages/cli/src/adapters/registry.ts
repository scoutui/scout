/** The built-in framework adapters, in the order they're asked to claim a file. */
import type { FileRef, FrameworkAdapter } from "./adapter.js";
import { reactAdapter } from "./react.js";

export const ADAPTERS: readonly FrameworkAdapter[] = [reactAdapter];

export function adapterFor(file: FileRef, adapters: readonly FrameworkAdapter[] = ADAPTERS): FrameworkAdapter | undefined {
  return adapters.find((a) => a.claim(file));
}

export function adapterExtensions(adapters: readonly FrameworkAdapter[] = ADAPTERS): Set<string> {
  return new Set(adapters.flatMap((a) => a.manifest.extensions));
}

export function isEntryPointPath(filePath: string, adapters: readonly FrameworkAdapter[] = ADAPTERS): boolean {
  return adapters.some((a) => a.isEntryPoint?.(filePath) === true);
}
