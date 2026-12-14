import { performance } from "node:perf_hooks";
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { lstat, readFile, realpath } from "node:fs/promises";
import { statSync } from "node:fs";
import { loadConfig, ConfigError } from "../config/loader.js";
import { createLazyResolver, findPackageRoot } from "../barrels/lazy-resolver.js";
import { buildLocalIndex } from "../local-index/index.js";
import { extractReactDeclaredProps } from "../local-index/declared-props.js";
import { detectVueComponents } from "../local-index/detect-vue.js";
import { detectWebComponents } from "../local-index/detect-wc.js";
import type { LocalDefinition } from "../local-index/types.js";
import { isParsable, parseByExt, syntaxErrorWarning, type ParsedFile } from "../parse-by-ext.js";
import { emitVueFile } from "../emit-vue-file.js";
import {
  angularDefinitions,
  buildAngularSelectorIndex,
  buildModuleScopes,
  bootstrappedComponents,
  type AngularRefResolver,
  emitAngularFile,
  type AngularBootstrapCall,
  type AngularScripts,
  importedModulesOf,
  importsOf,
  libraryDeclaredApis,
  libraryShippedClassReader,
  libraryEntryKey,
  loadAngularCompiler,
  type PendingAngularFile,
} from "../emit-angular-file.js";
import { detectAngularBootstrap, detectAngularComponents, detectAngularDirectives, detectAngularModules, readConstArrays, readTopLevelNames } from "../local-index/detect-angular.js";
import { buildAngularLibraryIndex } from "../scan/angular-library-index.js";
import { createProgress, startPhase } from "../util/progress.js";
import { DEFAULT_INCLUDE, excludeEntriesMatchingNothing, nestedRepositoriesMatched, walkFiles, type WalkOptions } from "../walker/files.js";
import { createImportResolver } from "../walker/resolve-import.js";
import { resolveTsconfigPath } from "../walker/tsconfig-discovery.js";
import { buildPackageAliasLayers } from "../walker/package-alias-layers.js";
import { emitReact } from "@scoutui/parser-react";
import { writeJson } from "../reporter/json.js";
import { printSummary } from "../reporter/stdout.js";
import { readCheckout, readCliPackage, stampMeta, type StampedMeta } from "../scan/meta.js";
import { checkGitState, uncommittedRefusal, type TrackedBranch } from "../upload-policy/git-state.js";
import { installedVersionReader } from "../scan/stamp-version.js";
import { buildCemIndex } from "../scan/cem-index.js";
import { packageApiReader } from "../scan/package-api.js";
import { packageFrameworkReader } from "../scan/package-framework.js";
import { packageTypesReader } from "../scan/package-typings.js";
import { buildTagMapIndex } from "../scan/tag-map.js";
import { buildScanScope } from "../scan/scope.js";
import { isPnpProject } from "../util/pnp-check.js";
import { readGitToplevel, shortCommit } from "../util/git.js";
import { findWorkspaceRoot } from "../workspace/find-workspace-root.js";
import { Logger, oneLine } from "../util/log.js";
import type { Colorizer } from "../util/style.js";
import { describeUploadError, UploadRefusedError, uploadPending } from "../upload.js";
import type { AuthedUploader } from "../auth/upload-auth.js";
import { errorMessage, errorStack } from "../util/errors.js";
import { CliError } from "../cli/parse.js";
import {
  createGraphBuilder,
  denoteName,
  posixPath,
  resolve as resolveGraph,
  type EngineOccurrence,
  type OccurrenceVia,
  type ResolveOpts,
} from "@scoutui/reference-graph";
import { buildComponentSeeds, seedFor, type RosterRegistry } from "../seeds.js";
import { emitArtifact } from "../artifact/emit.js";
import { emptyScanRefusal, setupRefusal } from "../upload-policy/index.js";
import { preScanRequest, preScanUrl } from "../upload-policy/dashboard.js";
import { scanIdOf, toIdentity } from "../artifact/identity.js";
import { tagEvidenceSources, type TargetResolver } from "../artifact/tag-evidence.js";
import { diagnosticLogLines, formatWarning } from "../reporter/diagnostic-lines.js";
import {
  buildWorkspaceGraph,
  createDeclaredDependencyTest,
  declaredInPath,
  findPackageOrRoot,
  isFirstPartyPath,
  resetFindOwningPackageCache,
  type WorkspaceGraph,
} from "../workspace/index.js";
import { createBoundedDefinitionResolver } from "../walker/bounded-definition-resolver.js";
import { isInstalledPackage } from "../walker/installed-package.js";
import { loadGlobalComponents, detectAutoImportFramework } from "../scan/global-components.js";
import { type DiagnosticCollector, createDiagnosticCollector } from "../diagnostic.js";
import { buildScanStats, type ScanStats } from "../artifact/scan-stats.js";
import { validateArtifact, type AttributionTarget, type DeclaredPropApi, type ScanArtifact } from "@scoutui/scan-format";
import type { ResolvedConfig } from "../types.js";

export type ScanOptions = {
  /**
   * Path to the config file. Defaults to `<cwd>/scout.config.json`
   * when `cwd` is provided and `configPath` is omitted.
   */
  configPath?: string;
  /**
   * Working directory used to locate the config when `configPath` is omitted.
   * Has no effect when `configPath` is supplied.
   */
  cwd?: string;
  quiet?: boolean;
  /** The command's logger; its `quiet` wins over `quiet` above. */
  log?: Logger;
  repoId?: string;
  /**
   * Directory to treat as the repository root for artefact paths, instead of
   * the git toplevel. Resolved against `cwd` when relative.
   */
  repoRoot?: string;
  /** Upload the scan. Without it, the scan is a dry run: it writes scout-scan.json next to the config and contacts no dashboard. */
  upload?: boolean;
  /** Upload even if the dashboard already has this commit, replacing its scan. Needs `upload`. */
  rescan?: boolean;
  hostOverride?: string;
  /** Given the scan formats the dashboard reads, when its pre-scan check lists them. */
  onScanFormats?: (formats: number[]) => void;
};

