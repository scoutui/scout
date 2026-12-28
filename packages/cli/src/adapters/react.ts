/**
 * Every script file no earlier adapter claimed. Besides React components, it indexes the web components and Vue
 * `defineComponent` calls a script declares.
 */
import { dirname } from "node:path";
import { emitReact } from "@scoutui/parser-react";
import { extractReactDeclaredProps } from "../local-index/declared-props.js";
import { detectVueComponents } from "../local-index/detect-vue.js";
import { detectWebComponents } from "../local-index/detect-wc.js";
import { parseScriptFile, SCRIPT_EXTENSIONS } from "../parse-by-ext.js";
import { isFrameworkRootPath } from "../scan/framework-root.js";
import { installedVersionReader, majorVersion } from "../scan/stamp-version.js";
import type { FrameworkAdapter } from "./adapter.js";

export const reactAdapter: FrameworkAdapter = {
  manifest: {
    id: "react",
    model: "jsx",
    extensions: [...SCRIPT_EXTENSIONS],
    packageApi: ["wrapper-tags", "props-option", "prop-types", "wrapper-events"],
  },
  parse: parseScriptFile,
  claim: (file) => file.parsed.kind === "babel",
  indexLibraries({ outputRoot }) {
    // React 19 ignores a function component's `defaultProps`, so declared props depend on the installed major.
    const readVersion = installedVersionReader(outputRoot);
    const reactMajor = (fromFile: string | undefined) => readVersion("react", fromFile).then(majorVersion);
    const majorByFolder = new Map<string, Promise<number | null>>();
    const reactMajorFor = (definitionPath: string) => {
      const folder = dirname(definitionPath);
      let major = majorByFolder.get(folder);
      if (major === undefined) {
        major = reactMajor(definitionPath);
        majorByFolder.set(folder, major);
      }
      return major;
    };
    return { reactMajorFor, packageReactMajor: reactMajor };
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
