/**
 * Angular: a `.ts` file that imports `@angular/core` and declares a component, directive or NgModule. What a
 * template can see depends on every selector and module scope in the repo, so the adapter emits its files in
 * `prepare`. Each scan needs its own instance.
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
  type AngularRefResolver,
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
import type { FileRef, FrameworkAdapter, PrepareContext } from "./adapter.js";

type Declared = Pick<PendingAngularFile, "components" | "modules">;
type Script = AngularScripts extends ReadonlyMap<string, infer Entry> ? Entry : never;
type Compiler = NonNullable<ReturnType<typeof loadAngularCompiler>>;

const OLDEST_SUPPORTED_MAJOR = 19;

/** Other frameworks (Stencil) reuse Angular's decorator names, so the import decides. */
function importsAngularCore(program: { body: readonly unknown[] }): boolean {
  type Statement = { type: string; source?: { value: string } };
  return (program.body as Statement[]).some((stmt) => stmt.type === "ImportDeclaration" && stmt.source?.value === "@angular/core");
}

/** The repo's own `@angular/compiler`; without a supported one, the scan is told what it loses. */
function loadCompiler(ctx: PrepareContext): Compiler | null {
  const warn = (diagnostic: Parameters<PrepareContext["warn"]>[0]) => {
    ctx.emitDiagnostic(diagnostic);
    ctx.warn(diagnostic);
  };
  const compiler = loadAngularCompiler(ctx.scanRoot);
  if (compiler === null) {
    warn({
      code: "angular-compiler-missing",
      severity: "warning",
      filePath: "package.json",
      detail: "Angular components were found, but @angular/compiler isn't installed, so their templates weren't read. Install your dependencies and scan again.",
    });
    return null;
  }
  const version = compiler.VERSION?.major;
  if (version !== undefined && Number(version) < OLDEST_SUPPORTED_MAJOR) {
    warn({
      code: "angular-compiler-unsupported",
      severity: "warning",
      filePath: "package.json",
      version,
      detail: `The installed @angular/compiler is version ${version}, older than the Angular ${OLDEST_SUPPORTED_MAJOR}+ Scout supports, so its templates may be missed or misread. Upgrade @angular/compiler and scan again.`,
    });
  }
  return compiler;
}

/**
 * The installed packages the files import from, and those their `imports` lists reach only through a const array
 * declared elsewhere (`export const SHARED = [NzButtonModule]`).
 */
function librarySpecifiers(files: readonly PendingAngularFile[], resolveReference: AngularRefResolver, scripts: AngularScripts): Set<string> {
  const specifiers = new Set(
    files.flatMap((file) => file.imports.filter((i) => resolveReference(file.graphKey, i.specifier, i.imported) === null).map((i) => i.specifier)),
  );
  const reach = buildModuleScopes(files, resolveReference, undefined, scripts);
  for (const file of files) {
    for (const name of [...file.components, ...file.modules].flatMap((declaration) => declaration.imports)) {
      for (const specifier of reach.resolveImports(file, name).packages) specifiers.add(specifier);
    }
  }
  return specifiers;
}

export function createAngularAdapter(): FrameworkAdapter {
  const bootstraps: AngularBootstrapCall[] = [];
  /** What following a const array can need from each script. */
  const scripts = new Map<string, Script>();
  const declaredOf = new WeakMap<ParsedFile, Declared | null>();

  const declared = (file: FileRef): Declared | null => {
    const { parsed, source } = file;
    if (parsed.kind !== "babel") return null;
    let found = declaredOf.get(parsed);
    if (found === undefined) {
      found =
        /@(Component|NgModule|Directive)\s*\(/.test(source) && importsAngularCore(parsed.ast)
          ? {
              // A directive counts wherever its selector is written, as a component does.
              components: [...detectAngularComponents(parsed.ast, source), ...detectAngularDirectives(parsed.ast, source)],
              modules: detectAngularModules(parsed.ast, source),
            }
          : null;
      declaredOf.set(parsed, found);
    }
    return found;
  };

  const pendingFile = (file: FileRef): PendingAngularFile[] => {
    const found = declared(file);
    if (found === null || file.parsed.kind !== "babel") return [];
    const { ast } = file.parsed;
    return [{ graphKey: file.graphKey, definitionPath: file.definitionPath, absPath: file.absPath, ...found, imports: importsOf(ast), importedModules: importedModulesOf(ast) }];
  };

  return {
    manifest: { id: "angular", model: "template", extensions: [] },
    collect(file) {
      const { parsed, source, graphKey } = file;
      if (parsed.kind !== "babel") return;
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
      // `prepare` emits.
    },
    prepare(claimed, ctx) {
      const files = claimed.flatMap(pendingFile);
      const bootstrapped = bootstrappedComponents(bootstraps, files, ctx.resolveReference);
      for (const file of files) ctx.define(angularDefinitions(file.components, file.definitionPath, bootstrapped.get(file.graphKey)));

      const compiler = loadCompiler(ctx);
      const library =
        compiler === null
          ? undefined
          : buildAngularLibraryIndex({ configDir: ctx.scanRoot, specifiers: librarySpecifiers(files, ctx.resolveReference, scripts) });
      const libraryDeclared: Map<string, DeclaredPropApi> = libraryDeclaredApis(library, libraryShippedClassReader(ctx.scanRoot));
      for (const u of library?.unreadable ?? []) ctx.scanWarning(`Couldn't read the Angular components ${u.specifier} declares (${u.reason}), so its components aren't counted.`);
      const index =
        compiler === null
          ? undefined
          : buildAngularSelectorIndex(compiler, files, library, (filePath, className, selector, message) =>
              ctx.scanWarning(
                `Couldn't read the selector "${selector}" on ${className} in ${ctx.rebase(filePath)} (${oneLine(message)}), so uses of it aren't matched.`,
              ),
            );
      const scopes = buildModuleScopes(files, ctx.resolveReference, library, scripts);
      const templateBuilders = new Map<string, ReturnType<typeof ctx.graph.beginFile>>();
      for (const file of files) {
        try {
          emitAngularFile({
            graphBuilder: ctx.graph,
            compiler,
            index,
            scopes,
            file,
            templateBuilders,
            onTemplateError: (filePath, message) => ctx.scanWarning(`Couldn't read part of the template ${filePath} (${oneLine(message)}).`),
            onTemplateMissing: (filePath, templateUrl) =>
              ctx.emitDiagnostic({ code: "angular-template-missing", severity: "warning", filePath: ctx.rebase(filePath), templateUrl }),
            onAmbiguous: (d) => ctx.emitDiagnostic({ code: "angular-selector-ambiguous", severity: "warning", ...d, filePath: ctx.rebase(d.filePath) }),
            onOutOfScope: (d) => ctx.emitDiagnostic({ code: "angular-not-in-scope", severity: "info", ...d, filePath: ctx.rebase(d.filePath) }),
          });
        } catch (err) {
          ctx.onEmitError(file.absPath, err);
        }
      }
      return {
        declaredFor(id) {
          if (id.kind !== "angular-component" || id.source.type !== "external") return undefined;
          const { package: pkg, publicEntry } = id.source;
          const specifier = publicEntry ? `${pkg}/${publicEntry}` : pkg;
          return libraryDeclared.get(libraryEntryKey(specifier, id.export));
        },
      };
    },
  };
}
