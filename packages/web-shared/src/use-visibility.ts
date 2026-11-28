import { isKind, type Credit, type TraceStep } from "@scoutui/scan-format";

/**
 * What can pass a use props it doesn't write: a spread (`{...rest}`), or the call or wrapper the component is handed
 * to, by name (`useModal`, `withTheme`). A use with none of these is fully seen: the props it writes are all it passes.
 */
export type UnseenBy = { kind: "spread" } | { kind: "via"; callee: string };

/** A use as the scan file and the stored occurrence row both describe it. */
export type UseShape = { propNames: Iterable<string>; credit: Credit; trace: readonly TraceStep[] };

const SPREAD: UnseenBy = { kind: "spread" };

/**
 * What can pass the use props it doesn't write, or null for a fully seen use. A spread comes first, then the call the
 * component is passed to, then the outermost wrapper. Every wrapper counts, marked `mayAddProps` or not.
 */
export function unseenBy(use: UseShape): UnseenBy | null {
  for (const name of use.propNames) if (name.startsWith("...")) return SPREAD;
  if (isKind(use.credit, "argument")) return { kind: "via", callee: use.credit.callee };
  for (const step of use.trace) if (isKind(step, "hoc")) return { kind: "via", callee: step.callee };
  return null;
}

/**
 * Why a declared prop no use names may still be passed: a use Scout doesn't fully see may pass it, uses of the package
 * component with the declaration's package and export name may pass it, or Scout didn't read its default.
 */
export type PossiblyUnusedReason = "unseen-uses" | "package-uses" | "unread-default";

/**
 * Why a declared prop no use names is possibly unused, the first that applies in this order; null when none does, so
 * the prop is unused. `hasDefault` is null when the scan didn't read the prop's default.
 */
export function possiblyUnusedReason(facts: { unseenCount: number; packageComponentId: string | null; hasDefault: boolean | null }): PossiblyUnusedReason | null {
  if (facts.unseenCount > 0) return "unseen-uses";
  if (facts.packageComponentId !== null) return "package-uses";
  if (facts.hasDefault === null) return "unread-default";
  return null;
}