export type UploadOutcome = "ok" | "exists" | "skipped" | "failed";

export type ScanResult = { output: ScanArtifact | null; upload: UploadOutcome };

/**
 * Map a scan result to a process exit code: 1 = requested upload failed,
 * including a refusal before scanning; 2 = scan failed; 0 = ok, including a
 * commit the dashboard already has, skipped before scanning.
 */
export function scanExitCode(result: ScanResult): number {
  if (result.upload === "failed") return 1;
  if (result.output === null && result.upload !== "exists") return 2;
  return 0;
}

/** The line for a commit the dashboard already has a scan of, linking to it. */
function alreadyOnDashboard(commit: string, url: string, color: Colorizer): string {
  return `Commit ${shortCommit(commit)} is already on the dashboard: ${color.brand(url)}. Run scout scan --rescan to scan it again.`;
}

export async function runScan(opts: ScanOptions): Promise<ScanResult> {
  const log = opts.log ?? new Logger({ quiet: opts.quiet ?? false });
  const { quiet } = log;
  const t0 = performance.now();

  const configPath =
    opts.configPath ??
    resolve(opts.cwd ?? process.cwd(), "scout.config.json");

  const cfg = await loadScanConfig(configPath, log);
  if (cfg === null) return { output: null, upload: "skipped" };

  // Read git once, early: throws if the directory isn't a git work tree, or if
  // git can't give the HEAD commit's date.
  const checkout = await readCheckout(cfg.configDir, log);
  let tracked: TrackedBranch | undefined;
  if (opts.upload) {
    const state = await checkGitState(checkout, {
      cwd: cfg.configDir,
      ...(cfg.branch !== undefined ? { branch: cfg.branch } : {}),
    });
    if (state.kind === "refused") {
      log.error(state.message);
      return { output: null, upload: "failed" };
    }
    tracked = state.tracked;
  } else if (checkout.shallow) {
    log.warn("This checkout doesn't have the full history. Run git fetch --unshallow and scan again.");
  }
  const repoIdOverride = opts.repoId ?? cfg.repoId;
  const meta = stampMeta(checkout, {
    cwd: cfg.configDir,
    ...(repoIdOverride !== undefined ? { repoIdOverride } : {}),
    ...(tracked !== undefined ? { tracked } : {}),
  });

  log.heading(`${meta.repo.id} at ${shortCommit(meta.repo.commit)}`);
  for (const entry of excludeEntriesMatchingNothing(cfg.configDir, cfg.exclude)) {
    log.warn(`"${entry}" in exclude matches nothing. Update or remove it in ${configPath}.`);
  }

  const outputRoot = await scanOutputRoot(cfg.configDir, opts);

  if (opts.repoRoot && !statSync(outputRoot, { throwIfNoEntry: false })?.isDirectory()) {
    log.error(`Repository root ${outputRoot} is not a directory. Pass an existing directory to --repo-root.`);
    return { output: null, upload: "skipped" };
  }

  // Where a dry run writes the scan file.
  const outputPath = join(cfg.configDir, "scout-scan.json");
  if (!opts.upload && !(await writesInside(cfg.configDir, outputPath))) {
    log.error(
      `scout-scan.json in ${cfg.configDir} links to a file outside that folder, so the scan won't write it. Delete the link and try again.`,
    );
    return { output: null, upload: "skipped" };
  }

  const { workspaceRoot, workspaceGraph, files } = await readWorkspace(cfg, outputRoot, log, meta.repo.id);
  if (isPnpProject(cfg.configDir) || isPnpProject(workspaceRoot)) {
    log.error(
      "Scout can't read packages installed with Yarn Plug'n'Play. Set nodeLinker: node-modules in .yarnrc.yml, run yarn install, and scan again."
    );
    return { output: null, upload: "skipped" };
  }
  if (files.length === 0) {
    log.error(noFilesMessage(configPath, cfg, await nestedRepositoriesMatched(walkOptions(cfg))));
    return { output: null, upload: "skipped" };
  }

  if (opts.upload) {
    // An untracked config or scan output file doesn't count as an uncommitted change.
    const uncommitted = await uncommittedRefusal(cfg.configDir, { files, exempt: [cfg.configPath, outputPath] });
    if (uncommitted !== null) {
      log.error(uncommitted.message, uncommitted.detail);
      return { output: null, upload: "failed" };
    }
  }

  let uploader: AuthedUploader | undefined;
  // When styled, the upload's progress turns in place on stderr instead of printing a line.
  let uploadLine: { done(): void } | undefined;
  const showUpload = (label: string): void => {
    uploadLine?.done();
    uploadLine = startPhase({ label, writer: (s) => process.stderr.write(s), isTTY: true, columns: process.stderr.columns, motion: log.color });
  };
  if (opts.upload) {
    try {
      const { createAuthedUploader } = await import("../auth/upload-auth.js");
      let waiting = false;
      uploader = await createAuthedUploader({
        ...(opts.hostOverride !== undefined ? { flagHost: opts.hostOverride } : {}),
        ...(cfg.host !== undefined ? { configHost: cfg.host } : {}),
        ...(opts.onScanFormats ? { onScanFormats: opts.onScanFormats } : {}),
        onStatus: (status) => {
          if (uploadPending(status) && !waiting) {
            waiting = true;
            if (uploadLine !== undefined) showUpload("Waiting for the dashboard to process the scan…");
            else log.info("Waiting for the dashboard to process the scan…");
          }
        },
      });
      const [answer] = (await uploader.check(preScanRequest(meta, opts.rescan === true, [meta.repo.commit]), log)) ?? [];
      if (answer?.decision === "skip") {
        log.result(alreadyOnDashboard(meta.repo.commit, new URL(answer.url, uploader.base).href, log.color));
        return { output: null, upload: "exists" };
      }
      if (answer?.decision === "refuse") throw new UploadRefusedError(answer.message, answer.code, preScanUrl(uploader.base));
    } catch (err) {
      const { message, detail } = describeUploadError(err, uploader?.base);
      log.error(message, detail);
      return { output: null, upload: "failed" };
    }
  }

  const setupRefused = uploader ? setupRefusal(workspaceGraph, files, cfg.configDir, outputRoot) : null;
  if (setupRefused !== null) {
    log.error(setupRefused);
    return { output: null, upload: "failed" };
  }

  const { artifact, stats } = await scanRepository({ cfg, outputRoot, workspaceRoot, workspaceGraph, files, meta, log, startedAt: t0 });

  // A dry run writes the scan file; an upload doesn't.
  if (uploader === undefined) await writeJson(artifact, outputPath);

  if (!quiet) {
    if (log.styled) process.stdout.write("\n");
    printSummary(artifact, stats, log.color, { mostUsed: uploader === undefined && log.interactive });
  }

  if (uploader === undefined) {
    log.success(`Wrote ${relative(await realpath(opts.cwd ?? process.cwd()), outputPath)} (not uploaded).`);
    return { output: artifact, upload: "skipped" };
  }

  let upload: UploadOutcome = "skipped";
  const refusal = emptyScanRefusal(stats, { configPath, ...(cfg.include !== undefined ? { include: cfg.include } : {}) });
  if (refusal !== null) {
    upload = "failed";
    log.error(refusal);
  } else {
    try {
      if (log.styled && !quiet) showUpload("Uploading the scan…");
      const result = await uploader
        .upload(JSON.stringify(artifact), { rescan: opts.rescan === true })
        .finally(() => uploadLine?.done());
      upload = result.status === "inserted" ? "ok" : "exists";
      const scanUrl = new URL(result.url, uploader.base).href;
      const link = log.color.brand(scanUrl);
      const commit = artifact.meta.repo.commit;
      if (result.status === "exists") log.result(alreadyOnDashboard(commit, scanUrl, log.color));
      else if (result.replaced) log.success(`Uploaded the scan of ${shortCommit(commit)}, replacing the earlier one: ${link}`);
      else log.success(`Uploaded the scan of ${shortCommit(commit)}: ${link}`);
    } catch (err) {
      upload = "failed";
      const { message, detail } = describeUploadError(err, uploader.base);
      log.error(message, detail);
    }
  }

  return { output: artifact, upload };
}

