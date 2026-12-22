import { parseCompoundExport } from "./compound-export.js";
import type { Identity } from "./schema.js";

/**
 * The name Scout shows for a component, on the dashboard and in the scan summary. A package's default export
 * (exportName "default") is named after the last segment of its public entry (`next/link` → "link"), or the package
 * name at the root entry. A compound member of a default export (`default.Header`) keeps its member chain after that
 * name: `Modal.Header`. An AEM Core Component, exported by its resource path and version (`teaser/v2`,
 * `form/text/v2`; a JavaScript export name never holds a slash), reads as words and its version: "Teaser v2",
 * "Form Text v2". A tag is its tag name.
 */
export function displayNameOf(c: { identity: Identity }): string {
  const id = c.identity;
  if (id.kind === "tag") return id.tagName;
  if (id.kind === "package-export") {
    const { root, path, isCompound } = parseCompoundExport(id.exportName);
    if (root === "default") {
      const base = id.publicEntry.split("/").filter(Boolean).pop() ?? id.packageName;
      return isCompound ? `${base}.${path.join(".")}` : base;
    }
    const versioned = /^([a-z0-9][a-z0-9/-]*)\/(v\d+)$/.exec(id.exportName);
    if (versioned?.[1] !== undefined) {
      const words = versioned[1].split(/[/-]/).filter(Boolean).map((w) => w.charAt(0).toUpperCase() + w.slice(1));
      return `${words.join(" ")} ${versioned[2]}`;
    }
  }
  return id.exportName;
}
