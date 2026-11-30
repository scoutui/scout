/**
 * Reads the props a Vue component in an installed package's shipped
 * JavaScript declares in its `props` option.
 */
import type { Node, ObjectExpression } from "@oxc-project/types";
import { isHandlerName } from "@scoutui/reference-graph";
import type { DeclaredPropApi } from "@scoutui/scan-format";
import { objectRuntimeToDeclared, staticKeyName, statesDefault, withDefaultState } from "../local-index/declared-props.js";
import { unwrapParens, type ShippedModules, type ShippedValue } from "./shipped-module.js";

/** How many calls and bindings are followed to reach a component or its props object. */
const MAX_DEPTH = 8;

/**
 * The declared API the `props` option of the Vue component `value` holds
 * gives; null when `value` isn't such a component, or its `props` option
 * can't be read or declares no props.
 *
 * - **The component** is an object with a `props` key: `value` itself, the
 *   options of `defineComponent(setup, options)`, or what the first argument
 *   of a call holds, as `defineComponent({…})` and install helpers such as
 *   `withInstall(Button)` pass it. The callee isn't looked at.
 * - **The `props` option** is read with `objectRuntimeToDeclared`: names,
 *   `required` and defaults. An object literal is reached through bindings,
 *   through a call with no arguments to a module-level function that only
 *   returns one (`cardProps()`), and through a call with one as its only
 *   argument (`buildProps({…})`). That call may add defaults, so a prop read
 *   through it without one has its default unread. Spreads are followed the
 *   same way.
 * - **Inherited props:** a component with `mixins` or `extends` gets props the
 *   scan can't list, so it sets `hasRest`.
 * - **Listeners:** a prop named like a listener (`onClose`) receives what a
 *   use writes as `@close`, which the scan records as an event, so its
 *   default fields are left out.
 */
export function readShippedPropsOption(modules: ShippedModules, value: ShippedValue): DeclaredPropApi | null {
  const options = componentOptions(modules, value, 0);
  if (options === null) return null;
  const { properties } = options.object;
  const option = properties.find((p) => isKey(p, "props"));
  if (option?.type !== "Property") return null;
  const declared = readProps(modules, { file: options.file, node: option.value }, 0);
  if (declared === null || Object.keys(declared.props).length === 0) return null;
  const inherits = properties.some((p) => isKey(p, "mixins") || isKey(p, "extends"));
  const props: DeclaredPropApi["props"] = {};
  for (const [name, prop] of Object.entries(declared.props)) props[name] = isHandlerName(name) ? withDefaultState(prop, {}) : prop;
  return { props, hasRest: declared.hasRest || inherits };
}

/** Whether `property` is a `key:` property, not a spread or a computed key. */
const isKey = (property: ObjectExpression["properties"][number], key: string): boolean => property.type === "Property" && staticKeyName(property) === key;

/** The component options object `value` holds or passes on, and its file (see `readShippedPropsOption`); null when none is found. */
function componentOptions(modules: ShippedModules, value: ShippedValue, depth: number): { file: string; object: ObjectExpression } | null {
  const node = unwrapParens(value.node);
  if (node.type === "ObjectExpression") return { file: value.file, object: node };
  if (node.type !== "CallExpression" || depth >= MAX_DEPTH) return null;
  const [first, second] = node.arguments;
  if (first === undefined || first.type === "SpreadElement") return null;
  if ((first.type === "ArrowFunctionExpression" || first.type === "FunctionExpression") && second?.type === "ObjectExpression") {
    return componentOptions(modules, { file: value.file, node: second }, depth + 1);
  }
  const next = first.type === "Identifier" ? modules.bindingValue(value.file, first.name) : { file: value.file, node: first };
  return next === null ? null : componentOptions(modules, next, depth + 1);
}

/** The declared API the props object `value` holds gives (see `readShippedPropsOption`); null when it isn't one the scan can read. */
function readProps(modules: ShippedModules, value: ShippedValue, depth: number): DeclaredPropApi | null {
  const node = unwrapParens(value.node);
  if (depth >= MAX_DEPTH) return null;
  if (node.type === "ObjectExpression") {
    return objectRuntimeToDeclared(node, (argument) => readProps(modules, { file: value.file, node: argument }, depth + 1));
  }
  if (node.type === "Identifier") {
    const bound = modules.bindingValue(value.file, node.name);
    return bound === null ? null : readProps(modules, bound, depth + 1);
  }
  if (node.type !== "CallExpression") return null;
  if (node.arguments.length === 0 && node.callee.type === "Identifier") {
    const fn = modules.bindingValue(value.file, node.callee.name);
    const returned = fn === null ? null : returnedExpression(fn.node);
    return fn === null || returned === null ? null : readProps(modules, { file: fn.file, node: returned }, depth + 1);
  }
  const [only] = node.arguments;
  if (node.arguments.length !== 1 || only === undefined || only.type === "SpreadElement") return null;
  const declared = readProps(modules, { file: value.file, node: only }, depth + 1);
  if (declared === null) return null;
  const props: DeclaredPropApi["props"] = {};
  for (const [name, prop] of Object.entries(declared.props)) props[name] = statesDefault(prop) ? prop : withDefaultState(prop, {});
  return { ...declared, props };
}

/** The expression a function with no parameters only returns: an arrow's body, or a body that's a single `return`; null for anything else. */
function returnedExpression(node: Node): Node | null {
  if ((node.type !== "ArrowFunctionExpression" && node.type !== "FunctionExpression" && node.type !== "FunctionDeclaration") || node.params.length > 0) return null;
  const body = node.body;
  if (body === null) return null;
  if (body.type !== "BlockStatement") return body;
  const [only] = body.body;
  return body.body.length === 1 && only?.type === "ReturnStatement" && only.argument !== null ? only.argument : null;
}