/** The config at `configPath`, or null after printing why it can't be loaded. */
export async function loadScanConfig(configPath: string, log: Logger): Promise<ResolvedConfig | null> {
  try {
    return await loadConfig(configPath);
  } catch (err) {
    if (err instanceof ConfigError) {
      log.error(err.message, err.detail);
      return null;
    }
    throw err;
  }
}

/** The directory the scan file's paths are relative to. */
export async function scanOutputRoot(configDir: string, opts: { repoRoot?: string; cwd?: string }): Promise<string> {
  // Root for artefact paths: `repoRoot` if given, else the git toplevel if it
  // contains configDir (otherwise every path would start with `..`), else configDir.
  const gitToplevel = await readGitToplevel(configDir);
  return opts.repoRoot
    ? (isAbsolute(opts.repoRoot)
        ? opts.repoRoot
        : resolve(opts.cwd ?? process.cwd(), opts.repoRoot))
    : (gitToplevel && !relative(gitToplevel, configDir).startsWith("..")
        ? gitToplevel
        : configDir);
}

/** The workspace root, its package graph (its root package named `repoName` when the root `package.json` has no name) and the files the config includes. */
export async function readWorkspace(
  cfg: ResolvedConfig,
  outputRoot: string,
  log: Logger,
  repoName: string,
): Promise<{ workspaceRoot: string; workspaceGraph: WorkspaceGraph; files: string[] }> {
  const writer = log.quiet ? () => {} : (s: string) => process.stderr.write(s);

  // The nearest workspace root above configDir (bounded by outputRoot), so a
  // scan of a monorepo subfolder resolves against the hoisted node_modules and tsconfig.
  const workspaceRoot = findWorkspaceRoot(cfg.configDir, outputRoot) ?? cfg.configDir;
  if (workspaceRoot !== cfg.configDir) {
    writer(`Monorepo root: ${posixPath(relative(cfg.configDir, workspaceRoot))}\n`);
  }

  // Clear caches from an earlier scan in the same process, in case the filesystem changed.
  resetFindOwningPackageCache();
  const workspaceGraph = buildWorkspaceGraph(workspaceRoot, repoName);

  const files = await walkFiles(walkOptions(cfg));

  return { workspaceRoot, workspaceGraph, files };
}

/** The file walk for `cfg`: its include (`DEFAULT_INCLUDE` when it has none), exclude and gitignore, from the config's folder. */
function walkOptions(cfg: ResolvedConfig): WalkOptions {
  return { root: cfg.configDir, include: cfg.include ?? [...DEFAULT_INCLUDE], exclude: cfg.exclude, gitignore: cfg.gitignore };
}

/**
 * The error for a scan that found no file to read, naming `include` when the config has one, else the config's
 * folder, and the nested repositories that hold the only files it would read.
 */
function noFilesMessage(
  configPath: string,
  { configDir, include }: Pick<ResolvedConfig, "configDir" | "include">,
  repositories: readonly string[],
): string {
  const patterns = include === undefined ? undefined : `"include" in ${configPath} (${include.join(", ")})`;
  if (repositories.length === 0) {
    return patterns === undefined
      ? `No JavaScript, TypeScript or Vue files to scan in ${configDir}. Check "exclude" in ${configPath}, or scan from the folder that holds your source files.`
      : `No files match ${patterns}. Point it at your source files and scan again.`;
  }
  const only = patterns === undefined ? "The only source files here are in" : `${patterns} only matches files in`;
  const folders = repositories.map(posixPath);
  return folders.length === 1
    ? `${only} ${folders[0]}, which is a separate git repository. Run the scan from that folder instead.`
    : `${only} ${folders.slice(0, -1).join(", ")} and ${folders.at(-1)}, which are separate git repositories. Run the scan from each of those folders instead.`;
}

