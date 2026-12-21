/**
 * Angular: a `.ts` file with a `@Component`, `@Directive` or `@NgModule`
 * decorator that imports `@angular/core`. Its templates name components by
 * selector, and what a template can see depends on NgModule and standalone
 * scopes across the repo, so the adapter defers its files: it collects what
 * every file declares while the scan reads them, and defines and emits its
 * own files in `prepare`, once every selector and module is known.
 *
 * One instance per scan (`createAngularAdapter`): it holds the scan's
 * bootstrap calls and const arrays.
 */
import type { DeclaredPropApi } from "@scoutui/scan-format";
import {
  angularDefinitions,
  buildAngularSelectorIndex,
  buildModuleScopes,
  bootstrappedComponents,
  emitAngularFile,
  importedModulesOf,
  importsOf,
  libraryDeclaredApis,
  libraryEntryKey,
  libraryShippedClassReader,
  loadAngularCompiler,
  type AngularBootstrapCall,
  type AngularScripts,
  type PendingAngularFile,
} from "../emit-angular-file.js";
import {
  detectAngularBootstrap,
  detectAngularComponents,
  detectAngularDirectives,
  detectAngularModules,
  readConstArrays,
  readTopLevelNames,
} from "../local-index/detect-angular.js";
import type { ParsedFile } from "../parse-by-ext.js";
import { buildAngularLibraryIndex } from "../scan/angular-library-index.js";
import { oneLine } from "../util/log.js";
import type { FileRef, FrameworkAdapter } from "./adapter.js";

type Declared = Pick<PendingAngularFile, "components" | "modules">;

/**
 * Whether an oxc program imports anything — value or type, including a
 * namespace import (`import * as ng from "@angular/core"`) — from
 * `@angular/core`. A file is only read as Angular when this is true: a
 * `@Component(` decorator alone isn't enough, since other frameworks such as
 * Stencil reuse the same decorator name.
 */
function importsAngularCore(program: { body: readonly unknown[] }): boolean {
  type Statement = { type: string; source?: { value: string } };
  return (program.body as Statement[]).some(
    (stmt) => stmt.type === "ImportDeclaration" && stmt.source?.value === "@angular/core",
  );
}

