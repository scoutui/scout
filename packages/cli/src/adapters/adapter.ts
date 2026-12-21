/**
 * Framework adapters: one interface each framework plugs into at scan time.
 *
 * The scan reads every file, parses it, and hands it to the first adapter that
 * claims it. That adapter lists the file's local definitions and emits its uses
 * into the reference graph. `scanRepository` and the bounded definition
 * resolver run the same claim-and-emit path, so neither names a framework.
 *
 * The manifest is plain data (no functions), so the registry can build its
 * lists without calling an adapter, and an adapter declared outside Scout can
 * supply the same record from its package.json later.
 */
import type { DeclaredPropApi } from "@scoutui/scan-format";
import type { GraphBuilder } from "@scoutui/reference-graph";
import type { LocalDefinition } from "../local-index/types.js";
import type { ParsedFile } from "../parse-by-ext.js";

export interface AdapterManifest {
  /** Recorded as the component's framework where the adapter defines one. */
  readonly id: string;
  /** The engine's switch: JSX value analysis, or template uses only. */
  readonly model: "jsx" | "template";
  /** File extensions the adapter reads, with the leading dot. */
  readonly extensions: readonly string[];
}

/** A file the scan has read and parsed. */
export interface FileRef {
  /** Scan-root-relative POSIX path, the form graph keys use. In the bounded resolver, an absolute path. */
  readonly graphKey: string;
  /** Output-root-relative POSIX path, the form ids and occurrences use. In the bounded resolver, an absolute path. */
  readonly definitionPath: string;
  readonly source: string;
  readonly parsed: ParsedFile;
}

/** What indexing a file found: its local definitions and, per declaring symbol, its declared props. */
export interface LocalIndexResult {
  readonly definitions: readonly LocalDefinition[];
  readonly declaredProps?: Map<string, DeclaredPropApi>;
}

/** Scan-wide services an adapter may ask for. Every field is optional, so the bounded resolver can pass none. */
export interface ScanServices {
  /** React's installed major version for a file's folder, or `null` when unknown. */
  readonly reactMajorFor?: (definitionPath: string) => Promise<number | null>;
}

export interface FrameworkAdapter {
  readonly manifest: AdapterManifest;
  /** Whether this adapter reads the file. The registry asks adapters in order; the first to claim it wins. */
  claim(file: FileRef): boolean;
  /** The file's local definitions and declared props. Optional: an adapter may only emit uses. */
  indexLocal?(file: FileRef, services: ScanServices): Promise<LocalIndexResult>;
  /**
   * Emit the file's imports, exports, declarations and uses into the graph. The adapter begins the
   * file itself (`graph.beginFile(file.graphKey, dialect)`), since only it knows the dialect.
   * Definitions it finds while emitting (a template adapter reads them from the same parse) are returned.
   */
  emit(file: FileRef, graph: GraphBuilder, services: ScanServices): readonly LocalDefinition[] | undefined;
  /**
   * Whether a file is a framework entry point (a Next.js page or layout): its default export counts as a root
   * component rather than an unused one. Matched against output-root-relative POSIX paths.
   */
  isEntryPoint?(filePath: string): boolean;
}
