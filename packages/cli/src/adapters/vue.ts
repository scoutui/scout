/**
 * Vue single-file components: the SFC parse, the component each file defines,
 * its template's uses, and the components Nuxt or unplugin-vue-components make
 * available without an import. `defineComponent` calls in plain script files
 * are the React adapter's (it reads every script file).
 */
import { relative } from "node:path";
import { camelize } from "@scoutui/parser-vue";
import { posixPath } from "@scoutui/reference-graph";
import { emitVueFile } from "../emit-vue-file.js";
import { parseVueFile } from "../parse-by-ext.js";
import { detectAutoImportFramework, loadGlobalComponents } from "../scan/global-components.js";
import type { FrameworkAdapter } from "./adapter.js";

export const vueAdapter: FrameworkAdapter = {
  manifest: {
    id: "vue",
    model: "template",
    extensions: [".vue"],
    packageApi: ["wrapper-tags", "props-option"],
  },
  parse: parseVueFile,
  claim: (file) => file.parsed.kind === "vue",
  indexLibraries({ scanRoot, outputRoot, emitDiagnostic, warn }) {
    // The generated GlobalComponents declaration (Nuxt and unplugin-vue-components
    // write one) lists globally available Vue components. Problems with it become
    // diagnostics, not failures.
    const autoImports = loadGlobalComponents(scanRoot);
    if (autoImports !== null) {
      for (const s of autoImports.stale) {
        emitDiagnostic({
          code: "auto-import-stale-entry",
          severity: "warning",
          filePath: autoImports.declarationPath,
          componentName: s.componentName,
          // s.target is absolute; the artefact stores repo-relative POSIX paths
          // so it stays portable across machines.
          target: posixPath(relative(outputRoot, s.target)),
        });
      }
      return { resolveAutoImport: autoImports.lookup, globalComponents: autoImports };
    }
    const framework = detectAutoImportFramework(scanRoot);
    if (framework !== null) {
      const missing = {
        code: "auto-import-manifest-missing",
        severity: "warning",
        filePath: framework.expectedPath,
        detail:
          "This Nuxt app hasn't been prepared, so auto-imported components aren't counted. Run npx nuxt prepare and scan again.",
      } as const;
      emitDiagnostic(missing);
      // Surface at scan time, not only in the artifact.
      warn(missing);
    }
    return {};
  },
  emit(file, graph, services, define) {
    if (file.parsed.kind !== "vue") return;
    emitVueFile({
      graphBuilder: graph,
      graphKey: file.graphKey,
      definitionPath: file.definitionPath,
      parsed: file.parsed,
      onDefinitions: define,
      ...(services.resolveAutoImport !== undefined ? { resolveAutoImport: services.resolveAutoImport } : {}),
    });
  },
  normalisePropName: camelize,
};
