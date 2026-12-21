/**
 * React, and everything else written as script files: the fallthrough for a
 * parsed script that no earlier adapter claimed. Besides React components it
 * indexes web components and Vue `defineComponent` calls declared in plain
 * .ts/.js files, as the local index does for non-SFC files.
 */
import { emitReact } from "@scoutui/parser-react";
import { extractReactDeclaredProps } from "../local-index/declared-props.js";
import { detectVueComponents } from "../local-index/detect-vue.js";
import { detectWebComponents } from "../local-index/detect-wc.js";
import { isFrameworkRootPath } from "../scan/framework-root.js";
import { parseScriptFile } from "../parse-by-ext.js";
import { dirname } from "node:path";
import { installedVersionReader, majorVersion } from "../scan/stamp-version.js";
import type { FrameworkAdapter } from "./adapter.js";

export const reactAdapter: FrameworkAdapter = {
  manifest: {
    id: "react",
    model: "jsx",
    extensions: [".tsx", ".jsx", ".ts", ".js", ".mts", ".mjs", ".cts", ".cjs"],
    packageApi: ["wrapper-tags", "props-option", "prop-types", "wrapper-events"],
  },
  parse: parseScriptFile,
  claim: (file) => file.parsed.kind === "babel",
  indexLibraries({ outputRoot }) {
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
    const packageReactMajor = (fromFile: string | undefined) => installedVersionReader(outputRoot)("react", fromFile).then(majorVersion);
    return { reactMajorFor, packageReactMajor };
  },
  async indexLocal(file, services) {
    if (file.parsed.kind !== "babel") return { definitions: [] };
    const { ast } = file.parsed;
    const reactMajor = services.reactMajorFor ? await services.reactMajorFor(file.definitionPath) : null;
    return {
      declaredProps: extractReactDeclaredProps(ast, { reactMajor }),
      definitions: [
        ...detectWebComponents(ast, file.source, file.definitionPath),
        ...detectVueComponents({ kind: "script", program: ast, source: file.parsed.source }, file.definitionPath),
      ],
    };
  },
  emit(file, graph) {
    if (file.parsed.kind !== "babel") return;
    emitReact({ file: file.graphKey, source: file.source, ast: file.parsed.ast, fileBuilder: graph.beginFile(file.graphKey) });
  },
  isEntryPoint: isFrameworkRootPath,
};