export function createAngularAdapter(): FrameworkAdapter {
  const bootstraps: AngularBootstrapCall[] = [];
  // Parsed scripts' top-level const arrays and classes: a component's `imports` may name a const array (`ExampleImports`) instead of the classes in it.
  const scripts = new Map<string, { imports: ReturnType<typeof importsOf>; arrays: ReturnType<typeof readConstArrays>; classes: Set<string>; stars: string[] }>();
  // What each parsed file declares, read once whether or not the file turns out to be Angular's.
  const declaredOf = new WeakMap<ParsedFile, Declared | null>();

  const declared = (file: FileRef): Declared | null => {
    const { parsed, source } = file;
    if (parsed.kind !== "babel") return null;
    let found = declaredOf.get(parsed);
    if (found === undefined) {
      found =
        /@(Component|NgModule|Directive)\s*\(/.test(source) && importsAngularCore(parsed.ast)
          ? {
              // A directive is counted like a component wherever its selector is written, so it's held with them.
              components: [...detectAngularComponents(parsed.ast, source), ...detectAngularDirectives(parsed.ast, source)],
              modules: detectAngularModules(parsed.ast, source),
            }
          : null;
      declaredOf.set(parsed, found);
    }
    return found;
  };

  return {
    // It parses no extension of its own: it claims script files the React adapter parsed.
    manifest: { id: "angular", model: "template", extensions: [] },
    collect(file) {
      const { parsed, source, graphKey } = file;
      if (parsed.kind !== "babel") return;
      // Angular sources are `.ts`; a `.tsx`, `.jsx` or `.js` file is left to the other frameworks.
      // Only what following a const array can need is kept: a file's imports and arrays when it declares one, else
      // just its class names (a directive or pipe a list names) and `export *` sources (a barrel to look through).
      if (/\.[cm]?ts$/.test(graphKey)) {
        const arrays = readConstArrays(parsed.ast);
        const { classes, stars } = readTopLevelNames(parsed.ast);
        if (arrays.size > 0 || classes.length > 0 || stars.length > 0) {
          scripts.set(graphKey, { imports: arrays.size > 0 ? importsOf(parsed.ast) : [], arrays, classes: new Set(classes), stars });
        }
      }
      declared(file);
      if (/\b(bootstrapApplication|bootstrapModule)\s*\(/.test(source)) {
        const imports = importsOf(parsed.ast);
        for (const call of detectAngularBootstrap(parsed.ast)) bootstraps.push({ graphKey, ...call, imports });
      }
    },
    claim(file) {
      const found = declared(file);
      return found !== null && (found.components.length > 0 || found.modules.length > 0);
    },
    emit() {
      // Deferred: `prepare` emits every claimed file once all of them are known.
    },
    prepare(claimed, ctx) {
      const pendingAngular: PendingAngularFile[] = claimed.map((file) => {
        const found = declared(file)!;
        const ast = file.parsed.kind === "babel" ? file.parsed.ast : undefined;
        return {
          graphKey: file.graphKey,
          definitionPath: file.definitionPath,
          absPath: file.absPath,
          ...found,
          imports: ast ? importsOf(ast) : [],
          importedModules: ast ? importedModulesOf(ast) : [],
        };
      });
      const angularRefResolver = ctx.resolveReference;
      const bootstrapped = bootstrappedComponents(bootstraps, pendingAngular, angularRefResolver);
      for (const pending of pendingAngular) {
        ctx.define(angularDefinitions(pending.components, pending.definitionPath, bootstrapped.get(pending.graphKey)));
      }
      const compiler = loadAngularCompiler(ctx.scanRoot);
      if (compiler === null) {
        const missing = {
          code: "angular-compiler-missing",
          severity: "warning",
          filePath: "package.json",
          detail: "Angular components were found, but @angular/compiler isn't installed, so their templates weren't read. Install your dependencies and scan again.",
        } as const;
        ctx.emitDiagnostic(missing);
        ctx.warn(missing);
      } else {
        // Older than the oldest major Scout's template parser is built against:
        // scanning continues, but a template its parser reads differently may
        // be missed or misread.
        const majorStr = compiler.VERSION?.major;
        if (majorStr !== undefined) {
          const major = Number(majorStr);
          if (Number.isFinite(major) && major < 19) {
            const unsupported = {
              code: "angular-compiler-unsupported",
              severity: "warning",
              filePath: "package.json",
              version: majorStr,
              detail: `The installed @angular/compiler is version ${majorStr}, older than the Angular 19+ Scout supports, so its templates may be missed or misread. Upgrade @angular/compiler and scan again.`,
            } as const;
            ctx.emitDiagnostic(unsupported);
            ctx.warn(unsupported);
          }
        }
      }
      // Installed libraries the Angular files import from describe their components in their typings.
      // An import that resolves inside the repo (a relative path or an alias) is the repo's own.
      const librarySpecifiers = new Set(
        pendingAngular.flatMap((p) => p.imports.filter((i) => angularRefResolver(p.graphKey, i.specifier, i.imported) === null).map((i) => i.specifier)),
      );
      // A library can also be reached only through a const array that an `imports` list names, declared in a file with
      // no decorator (`export const SHARED = [NzButtonModule]`). Follow each list the way template scopes will, and index
      // every package it reaches: only arrays a component or module actually lists, never one elsewhere in the repo.
      if (compiler !== null) {
        const reach = buildModuleScopes(pendingAngular, angularRefResolver, undefined, scripts satisfies AngularScripts);
        for (const p of pendingAngular) {
          for (const name of [...p.components.flatMap((c) => c.imports), ...p.modules.flatMap((m) => m.imports)]) {
            for (const specifier of reach.resolveImports(p, name).packages) librarySpecifiers.add(specifier);
          }
        }
      }
      const library = compiler === null ? undefined : buildAngularLibraryIndex({ configDir: ctx.scanRoot, specifiers: librarySpecifiers });
      const libraryDeclared: Map<string, DeclaredPropApi> = libraryDeclaredApis(library, libraryShippedClassReader(ctx.scanRoot));
      for (const u of library?.unreadable ?? []) ctx.scanWarning(`Couldn't read the Angular components ${u.specifier} declares (${u.reason}), so its components aren't counted.`);
      const index =
        compiler === null
          ? undefined
          : buildAngularSelectorIndex(compiler, pendingAngular, library, (filePath, className, selector, message) =>
              ctx.scanWarning(
                `Couldn't read the selector "${selector}" on ${className} in ${ctx.rebase(filePath)} (${oneLine(message)}), so uses of it aren't matched.`,
              ),
            );
      const scopes = buildModuleScopes(pendingAngular, angularRefResolver, library, scripts satisfies AngularScripts);
      const templateBuilders = new Map<string, ReturnType<typeof ctx.graph.beginFile>>();
      for (const pending of pendingAngular) {
        try {
          emitAngularFile({
            graphBuilder: ctx.graph,
            compiler,
            index,
            scopes,
            file: pending,
            templateBuilders,
            onTemplateError: (filePath, message) => ctx.scanWarning(`Couldn't read part of the template ${filePath} (${oneLine(message)}).`),
            onTemplateMissing: (filePath, templateUrl) =>
              ctx.emitDiagnostic({ code: "angular-template-missing", severity: "warning", filePath: ctx.rebase(filePath), templateUrl }),
            onAmbiguous: (d) => ctx.emitDiagnostic({ code: "angular-selector-ambiguous", severity: "warning", ...d, filePath: ctx.rebase(d.filePath) }),
            onOutOfScope: (d) => ctx.emitDiagnostic({ code: "angular-not-in-scope", severity: "info", ...d, filePath: ctx.rebase(d.filePath) }),
          });
        } catch (err) {
          ctx.onEmitError(pending.absPath, err);
        }
      }
      return {
        declaredFor(id) {
          if (id.kind !== "angular-component" || id.source.type !== "external") return undefined;
          // The specifier the template's match imported it from, rebuilt from the package and its entry.
          const { package: pkg, publicEntry } = id.source;
          return libraryDeclared.get(libraryEntryKey(publicEntry ? `${pkg}/${publicEntry}` : pkg, id.export));
        },
      };
    },
  };
}
