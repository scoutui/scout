/**
 * The declared props a Custom Elements Manifest gives a custom element: its
 * public fields merged with its attributes, inherited ones included, and the
 * defaults the manifest records for them.
 */
import type { Expression } from "@oxc-project/types";
import type { DeclaredProp, DeclaredPropApi } from "@scoutui/scan-format";
import { canonicalTagName } from "@scoutui/reference-graph";
import { parseByExt } from "../parse-by-ext.js";
import { readDefault, type DeclaredDefault } from "../local-index/declared-props.js";
import type { CemAttribute, CemDecl, CemJson, CemMember, CemModule } from "./cem-index.js";

/** A custom element's declaration in a manifest, and the path of the module that holds it. */
export type ManifestElement = { modulePath: string; decl: CemDecl };

/** A custom element's declared props, and each attribute whose name differs from the field it sets, attribute → field. */
export type ManifestApi = { declared: DeclaredPropApi; attributeOf: Map<string, string> };

const INHERITED_NAMES = new Set(["children", "className", "class", "style", "id", "slot", "key", "ref"]);

/**
 * Whether `name` is one every element or component takes from its platform or
 * framework, rather than a prop its own API declares: `children`,
 * `className`/`class`, `style`, `id`, `slot`, `key`, `ref`, `data-*` and
 * `aria-*` attributes, and `on` + a capital letter event handlers.
 */
export function isInheritedPropName(name: string): boolean {
  return INHERITED_NAMES.has(name) || name.startsWith("data-") || name.startsWith("aria-") || /^on[A-Z]/.test(name);
}

/** The custom element declaration `manifest` gives tag `tagName`, compared by canonical name; null when it has none. */
export function findCustomElement(manifest: CemJson, tagName: string): ManifestElement | null {
  const tag = canonicalTagName(tagName);
  for (const mod of objectsIn(manifest.modules) as CemModule[]) {
    for (const decl of objectsIn(mod.declarations) as CemDecl[]) {
      if (decl.customElement === true && typeof decl.tagName === "string" && canonicalTagName(decl.tagName) === tag) {
        return { modulePath: modulePathOf(mod.path), decl };
      }
    }
  }
  return null;
}

/**
 * What `manifest` declares for `element`.
 *
 * - **Props:** the fields that aren't `static`, `private`, `protected` or
 *   `readonly`, merged with the attributes by `fieldName`. An attribute
 *   without a `fieldName` is a prop under its own name. Names
 *   `isInheritedPropName` matches are left out.
 * - **Order:** the element's own props in manifest order, then each inherited
 *   name not already listed.
 * - **Inheritance:** the `mixins` and `superclass` the manifest declares in
 *   one of its own modules, walked depth first. A reference to another
 *   package, or to a module or declaration the manifest doesn't hold, sets
 *   `hasRest`. A reference to a built-in `HTMLElement` or `HTML…Element` ends
 *   the chain.
 * - **Defaults:** each field's or attribute's `default`, the source text of
 *   the initialiser, read as an expression (`readDefault`); the nearest in the
 *   chain wins. A prop with none takes the default of a private `_<name>`
 *   field in the chain. Text that doesn't parse as one expression gives a
 *   default with no value; a prop whose `default` no declaration records has
 *   no default fields.
 *
 * Null when no declaration in the chain has members or attributes.
 */
export function manifestApi(manifest: CemJson, element: ManifestElement): ManifestApi | null {
  const { chain, complete } = inheritanceChain(manifest, element);
  if (!chain.some((decl) => objectsIn(decl.members).length > 0 || objectsIn(decl.attributes).length > 0)) return null;

  const defaults = new Map<string, DeclaredDefault | undefined>();
  const privateDefaults = new Map<string, DeclaredDefault>();
  const attributeOf = new Map<string, string>();
  const add = (name: string, state: DeclaredDefault | undefined): void => {
    if (isInheritedPropName(name)) return;
    if (defaults.get(name) === undefined) defaults.set(name, state);
  };
  for (const decl of chain) {
    for (const member of objectsIn(decl.members) as CemMember[]) {
      const { name } = member;
      if (member.kind !== "field" || typeof name !== "string" || name.startsWith("#") || member.static === true) continue;
      const state = defaultOf(member.default);
      if (member.privacy === "private" || member.privacy === "protected") {
        if (name.startsWith("_") && state !== undefined && !privateDefaults.has(name.slice(1))) privateDefaults.set(name.slice(1), state);
        continue;
      }
      if (member.readonly === true) continue;
      add(name, state);
    }
    for (const attribute of objectsIn(decl.attributes) as CemAttribute[]) {
      const { name, fieldName } = attribute;
      if (typeof name !== "string") continue;
      const prop = typeof fieldName === "string" ? fieldName : name;
      if (isInheritedPropName(prop)) continue;
      if (prop !== name && !attributeOf.has(name)) attributeOf.set(name, prop);
      add(prop, defaultOf(attribute.default));
    }
  }

  const props: Record<string, DeclaredProp> = {};
  for (const [name, state] of defaults) props[name] = { ...(state ?? privateDefaults.get(name)) };
  return { declared: { props, hasRest: !complete }, attributeOf };
}

