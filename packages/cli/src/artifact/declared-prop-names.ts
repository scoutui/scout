import type { Occurrence } from "@scoutui/scan-format";
import { camelize } from "@scoutui/parser-vue";
import type { ComponentRow } from "../rollup.js";

/**
 * The occurrences with each written prop named as the component receives it.
 * A Vue component gets a declared prop under its camelCase name whichever case
 * the template writes it in, so `is-preview` on a component that declares
 * `isPreview` is recorded as `isPreview`. That includes a package component
 * whose props come from a Vue `props` option (`source: "propsOption"`) on a
 * React row, as a Vue component first met in an `h()` call is. A tag gets an
 * attribute under the
 * declared prop it sets (`attributeOf`), so `full-width` is recorded as
 * `fullWidth`. Either way, a use that also writes the declared name keeps
 * both as written. An attribute the component doesn't declare falls through
 * as written, and so does every prop of a component with no declared API or
 * of another framework.
 */
export function withDeclaredPropNames(occurrences: readonly Occurrence[], rows: readonly ComponentRow[]): Occurrence[] {
  const declaredNameOf = new Map<string, (name: string) => string | undefined>();
  for (const row of rows) {
    if (row.declared !== undefined && (row.framework === "vue" || row.declared.source === "propsOption")) {
      const declared = new Set(Object.keys(row.declared.props));
      declaredNameOf.set(row.id, (name) => {
        const camel = camelize(name);
        return declared.has(camel) ? camel : undefined;
      });
    } else if (row.attributeOf !== undefined && row.attributeOf.size > 0) {
      const { attributeOf } = row;
      declaredNameOf.set(row.id, (name) => attributeOf.get(name));
    }
  }
  return occurrences.map((o) => {
    const declaredName = o.resolution.status === "resolved" ? declaredNameOf.get(o.resolution.componentId) : undefined;
    if (declaredName === undefined) return o;
    const renamed = (name: string): string => {
      const declared = declaredName(name);
      return declared !== undefined && declared !== name && !(declared in o.props) ? declared : name;
    };
    if (!Object.keys(o.props).some((name) => renamed(name) !== name)) return o;
    return { ...o, props: Object.fromEntries(Object.entries(o.props).map(([name, value]) => [renamed(name), value])) };
  });
}
