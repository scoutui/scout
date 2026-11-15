import type { ComponentApiUsage, ComponentDetailHead, DeclaredMeta, PackageSource, PackageSourceSuggestion, PropUsage } from "./dto.js";
import { declaredPropCounts, markDeclaredProps, type ObservedProp } from "./read-models.js";

/** A component of a package's source repo, declared in that repo, that a use of the package could name. */
export type SourceCandidate = { componentId: string; exportName: string; filePath: string };

/** A component of the source repo with its declared API: the fields of its detail head that list its declared props. */
export type DeclaringHead = Pick<ComponentDetailHead, "hasDeclaredApi" | "hasRest"> & { props: Pick<PropUsage, "name" | "status" | "declared">[] };

type UsingHead = Pick<ComponentDetailHead, "props">;

/** A source repo's declared API for one component: the repo, and the declaring component's head. */
export type SourceDeclaredApi = { repoId: string; head: DeclaringHead };

/** A package export a repo uses: its export name, and the entry it is imported from (`""` for the package root). */
export type PackageUse = { exportName: string; publicEntry: string };

/** A path's last segment without its extensions: `src/Button.tsx` → `Button`. */
function stem(path: string): string {
  const base = path.split("/").filter(Boolean).pop() ?? "";
  const dot = base.indexOf(".");
  return dot > 0 ? base.slice(0, dot) : base;
}

/** The name a default export's file gives it: the file's stem, or its folder's for an `index` file. */
function defaultExportName(filePath: string): string {
  const name = stem(filePath);
  return name === "index" ? stem(filePath.split("/").slice(0, -1).join("/")) : name;
}

/**
 * The source repo's component that a package export is.
 * - A named export (`import { Button } from "@acme/ui"`): the component declared under that name, as a package's
 *   index re-exports it (`export { Button } from "./Button"`), else a default export in a file named `Button`.
 * - A default import (`import Modal from "@acme/ui/modal"`): a default export whose file (or, for an `index` file, its
 *   folder) has the entry's last segment as its name, ignoring case. Never by name, and never from the package root.
 * Null when no candidate matches, or more than one does.
 */
export function matchSourceComponent(use: PackageUse, candidates: readonly SourceCandidate[]): SourceCandidate | null {
  const defaults = candidates.filter(c => c.exportName === "default");
  let matches: SourceCandidate[];
  if (use.exportName === "default") {
    const entry = stem(use.publicEntry).toLowerCase();
    matches = entry === "" || entry === "index" ? [] : defaults.filter(c => defaultExportName(c.filePath).toLowerCase() === entry);
  } else {
    const named = candidates.filter(c => c.exportName === use.exportName);
    matches = named.length > 0 ? named : defaults.filter(c => defaultExportName(c.filePath) === use.exportName);
  }
  return matches.length === 1 ? (matches[0] ?? null) : null;
}

/** The declared props in a detail head, by name, or null when the head has no declared API. */
export function declaredPropsOf(head: DeclaringHead): Map<string, DeclaredMeta> | null {
  if (!head.hasDeclaredApi) return null;
  return new Map(head.props.flatMap(p => (p.status === "used" || p.status === "unused") && p.declared ? [[p.name, p.declared] as const] : []));
}

function observedProps(head: UsingHead): ObservedProp[] {
  return head.props.filter(p => p.status !== "unused").map(({ status: _status, declared: _declared, ...observed }) => observed);
}

/**
 * A using component's declared-prop counts against the source repo's declared API, from the names of the props its
 * calls pass: what its list row shows.
 */
export function sourceApiUsage(passed: readonly string[], source: DeclaringHead): ComponentApiUsage | null {
  const declared = declaredPropsOf(source);
  if (declared === null) return null;
  const observed = passed.map((name): ObservedProp => ({ name, written: [], references: [], dynamicCount: 0, omittedCount: 0, truncatedWrittenCount: 0 }));
  const { declaredCount, neverUsedCount } = declaredPropCounts(markDeclaredProps(observed, declared));
  return { declaredCount, neverUsedCount };
}

/**
 * A using component's detail head with the source repo's declared API in place of its own: each prop it passes
 * marked used or undeclared, each declared prop it never passes added as unused, the counts to match, and the repo
 * the API came from. The head as it was when the source has no declared API.
 */
export function withSourceDeclaredApi<H extends UsingHead & Pick<ComponentDetailHead, "hasDeclaredApi" | "hasRest" | "summary">>(head: H, source: SourceDeclaredApi): H {
  const declared = declaredPropsOf(source.head);
  if (declared === null) return head;
  const props = markDeclaredProps(observedProps(head), declared);
  return {
    ...head,
    hasDeclaredApi: true,
    hasRest: source.head.hasRest,
    declaredIn: source.repoId,
    props,
    summary: { ...head.summary, apiUsage: declaredPropCounts(props) },
  };
}

/**
 * The packages to suggest marking a repo the source of: those its latest scan declares components of (`declared`)
 * that another repo's latest scan imports, and that no repo is marked the source of yet (`sources`).
 */
export function packageSourceSuggestions(declared: readonly PackageSourceSuggestion[], sources: readonly PackageSource[]): PackageSourceSuggestion[] {
  const marked = new Set(sources.map(source => source.packageName));
  return declared.filter(p => p.repoCount > 0 && !marked.has(p.packageName));
}