/**
 * `element`'s declaration, then the mixins and superclasses `manifest`
 * declares for it, depth first, each once. `complete` is false when a
 * reference leads outside the manifest.
 */
function inheritanceChain(manifest: CemJson, element: ManifestElement): { chain: CemDecl[]; complete: boolean } {
  const chain: CemDecl[] = [];
  let complete = true;
  const visit = (decl: CemDecl): void => {
    if (chain.includes(decl)) return;
    chain.push(decl);
    const references = [...objectsIn(decl.mixins), ...(decl.superclass === undefined ? [] : [decl.superclass])];
    for (const reference of references) {
      const target = referencedDecl(manifest, reference);
      if (target === "built-in") continue;
      if (target === null) complete = false;
      else visit(target);
    }
  };
  visit(element.decl);
  return { chain, complete };
}

/** Whether `name` is a platform element class: `HTMLElement` or an `HTML…Element`. */
export const isBuiltInElementClass = (name: string): boolean => /^HTML(?:[A-Z][A-Za-z]*)?Element$/.test(name);

/** The declaration a `superclass` or `mixins` entry names in `manifest`, `"built-in"` for a platform element class, or null. */
function referencedDecl(manifest: CemJson, reference: unknown): CemDecl | "built-in" | null {
  if (!isObject(reference)) return null;
  const { name, module, package: pkg } = reference;
  if (typeof name !== "string") return null;
  if (pkg !== undefined && pkg !== "global:") return null;
  if (typeof module !== "string") return module === undefined && isBuiltInElementClass(name) ? "built-in" : null;
  const path = modulePathOf(module);
  for (const mod of objectsIn(manifest.modules) as CemModule[]) {
    if (modulePathOf(mod.path) !== path) continue;
    const decl = (objectsIn(mod.declarations) as CemDecl[]).find((d) => d.name === name);
    if (decl !== undefined) return decl;
  }
  return null;
}

/** A manifest module path without a leading `/` or `./`; `""` for one that isn't a string. */
export function modulePathOf(path: unknown): string {
  return typeof path === "string" ? path.replace(/^\.?\//, "") : "";
}

/**
 * What a manifest's `default` text states: the initialiser's source text,
 * single-quoted (`'medium'`) or double-quoted (`"\"Default\""`), read with
 * `readDefault`, so `"undefined"` says there's none. Text that isn't one
 * expression gives a default with no value. Undefined, for not read, when
 * there's no text.
 */
function defaultOf(text: unknown): DeclaredDefault | undefined {
  if (typeof text !== "string" || text.trim() === "") return undefined;
  const expression = parseExpression(text);
  return expression === null ? { hasDefault: true } : readDefault(expression);
}

/** `text` parsed as a single JavaScript expression, or null. */
function parseExpression(text: string): Expression | null {
  let failed = false;
  try {
    const parsed = parseByExt("default.js", `(${text}\n)`, () => {
      failed = true;
    });
    if (failed || parsed.kind !== "babel" || parsed.ast.body.length !== 1) return null;
    const [statement] = parsed.ast.body;
    if (statement?.type !== "ExpressionStatement") return null;
    let expression = statement.expression;
    while (expression.type === "ParenthesizedExpression") expression = expression.expression;
    return expression;
  } catch {
    return null;
  }
}

function isObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

/** The objects in `value` when it's an array; none otherwise. */
function objectsIn(value: unknown): Record<string, unknown>[] {
  return Array.isArray(value) ? value.filter(isObject) : [];
}