/** The scan file built from the workspace's files, checked against its format, and its stats. */
export async function scanRepository(input: {
  cfg: ResolvedConfig;
  outputRoot: string;
  workspaceRoot: string;
  workspaceGraph: WorkspaceGraph;
  files: string[];
  meta: StampedMeta;
  log: Logger;
  /** performance.now() when the scan started. */
  startedAt: number;
}): Promise<{ artifact: ScanArtifact; stats: ScanStats }> {
  const { cfg, outputRoot, workspaceRoot, workspaceGraph, files, meta, log, startedAt } = input;
  const { quiet } = log;

  // Re-base a scanRoot-relative POSIX path into outputRoot-relative POSIX.
  const rebase = (scanRel: string): string =>
    outputRoot === cfg.configDir
      ? scanRel
      : posixPath(relative(outputRoot, resolve(cfg.configDir, scanRel)));

  const writer = quiet ? () => {} : (s: string) => process.stderr.write(s);
  // Warnings about how the scan reads the repo, each printed once, hidden by --quiet like progress.
  const warned = new Set<string>();
  const scanWarning = (msg: string) => {
    if (quiet || warned.has(msg)) return;
    warned.add(msg);
    log.warn(msg);
  };
  const reportSyntaxErrors = (path: string, messages: string[]) =>
    log.warn(syntaxErrorWarning(posixPath(relative(outputRoot, path)), messages), messages.join("\n"));

  const resolveImportOpts: Parameters<typeof createImportResolver>[0] = {
    repoRoot: workspaceRoot,
    workspaceGraph,
    onWarning: (msg: string) => scanWarning(msg),
  };
  if (cfg.aliases) resolveImportOpts.aliases = cfg.aliases;
  const packageAliases = buildPackageAliasLayers(workspaceGraph, (msg) => scanWarning(msg));
  resolveImportOpts.packageAliasLayers = packageAliases.layers;
  const tsconfigPath = resolveTsconfigPath({
    configDir: cfg.configDir,
    repoRoot: workspaceRoot,
    ...(cfg.tsconfigPath !== undefined ? { tsconfigPath: cfg.tsconfigPath } : {}),
  });
  if (tsconfigPath) resolveImportOpts.tsconfigPath = tsconfigPath;
  const resolveImport = createImportResolver(resolveImportOpts);
  const collector = createDiagnosticCollector();
  const graphKeyCollector: DiagnosticCollector = {
    emit: (d) => collector.emit("filePath" in d ? { ...d, filePath: rebase(d.filePath) } : d),
    drain: collector.drain,
  };

  // Resolves an external import's leaf package and public entry.
  const lazyResolver = createLazyResolver({
    resolveImport,
    repoRoot: outputRoot,
    collector,
  });

  // Custom Elements Manifest index of every package installed in the repository.
  const cemIndex = await buildCemIndex({ root: outputRoot, configDir: cfg.configDir, gitignore: cfg.gitignore });
  for (const { packageName, manifest, problem } of cemIndex.unreadable) {
    scanWarning(
      `Couldn't read the Custom Elements Manifest of ${packageName} (${manifest} ${problem === "missing" ? "is missing" : "isn't valid JSON"}), so its tags aren't linked to it.`,
    );
  }


  const packageTsconfigs = packageAliases.tsconfigCount;
  if (tsconfigPath && statSync(tsconfigPath, { throwIfNoEntry: false })?.isFile()) {
    writer(`Path aliases: ${posixPath(relative(cfg.configDir, tsconfigPath))}\n`);
  } else if (packageTsconfigs > 0) {
    writer(packageTsconfigs === 1
      ? "Path aliases: a tsconfig file in 1 workspace package\n"
      : `Path aliases: tsconfig files in ${packageTsconfigs} workspace packages\n`);
  } else if (!tsconfigPath) {
    writer('Path aliases: no tsconfig.json found. If yours has another name, set "tsconfigPath" in scout.config.json.\n');
  }
  const isTTY = !!process.stderr.isTTY;
  const { columns } = process.stderr;
  const motion = log.styled ? log.color : undefined;
  const parseProgress = createProgress({
    total: files.length,
    writer,
    isTTY,
    label: "Reading files",
    columns,
    motion,
  });

  const localDefs: LocalDefinition[] = [];
  const declaredByFile = new Map<string, Map<string, DeclaredPropApi>>();
  // An installed Angular library's components and directives, their inputs as declared props, by `libraryEntryKey`.
  let libraryDeclared = new Map<string, DeclaredPropApi>();

  // Filled during Phase 1, so the local index and the graph share one read and
  // parse per file.
  const graphBuilder = createGraphBuilder({ moduleResolver: resolveImport, repoRoot: cfg.configDir });

  // The generated GlobalComponents declaration (Nuxt and unplugin-vue-components
  // write one) lists globally available Vue components. Problems with it become
  // diagnostics, not failures.
  const autoImports = loadGlobalComponents(cfg.configDir);
  if (autoImports !== null) {
    for (const s of autoImports.stale) {
      collector.emit({
        code: "auto-import-stale-entry",
        severity: "warning",
        filePath: autoImports.declarationPath,
        componentName: s.componentName,
        // s.target is absolute; the artefact stores repo-relative POSIX paths
        // so it stays portable across machines.
        target: posixPath(relative(outputRoot, s.target)),
      });
    }
  } else {
    const framework = detectAutoImportFramework(cfg.configDir);
    if (framework !== null) {
      const missing = {
        code: "auto-import-manifest-missing",
        severity: "warning",
        filePath: framework.expectedPath,
        detail:
          "This Nuxt app hasn't been prepared, so auto-imported components aren't counted. Run npx nuxt prepare and scan again.",
      } as const;
      collector.emit(missing);
      // Surface at scan time, not only in the artifact.
      log.warn(formatWarning(missing));
    }
  }

  // Angular files wait until every file's selectors and NgModules are known: a
  // template names its components by selector, and what it can see by scope.
  const pendingAngular: PendingAngularFile[] = [];
  const angularBootstraps: AngularBootstrapCall[] = [];
  // Parsed scripts' top-level const arrays and classes: a component's `imports` may name a const array (`ExampleImports`) instead of the classes in it.
  const scripts = new Map<string, { imports: ReturnType<typeof importsOf>; arrays: ReturnType<typeof readConstArrays>; classes: Set<string>; stars: string[] }>();

  // React's installed major version, from a file's folder: React 19 ignores a
  // function component's `defaultProps`. One lookup per folder.
  const readVersion = installedVersionReader(outputRoot);
  const reactMajorByDir = new Map<string, Promise<number | null>>();
  const reactMajorFor = (outRel: string): Promise<number | null> => {
    const dir = dirname(outRel);
    let major = reactMajorByDir.get(dir);
    if (major === undefined) {
      major = readVersion("react", outRel).then(majorVersion);
      reactMajorByDir.set(dir, major);
    }
    return major;
  };

  // ── Phase 1: read + parse + emit local definitions ──────────────────────
  let filesScanned = 0;
  for (const file of files) {
    if (!isParsable(file)) {
      parseProgress.tick();
      continue;
    }
    const relPath = posixPath(relative(cfg.configDir, file));
    // Detectors get outputRoot-relative POSIX paths, the form seeds and
    // occurrences use, so their ids join without another normalisation step.
    const outRel = rebase(relPath);
    let source: string;
    try {
      source = await readFile(file, "utf8");
    } catch {
      collector.emit({ code: "file-not-parsed", severity: "warning", filePath: outRel, reason: "couldn't read it" });
      parseProgress.tick();
      continue;
    }
    if (!source) {
      filesScanned++;
      parseProgress.tick();
      continue;
    }
    let parsed: ParsedFile;
    try {
      parsed = parseByExt(file, source, reportSyntaxErrors);
    } catch (err) {
      collector.emit({
        code: "file-not-parsed",
        severity: "warning",
        filePath: outRel,
        reason: `couldn't parse it (${oneLine(errorMessage(err))})`,
      });
      parseProgress.tick();
      continue;
    }
    filesScanned++;
    // Angular sources are `.ts`; a `.tsx`, `.jsx` or `.js` file is left to the other frameworks.
    // Only what following a const array can need is kept: a file's imports and arrays when it declares one, else
    // just its class names (a directive or pipe a list names) and `export *` sources (a barrel to look through).
    if (parsed.kind === "babel" && /\.[cm]?ts$/.test(relPath)) {
      const arrays = readConstArrays(parsed.ast);
      const { classes, stars } = readTopLevelNames(parsed.ast);
      if (arrays.size > 0 || classes.length > 0 || stars.length > 0) {
        scripts.set(relPath, { imports: arrays.size > 0 ? importsOf(parsed.ast) : [], arrays, classes: new Set(classes), stars });
      }
    }
    const angular =
      parsed.kind === "babel" && /@(Component|NgModule|Directive)\s*\(/.test(source) && importsAngularCore(parsed.ast)
        ? {
            // A directive is counted like a component wherever its selector is written, so it's held with them.
            components: [...detectAngularComponents(parsed.ast, source), ...detectAngularDirectives(parsed.ast, source)],
            modules: detectAngularModules(parsed.ast, source),
          }
        : undefined;
    if (parsed.kind === "babel" && /\b(bootstrapApplication|bootstrapModule)\s*\(/.test(source)) {
      const imports = importsOf(parsed.ast);
      for (const call of detectAngularBootstrap(parsed.ast)) angularBootstraps.push({ graphKey: relPath, ...call, imports });
    }
    if (parsed.kind === "babel" && angular !== undefined && (angular.components.length > 0 || angular.modules.length > 0)) {
      pendingAngular.push({
        graphKey: relPath,
        definitionPath: outRel,
        absPath: file,
        ...angular,
        imports: importsOf(parsed.ast),
        importedModules: importedModulesOf(parsed.ast),
      });
    } else if (parsed.kind === "babel") {
      declaredByFile.set(outRel, extractReactDeclaredProps(parsed.ast, { reactMajor: await reactMajorFor(outRel) }));
      localDefs.push(...detectWebComponents(parsed.ast, source, outRel));
      // Script mode finds Vue `defineComponent` calls in plain .ts/.js files, as
      // local-index/index.ts does for non-SFC files.
      localDefs.push(...detectVueComponents({ kind: "script", program: parsed.ast, source: parsed.source }, outRel));
      // relPath is scanRoot-relative POSIX, the form graph keys use.
      try {
        const fileBuilder = graphBuilder.beginFile(relPath);
        emitReact({
          file: relPath,
          source,
          ast: parsed.ast,
          fileBuilder,
        });
      } catch (err) {
        log.warn(`Couldn't finish reading ${file} (${errorMessage(err)}), so some uses in it may be missing.`, errorStack(err));
      }
    } else if (parsed.kind === "vue") {
      try {
        emitVueFile({
          graphBuilder,
          graphKey: relPath,
          definitionPath: outRel,
          parsed,
          onDefinitions: (definitions) => localDefs.push(...definitions),
          ...(autoImports !== null ? { resolveAutoImport: autoImports.lookup } : {}),
        });
      } catch (err) {
        log.warn(`Couldn't finish reading ${file} (${errorMessage(err)}), so some uses in it may be missing.`, errorStack(err));
      }
    }
    parseProgress.tick();
  }

  // Bounded re-export resolver pins an unparsed first-party file's identity to
  // its definition file so ids are scope-invariant between whole-repo and
  // single-app scans. Only invoked for first-party files outside the graph.
  const firstParty = (p: string): boolean => isFirstPartyPath(workspaceGraph, p);
  const boundedDefinitions = createBoundedDefinitionResolver({
    moduleResolver: resolveImport,
    firstParty,
    onWarning: (msg) => scanWarning(msg),
    onSyntaxErrors: reportSyntaxErrors,
  });
  // Angular scope and bootstrap names resolve the way React imports do: relative
  // paths, tsconfig `paths` and other aliases, then re-exports to the declaring
  // file. An import that leaves the repo is an installed package's.
  const angularRefResolver: AngularRefResolver = (fromGraphKey, specifier, imported) => {
    const target = resolveImport(resolve(cfg.configDir, fromGraphKey), specifier);
    if (target === null || !firstParty(target)) return null;
    const pinned = boundedDefinitions.resolveDefinition(target, imported, []);
    const declared = pinned !== null && "absFile" in pinned ? pinned : undefined;
    return {
      graphKey: posixPath(relative(cfg.configDir, declared?.absFile ?? target)),
      name: declared?.exportName ?? imported,
    };
  };
  if (pendingAngular.length > 0) {
    const bootstrapped = bootstrappedComponents(angularBootstraps, pendingAngular, angularRefResolver);
    for (const pending of pendingAngular) {
      localDefs.push(...angularDefinitions(pending.components, pending.definitionPath, bootstrapped.get(pending.graphKey)));
    }
    const compiler = loadAngularCompiler(cfg.configDir);
    if (compiler === null) {
      const missing = {
        code: "angular-compiler-missing",
        severity: "warning",
        filePath: "package.json",
        detail: "Angular components were found, but @angular/compiler isn't installed, so their templates weren't read. Install your dependencies and scan again.",
      } as const;
      collector.emit(missing);
      log.warn(formatWarning(missing));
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
          collector.emit(unsupported);
          log.warn(formatWarning(unsupported));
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
    const library = compiler === null ? undefined : buildAngularLibraryIndex({ configDir: cfg.configDir, specifiers: librarySpecifiers });
    libraryDeclared = libraryDeclaredApis(library, libraryShippedClassReader(cfg.configDir));
    for (const u of library?.unreadable ?? []) scanWarning(`Couldn't read the Angular components ${u.specifier} declares (${u.reason}), so its components aren't counted.`);
    const index =
      compiler === null
        ? undefined
        : buildAngularSelectorIndex(compiler, pendingAngular, library, (filePath, className, selector, message) =>
            scanWarning(
              `Couldn't read the selector "${selector}" on ${className} in ${rebase(filePath)} (${oneLine(message)}), so uses of it aren't matched.`,
            ),
          );
    const scopes = buildModuleScopes(pendingAngular, angularRefResolver, library, scripts satisfies AngularScripts);
    const templateBuilders = new Map<string, ReturnType<typeof graphBuilder.beginFile>>();
    for (const pending of pendingAngular) {
      try {
        emitAngularFile({
          graphBuilder,
          compiler,
          index,
          scopes,
          file: pending,
          templateBuilders,
          onTemplateError: (filePath, message) => scanWarning(`Couldn't read part of the template ${filePath} (${oneLine(message)}).`),
          onTemplateMissing: (filePath, templateUrl) =>
            collector.emit({ code: "angular-template-missing", severity: "warning", filePath: rebase(filePath), templateUrl }),
          onAmbiguous: (d) => collector.emit({ code: "angular-selector-ambiguous", severity: "warning", ...d, filePath: rebase(d.filePath) }),
          onOutOfScope: (d) => collector.emit({ code: "angular-not-in-scope", severity: "info", ...d, filePath: rebase(d.filePath) }),
        });
      } catch (err) {
        log.warn(`Couldn't finish reading ${pending.absPath} (${errorMessage(err)}), so some uses in it may be missing.`, errorStack(err));
      }
    }
  }

  parseProgress.done();
  const matching = startPhase({ label: "Matching uses to components…", writer, isTTY, columns, motion });
  const localIndex = buildLocalIndex(localDefs);

  // ── Resolve phase: engine walks the populated graph ──────────────────────
  const declaredIn = createDeclaredDependencyTest(workspaceGraph);
  // Repository-relative package.json that declares each package the engine
  // found declared, from the first file that asked.
  const declaringManifest = new Map<string, string>();
  const absoluteFromGraphKey = (fromFile: string): string =>
    isAbsolute(fromFile) ? fromFile : resolve(cfg.configDir, fromFile);
  const resolveOpts: ResolveOpts = {
    // Follow external aggregator barrels to the leaf package that
    // defines the export, keyed by the entry the chain crossed into it by.
    // Graph keys are configDir-relative, so they are made absolute for Node
    // resolution. The engine ignores same-package hits.
    resolveExternalLeaf: (fromFile, specifier, exportName) =>
      lazyResolver.lookupExternalLeaf(absoluteFromGraphKey(fromFile), specifier, exportName),
    collector: graphKeyCollector,
  };
  // Hooks attach at build() time so the engine's binding resolver reaches them
  // through the Graph.
  const graph = graphBuilder.build({
    firstParty,
    resolveLocalDefinition: boundedDefinitions.resolveDefinition,
    // Graph keys are configDir-relative; both predicates read absolute paths.
    isDeclaredDependency: (fromFile, packageName) => {
      const manifest = declaredIn(absoluteFromGraphKey(fromFile), packageName);
      if (manifest === null) return false;
      if (!declaringManifest.has(packageName)) {
        declaringManifest.set(packageName, declaredInPath(outputRoot, manifest));
      }
      return true;
    },
    isInstalledPackage: (fromFile, packageName) => isInstalledPackage(absoluteFromGraphKey(fromFile), packageName),
    inInstalledPackage: (fromFile, absPath) => {
      const pkg = findPackageRoot(absPath);
      return pkg !== null && isInstalledPackage(absoluteFromGraphKey(fromFile), pkg.name);
    },
  });
  const { occurrences: engineOccurrences, registry } = resolveGraph(graph, resolveOpts);

  const t1 = performance.now();

  const rawDiagnostics = collector.drain();

  // The missing-manifest warning already printed as the scan started.
  const printed = diagnosticLogLines(rawDiagnostics.filter((d) => d.code !== "auto-import-manifest-missing"));
  if (!quiet) for (const line of printed.warnings) log.warn(line);
  for (const line of printed.counts) log.detail(line);

  // Rebase absolute diagnostic filePaths to outputRoot-relative POSIX; relative
  // filePaths pass through unchanged. The warn logs above print the diagnostics
  // before this step, so absolute paths stay absolute there.
  const diagnostics = rawDiagnostics.map((d) =>
    "filePath" in d && isAbsolute(d.filePath) ? { ...d, filePath: posixPath(relative(outputRoot, d.filePath)) } : d,
  );

  // Registry entries are keyed by graph key (configDir-relative) and the roster
  // lives in output space, so rebase them before the join.
  const rebasedEntries = registry.localEntries().map((e) => ({ ...e, filePath: rebase(e.filePath) }));
  // Output-space path → graph key: the inverse of `rebase` over the graph's files.
  const graphKeyByOutputPath = new Map<string, string>();
  for (const graphKey of graph.files.keys()) graphKeyByOutputPath.set(rebase(graphKey), graphKey);
  const rosterRegistry: RosterRegistry = {
    // A file outside the graph is answered from the files the bounded
    // definition resolver parsed to pin it.
    declarationOf: (filePath, exportName) => {
      const graphKey = graphKeyByOutputPath.get(filePath);
      return graphKey === undefined
        ? boundedDefinitions.declarationOf(resolve(outputRoot, filePath), exportName)
        : registry.declarationOf(graphKey, exportName);
    },
    localEntries: () => rebasedEntries,
  };
  const seedsById = new Map(
    buildComponentSeeds(localIndex, outputRoot, workspaceGraph, rosterRegistry, meta.repo.id, declaredByFile).map(
      (seed) => [seed.id, seed],
    ),
  );
  // Project engine occurrences into output space (outputRoot-relative POSIX),
  // so the ids emitArtifact derives match the seeds built from the local index.
  // Also seed each component the engine found that has no seed yet: without
  // one it is missing from components[], and composition edges to it are
  // dropped in applyCompositionRollup.
  const outputOccurrences: EngineOccurrence[] = engineOccurrences.map((eo) => {
    // `via` is always `viaChain[0]`, so derive it from the normalised chain to
    // keep the two in sync.
    const normalisedViaChain = eo.viaChain.map((v) => normaliseVia(v, cfg.configDir, rebase));
    const via = normalisedViaChain[0] ?? normaliseVia(eo.via, cfg.configDir, rebase);
    const outputSpace = {
      // eo.filePath is a scanRoot-relative graph key.
      filePath: rebase(eo.filePath),
      via,
      viaChain: normalisedViaChain,
      ...(eo.rawOwnerComponentId !== undefined
        ? { rawOwnerComponentId: normaliseEngineLocalId(eo.rawOwnerComponentId, cfg.configDir, rebase) }
        : {}),
    };
    // An unresolved occurrence names no component, so it seeds none.
    if (eo.rawComponentId === undefined) return { ...eo, ...outputSpace };

    const normalisedComponentId = normaliseEngineLocalId(eo.rawComponentId, cfg.configDir, rebase);

    // buildComponentSeeds already seeded registry members; this covers external
    // components and local identities outside the roster.
    if (!seedsById.has(scanIdOf(normalisedComponentId, meta.repo.id))) {
      let declaration: ReturnType<RosterRegistry["declarationOf"]>;
      let declared: DeclaredPropApi | undefined;
      if (normalisedComponentId.kind === "react-component" && normalisedComponentId.source.type === "local") {
        const { filePath } = normalisedComponentId.source;
        declaration = rosterRegistry.declarationOf(filePath, normalisedComponentId.export);
        declared = declaration && declaredByFile.get(filePath)?.get(declaration.symbol);
      } else if (normalisedComponentId.kind === "angular-component" && normalisedComponentId.source.type === "external") {
        // The specifier the template's match imported it from, rebuilt from the package and its entry.
        const { package: pkg, publicEntry } = normalisedComponentId.source;
        declared = libraryDeclared.get(libraryEntryKey(publicEntry ? `${pkg}/${publicEntry}` : pkg, normalisedComponentId.export));
      }
      const definition = declaration?.loc ?? eo.definition;
      const seed = seedFor(normalisedComponentId, {
        repoId: meta.repo.id,
        workspaceGraph,
        outputRoot,
        ...(definition !== undefined ? { definition } : {}),
        ...(declared ? { declared } : {}),
      });
      seedsById.set(seed.id, seed);
    }

    return { ...eo, rawComponentId: normalisedComponentId, ...outputSpace };
  });

  // A tag's registration constructor or GlobalComponents import, denoted by
  // the engine (`denoteName`), then named as its scan-file identity names it: a
  // repository declaration or a package export.
  const attributionTargetOf = (denoted: ReturnType<typeof denoteName>): AttributionTarget | null => {
    if (denoted === null || "unresolved" in denoted) return null;
    const componentId = normaliseEngineLocalId(denoted.rawComponentId, cfg.configDir, rebase);
    const identity = toIdentity(componentId, meta.repo.id);
    if (identity.kind === "repository-declaration") {
      const { repoId, filePath, exportName } = identity;
      return { kind: "repository", repoId, filePath, exportName };
    }
    if (identity.kind === "package-export") return { kind: "package", packageName: identity.packageName };
    return null;
  };
  const resolveTarget: TargetResolver = {
    registration: (filePath, className) => {
      const graphKey = graphKeyByOutputPath.get(filePath);
      if (graphKey === undefined) return null;
      return attributionTargetOf(denoteName(graph, { kind: "binding", filePath: graphKey, symbol: className }, resolveOpts));
    },
    globalDeclaration: (declarationPath, specifier, imported) => {
      const fromFile = posixPath(relative(cfg.configDir, declarationPath));
      return attributionTargetOf(denoteName(graph, { kind: "export", fromFile, specifier, imported }, resolveOpts));
    },
  };

  // The tags installed packages declare in the typings of the modules the repo
  // imports, read only when the scan has a tag component.
  const hasTag = [...seedsById.values()].some((seed) => seed.identity.kind === "tag");
  const tagMapIndex = buildTagMapIndex(
    hasTag
      ? [...graph.files.values()].flatMap((file) => {
          const fromDir = dirname(resolve(cfg.configDir, file.filePath));
          return file.importedModules.map((specifier) => ({ fromDir, specifier }));
        })
      : [],
  );

  const scope = buildScanScope({ cfg, outputRoot, workspaceGraph, files });
  const packageReactMajor = (fromFile: string | undefined) => installedVersionReader(outputRoot)("react", fromFile).then(majorVersion);
  const artifact = await emitArtifact({
    meta: { ...meta, scope },
    repoId: meta.repo.id,
    seeds: [...seedsById.values()],
    occurrences: outputOccurrences,
    diagnostics,
    tagEvidence: tagEvidenceSources({
      localIndex,
      cemIndex,
      globalComponents: autoImports,
      tagMapIndex,
      resolveTarget,
      outputRoot,
    }),
    declaredIn: declaringManifest,
    // Scan-file paths are outputRoot-relative, so versions are read from
    // outputRoot, not cfg.configDir.
    root: outputRoot,
    readVersion: installedVersionReader(outputRoot),
    readPackageFramework: packageFrameworkReader({ root: outputRoot, declaredIn }),
    readPackageApi: packageApiReader({ cemIndex, root: outputRoot, reactMajor: packageReactMajor }),
    readPackageTypes: packageTypesReader({ configDir: cfg.configDir, root: outputRoot, reactMajor: packageReactMajor }),
    ...(scope.packages.length > 1
      ? { usedIn: (filePath: string) => findPackageOrRoot(workspaceGraph, resolve(outputRoot, filePath))?.name }
      : {}),
  });

  if (!quiet) {
    for (const d of artifact.diagnostics) if (d.code === "dependency-not-installed" || d.code === "typings-not-read") log.warn(formatWarning(d));
  }

  const validation = validateArtifact(artifact);
  if (!validation.ok) {
    const at = validation.reason === "invalid_artifact" ? validation.path : "meta.schemaVersion";
    const { bugs } = readCliPackage();
    throw new CliError(
      `Scout built a scan file that fails its own format check (at ${at}). This is a bug in Scout: please report it${bugs !== undefined ? ` at ${bugs}` : ""}.`,
      1,
    );
  }

  matching.done();
  const stats = buildScanStats({
    filesScanned,
    scanDurationMs: Math.round(t1 - startedAt),
    components: artifact.components,
    occurrences: artifact.occurrences,
  });

  return { artifact, stats };
}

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

/**
 * Whether writing to `target` lands inside `dir` (a realpath), following symbolic links
 * in the path. A link at `target` that points at nothing yet counts as outside: writing
 * would create the file wherever it points.
 */
async function writesInside(dir: string, target: string): Promise<boolean> {
  const physical = await physicalPath(target);
  if (physical === null) return false;
  const rel = relative(dir, physical);
  return rel !== ".." && !rel.startsWith(`..${sep}`) && !isAbsolute(rel);
}

/** `path` with every symbolic link in its existing part resolved, or null for a link to nothing. */
async function physicalPath(path: string): Promise<string | null> {
  try {
    return await realpath(path);
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== "ENOENT") throw err;
  }
  if ((await lstat(path).catch(() => null))?.isSymbolicLink()) return null;
  const parent = dirname(path);
  if (parent === path) return path;
  const physicalParent = await physicalPath(parent);
  return physicalParent === null ? null : join(physicalParent, basename(path));
}

/**
 * Normalise a local-source ComponentId's filePath to output space
 * (outputRoot-relative POSIX) so its hash matches the seeds built from the
 * local index.
 *
 * The engine emits either an absolute path (a relative import whose target
 * isn't a graph key) or a scanRoot-relative graph key (the usual case, and
 * always the case for owners). `rebase` expects scanRoot-relative input, so
 * an absolute path is made relative first.
 */
function normaliseEngineLocalId(
  c: import("@scoutui/reference-graph").ComponentId,
  configDir: string,
  rebase: (scanRel: string) => string,
): import("@scoutui/reference-graph").ComponentId {
  if (c.source.type !== "local") return c;
  const fp = c.source.filePath;
  const scanRel = isAbsolute(fp) ? posixPath(relative(configDir, fp)) : fp;
  return {
    ...c,
    source: { type: "local", filePath: rebase(scanRel) },
  };
}

/**
 * Project a via hop into output space. The file a `helper-call`,
 * `dynamic-map` or `prop-forward` hop names is a graph key, rebased like the
 * occurrence's own `filePath`. An absolute `specifier` is rebased too: the
 * GlobalComponents reader (scan/global-components.ts) emits absolute
 * specifiers for in-repo entries, which would otherwise leak machine-local
 * paths into the artefact. Authored specifiers are never absolute.
 */
function normaliseVia(
  v: OccurrenceVia,
  configDir: string,
  rebase: (scanRel: string) => string,
): OccurrenceVia {
  if (v.kind === "helper-call") return { ...v, calleeFile: rebase(v.calleeFile) };
  if (v.kind === "dynamic-map") return { ...v, mapLoc: { ...v.mapLoc, file: rebase(v.mapLoc.file) } };
  if (v.kind === "prop-forward") {
    return { ...v, constructionSite: { ...v.constructionSite, file: rebase(v.constructionSite.file) } };
  }
  if (!("specifier" in v) || v.specifier === undefined || !isAbsolute(v.specifier)) return v;
  const scanRel = posixPath(relative(configDir, v.specifier));
  return { ...v, specifier: rebase(scanRel) };
}

/** A version's leading major number (`19.0.0-rc.1` → 19), or `null` for none,
 *  an unreadable one, or `0.0.0-…` (React's experimental and canary builds). */
export function majorVersion(version: string | null): number | null {
  const match = version === null ? null : /^\s*v?(\d+)\./.exec(version);
  const major = match ? Number(match[1]) : 0;
  return major > 0 ? major : null;
}
