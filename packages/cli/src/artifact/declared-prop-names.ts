import type { Occurrence } from "@scoutui/scan-format";
import { camelize, eventOfListenerProp, listenerPropOf } from "@scoutui/parser-vue";
import type { ComponentRow } from "../rollup.js";
import { adapterById } from "../adapters/registry.js";

/**
 * The declared name a row's component receives a written prop under, and, for a Vue component, a listener. A Vue
 * component's `undeclaredEvent` is the event an undeclared listener prop binds.
 */
type DeclaredNames = {
  prop: (name: string) => string | undefined;
  listener?: (event: string) => string | undefined;
  undeclaredEvent?: (name: string) => string | undefined;
};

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
 * both as written. A Vue component also gets a listener as a prop when
 * it declares the name Vue passes it under (`listenerPropOf`), so `@close` on
 * a component that declares `onClose` is recorded as an `onClose` prop
 * rather than a `close` event, once even when the use also writes
 * `:on-close`. The reverse holds too: a prop Vue passes as a listener (`on`
 * and then anything but a lowercase letter, as `onOk`, `on-ok` and
 * `onUpdate:open` are) that the component doesn't declare is recorded as the
 * event it binds (`eventOfListenerProp`), so `h(Modal, { onRowClick })` is
 * recorded as a `row-click` event, once even when the use also writes
 * `@row-click`. Any other attribute the component doesn't declare falls
 * through as written, and so does every prop of a component with no declared
 * API or of another framework.
 */
export function withDeclaredPropNames(occurrences: readonly Occurrence[], rows: readonly ComponentRow[]): Occurrence[] {
  const declaredNamesOf = new Map<string, DeclaredNames>();
  for (const row of rows) {
    // A framework whose adapter normalises written names (Vue's `foo-bar` is the prop `fooBar`), or a shipped
    // `props` option, which the same rules read.
    const normalise = adapterById(row.framework)?.normalisePropName ?? (row.declared?.source === "propsOption" ? camelize : undefined);
    if (row.declared !== undefined && normalise !== undefined) {
      const declared = new Set(Object.keys(row.declared.props));
      const ifDeclared = (name: string) => (declared.has(name) ? name : undefined);
      declaredNamesOf.set(row.id, {
        prop: (name) => ifDeclared(normalise(name)),
        listener: (event) => ifDeclared(listenerPropOf(event)),
        undeclaredEvent: (name) => (declared.has(normalise(name)) ? undefined : eventOfListenerProp(name)),
      });
    } else if (row.attributeOf !== undefined && row.attributeOf.size > 0) {
      const { attributeOf } = row;
      declaredNamesOf.set(row.id, { prop: (name) => attributeOf.get(name) });
    }
  }
  return occurrences.map((o) => {
    const names = o.resolution.status === "resolved" ? declaredNamesOf.get(o.resolution.componentId) : undefined;
    if (names === undefined) return o;
    const renamed = (name: string): string => {
      const declared = names.prop(name);
      return declared !== undefined && declared !== name && !(declared in o.props) ? declared : name;
    };
    const listened = new Set((o.events ?? []).map(listenerPropOf));
    const props: Occurrence["props"] = {};
    const moved: string[] = [];
    for (const [name, value] of Object.entries(o.props)) {
      const event = names.undeclaredEvent?.(name);
      if (event === undefined) props[renamed(name)] = value;
      else if (!listened.has(listenerPropOf(event))) {
        listened.add(listenerPropOf(event));
        moved.push(event);
      }
    }
    const events: string[] = [];
    for (const event of o.events ?? []) {
      const listener = names.listener?.(event);
      if (listener === undefined) events.push(event);
      else props[listener] = { tier: "dynamic" };
    }
    events.push(...moved);
    const sameProps = Object.keys(props).length === Object.keys(o.props).length && Object.keys(props).every((name) => name in o.props);
    if (events.length === (o.events?.length ?? 0) && sameProps) return o;
    if (events.length > 0) return { ...o, props, events };
    const { events: _events, ...withoutEvents } = o;
    return { ...withoutEvents, props };
  });
}
