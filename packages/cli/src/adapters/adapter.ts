/**
 * Framework adapters: one interface each framework plugs into at scan time.
 *
 * The scan reads every file, has the adapter that owns its extension parse it,
 * and hands it to the first adapter that claims it. That adapter lists the
 * file's local definitions and emits its uses into the reference graph.
 * `scanRepository` and the bounded definition resolver run the same
 * parse-claim-emit path, so neither names a framework.
 *
 * The manifest is plain data (no functions), so the registry can build its
 * lists without calling an adapter, and an adapter declared outside Scout can
 * supply the same record from its package.json later.
 */
import type { EmitVueTemplateOpts } from "@scoutui/parser-vue";
import type { ComponentId, GraphBuilder } from "@scoutui/reference-graph";
import type { DeclaredPropApi } from "@scoutui/scan-format";
import type { Diagnostic } from "../diagnostic.js";
import type { ResolvedConfig } from "../types.js";
import type { LocalDefinition } from "../local-index/types.js";
import type { ParsedFile, SyntaxErrorReporter } from "../parse-by-ext.js";
import type { GlobalComponentsRegistry } from "../scan/global-components.js";

/**
 * A shared package-API reader a framework's package exports can be read with:
 * `wrapper-tags` (a component wrapping a custom element, with props from the element's manifest),
 * `props-option` (a shipped component object's `props`), `prop-types` (React's `propTypes` and typings),
 * `wrapper-events` (a wrapper's options mapping events to listener props).
 */
export type PackageApiReader = "wrapper-tags" | "props-option" | "prop-types" | "wrapper-events";

export interface AdapterManifest {
  /** Recorded as the component's framework where the adapter defines one. */
  readonly id: string;
  /** The engine's switch: JSX value analysis, or template uses only. */
  readonly model: "jsx" | "template";
  /** File extensions the adapter parses, with the leading dot. Empty for an adapter that only claims files another parses. */
  readonly extensions: readonly string[];
  /** The shared package-API readers that apply to this framework's package exports. */
  readonly packageApi?: readonly PackageApiReader[];
}

/** A file the scan has read and parsed. */
export interface FileRef {
  /** Scan-root-relative POSIX path, the form graph keys use. In the bounded resolver, an absolute path. */
  readonly graphKey: string;
  /** Output-root-relative POSIX path, the form ids and occurrences use. In the bounded resolver, an absolute path. */
  readonly definitionPath: string;
  /** The file's absolute path. */
  readonly absPath: string;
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
  /** React's installed major version as a package's file sees it (`undefined`: the output root's). */
  readonly packageReactMajor?: (fromFile: string | undefined) => Promise<number | null>;
  /** Components a framework makes available without an import (Nuxt, unplugin-vue-components). */
  readonly resolveAutoImport?: EmitVueTemplateOpts["resolveAutoImport"];
  /** The generated declaration those auto-imports were read from, for tag evidence. */
  readonly globalComponents?: GlobalComponentsRegistry;
}

/** What an adapter gets to read the scan's libraries before any file is parsed. */
export interface LibraryContext {
  /** The folder holding the scan's config. */
  readonly scanRoot: string;
  /** The folder scan-file paths are relative to. */
  readonly outputRoot: string;
  readonly emitDiagnostic: (diagnostic: Diagnostic) => void;
  /** Shows a warning at scan time, besides any diagnostic. */
  readonly warn: (diagnostic: Extract<Diagnostic, { severity: "warning" }>) => void;
}

/** What an adapter that defers its files (`prepare`) gets once every file has been read. */
export interface PrepareContext {
  /** The folder holding the scan's config. */
  readonly scanRoot: string;
  readonly graph: GraphBuilder;
  /** Add local definitions to the scan's index. */
  readonly define: (definitions: readonly LocalDefinition[]) => void;
  /**
   * Where an import written in a file lands inside the repo: the declaring file's graph key and the name it has
   * there, following relative paths, tsconfig `paths` and other aliases, then re-exports. `null` for an import
   * that leaves the repo (an installed package's).
   */
  readonly resolveReference: (fromGraphKey: string, specifier: string, imported: string) => { graphKey: string; name: string } | null;
  readonly emitDiagnostic: (diagnostic: Diagnostic) => void;
  /** Shows a warning diagnostic at scan time, besides recording it. */
  readonly warn: (diagnostic: Extract<Diagnostic, { severity: "warning" }>) => void;
  /** Shows a one-line scan warning (once), with no diagnostic. */
  readonly scanWarning: (message: string) => void;
  /** The config's framework settings (`aem`). */
  readonly config: Readonly<Pick<ResolvedConfig, "aem">>;
  /** A scan-root-relative path as an output-root-relative one, the form diagnostics use. */
  readonly rebase: (scanRelative: string) => string;
  /** A file the adapter couldn't finish emitting: the scan warns and carries on. */
  readonly onEmitError: (absPath: string, error: unknown) => void;
}

/** What preparing found that later stages ask about. */
export interface Prepared {
  /** Declared props for a component identity the adapter read from an installed library, if it did. */
  declaredFor?(componentId: ComponentId): DeclaredPropApi | undefined;
  /** A package's version the adapter read from the project (AEM's Maven pom), when it isn't installed in
   *  `node_modules`; `undefined` for a package it knows nothing about. */
  packageVersion?(packageName: string): string | null | undefined;
}

export interface FrameworkAdapter {
  readonly manifest: AdapterManifest;
  /**
   * Parse a file with one of the manifest's extensions. Throws on a syntax error it can't recover from. An adapter
   * that owns no extension (Angular claims script files the React adapter parsed) has none.
   */
  parse?(filePath: string, source: string, onSyntaxErrors?: SyntaxErrorReporter): ParsedFile;
  /** Whether this adapter reads the file. The registry asks adapters in order; the first to claim it wins. */
  claim(file: FileRef): boolean;
  /** Sees every parsed file, whoever claims it, to build cross-file indexes before `prepare`. */
  collect?(file: FileRef): void;
  /**
   * Run once after every file has been read, with the files this adapter claimed, in order. An adapter with
   * `prepare` defers its files: the scan calls neither `indexLocal` nor `emit` for them, and `prepare` defines
   * and emits them itself (Angular needs every selector and NgModule before it can read one template).
   */
  prepare?(claimed: readonly FileRef[], context: PrepareContext): Prepared;
  /** Read scan-wide libraries once, before any file: the services returned reach every adapter. */
  indexLibraries?(context: LibraryContext): Partial<ScanServices>;
  /** The file's local definitions and declared props. Optional: an adapter may only emit uses. */
  indexLocal?(file: FileRef, services: ScanServices): Promise<LocalIndexResult>;
  /**
   * Emit the file's imports, exports, declarations and uses into the graph. The adapter begins the
   * file itself (`graph.beginFile(file.graphKey, dialect)`), since only it knows the dialect.
   * Definitions it finds while emitting (a template adapter reads them from the same parse) go to
   * `define`, before anything that can fail.
   */
  emit(file: FileRef, graph: GraphBuilder, services: ScanServices, define: (definitions: readonly LocalDefinition[]) => void): void;
  /**
   * Whether a file is a framework entry point (a Next.js page or layout): its default export counts as a root
   * component rather than an unused one. Matched against output-root-relative POSIX paths.
   */
  isEntryPoint?(filePath: string): boolean;
  /** The declared prop name an attribute written at a use refers to (Vue: `foo-bar` is the prop `fooBar`). */
  normalisePropName?(name: string): string;
}
