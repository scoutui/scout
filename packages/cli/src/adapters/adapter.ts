/**
 * The interface each framework plugs into the scan through. The scan hands every parsed file to the first adapter
 * that claims it, which lists the file's local definitions and emits its uses into the reference graph.
 */
import type { DeclaredPropApi } from "@scoutui/scan-format";
import type { GraphBuilder } from "@scoutui/reference-graph";
import type { LocalDefinition } from "../local-index/types.js";
import type { ParsedFile } from "../parse-by-ext.js";

/** Plain data, so it can be read without calling the adapter. */
export interface AdapterManifest {
  /** The framework its components are recorded under. */
  readonly id: string;
  readonly model: "jsx" | "template";
  /** With the leading dot. */
  readonly extensions: readonly string[];
}

/** A parsed file. Both paths are absolute in the bounded definition resolver. */
export interface FileRef {
  /** Scan-root-relative POSIX path, as graph keys are. */
  readonly graphKey: string;
  /** Output-root-relative POSIX path, as ids and occurrences are. */
  readonly definitionPath: string;
  readonly source: string;
  readonly parsed: ParsedFile;
}

export interface LocalIndexResult {
  readonly definitions: readonly LocalDefinition[];
  /** By declaring symbol. */
  readonly declaredProps?: Map<string, DeclaredPropApi>;
}

/** What the scan offers adapters. The bounded definition resolver offers nothing. */
export interface ScanServices {
  /** React's installed major version for a file's folder; `null` when unknown. */
  readonly reactMajorFor?: (definitionPath: string) => Promise<number | null>;
}

export interface FrameworkAdapter {
  readonly manifest: AdapterManifest;
  /** The first adapter to claim a file reads it. */
  claim(file: FileRef): boolean;
  indexLocal?(file: FileRef, services: ScanServices): Promise<LocalIndexResult>;
  /** Begins the file in the graph under its own dialect, and emits its imports, exports, declarations and uses. */
  emit(file: FileRef, graph: GraphBuilder, services: ScanServices): void;
  /** Whether a file's default export is a root component rather than an unused one (a Next.js page), by output-root-relative path. */
  isEntryPoint?(filePath: string): boolean;
}
