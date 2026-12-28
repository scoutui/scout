/**
 * The interface each framework plugs into the scan through. The scan has the adapter that owns a file's extension
 * parse it, then hands it to the first adapter that claims it, which lists the file's local definitions and emits
 * its uses into the reference graph.
 */
import type { EmitVueTemplateOpts } from "@scoutui/parser-vue";
import type { GraphBuilder } from "@scoutui/reference-graph";
import type { DeclaredPropApi } from "@scoutui/scan-format";
import type { Diagnostic } from "../diagnostic.js";
import type { LocalDefinition } from "../local-index/types.js";
import type { ParsedFile, SyntaxErrorReporter } from "../parse-by-ext.js";
import type { GlobalComponentsRegistry } from "../scan/global-components.js";

/** A reader of a package's declared props that a framework's package exports can be read with. */
export type PackageApiReader =
  /** A component wrapping a custom element: props from the element's manifest. */
  | "wrapper-tags"
  /** A shipped component object's `props`. */
  | "props-option"
  /** React's `propTypes` and typings. */
  | "prop-types"
  /** A wrapper's options mapping events to listener props. */
  | "wrapper-events";

/** Plain data, so it can be read without calling the adapter. */
export interface AdapterManifest {
  /** The framework its components are recorded under. */
  readonly id: string;
  readonly model: "jsx" | "template";
  /** The extensions it parses, with the leading dot. */
  readonly extensions: readonly string[];
  readonly packageApi?: readonly PackageApiReader[];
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
  /** Components available without an import (Nuxt, unplugin-vue-components). */
  readonly resolveAutoImport?: EmitVueTemplateOpts["resolveAutoImport"];
  /** The generated declaration those auto-imports were read from. */
  readonly globalComponents?: GlobalComponentsRegistry;
}

export interface LibraryContext {
  /** The config's folder. */
  readonly scanRoot: string;
  /** The folder scan-file paths are relative to. */
  readonly outputRoot: string;
  readonly emitDiagnostic: (diagnostic: Diagnostic) => void;
  /** Prints the warning during the scan. */
  readonly warn: (diagnostic: Extract<Diagnostic, { severity: "warning" }>) => void;
}

export interface FrameworkAdapter {
  readonly manifest: AdapterManifest;
  /** Throws on a syntax error it can't recover from. */
  parse(filePath: string, source: string, onSyntaxErrors?: SyntaxErrorReporter): ParsedFile;
  /** The first adapter to claim a file reads it. */
  claim(file: FileRef): boolean;
  /** Runs once, before any file. Every adapter gets the services it returns. */
  indexLibraries?(context: LibraryContext): Partial<ScanServices>;
  indexLocal?(file: FileRef, services: ScanServices): Promise<LocalIndexResult>;
  /**
   * Begins the file in the graph under its own dialect, and emits its imports, exports, declarations and uses.
   * Definitions it reads from the same parse go to `define` before anything that can throw.
   */
  emit(file: FileRef, graph: GraphBuilder, services: ScanServices, define: (definitions: readonly LocalDefinition[]) => void): void;
  /** Whether a file's default export is a root component rather than an unused one (a Next.js page), by output-root-relative path. */
  isEntryPoint?(filePath: string): boolean;
  /** The declared prop a written attribute sets: Vue's `foo-bar` sets `fooBar`. */
  normalisePropName?(name: string): string;
}
