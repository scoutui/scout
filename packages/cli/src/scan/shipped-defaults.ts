/**
 * Reads the defaults an element's shipped class sets for its fields, the
 * fields Lit's query decorators set, and whether its whole class chain could
 * be read, so a prop nothing assigns can be said to have no default.
 */
import type { Class, Expression, Function as OxcFunction, ArrowFunctionExpression, Node } from "@oxc-project/types";
import { walk } from "oxc-walker";
import { packageNameFromSpecifier } from "@scoutui/reference-graph";
import { readDefault, readLiteralValue, staticKeyName, type DeclaredDefault } from "../local-index/declared-props.js";
import { isBuiltInElementClass } from "./manifest-props.js";
import { isClassNode, unwrapParens, type ShippedModules, type ShippedValue } from "./shipped-module.js";

/** What an element's class chain says about its fields. */
export type ShippedClass = {
  /** Field → the default the chain sets: a literal, or `hasDefault: true` for another value. The class nearest the element wins. */
  defaults: Map<string, DeclaredDefault>;
  /** Fields the chain assigns other than as a default: in a method, inside a nested block or function, or with an operator such as `??=`. */
  assignedElsewhere: Set<string>;
  /** Fields a class in the chain defines a getter, setter or `accessor` for. */
  accessors: Set<string>;
  /** Fields a Lit query decorator sets. The class nearest the element that decorates the field wins. */
  queries: Set<string>;
  /** Whether every class in the chain was read, up to a built-in `HTMLElement` or `HTML…Element`, or a class that extends nothing. */
  chainRead: boolean;
};

/** How to read a class: `signalInputs` reads an Angular signal input's field, `x = input(v, …)` or `model(v)`, as setting `v`, and `input()` or `input.required(…)` as setting none. */
export type ShippedClassOptions = { signalInputs?: boolean };

/**
 * The default the chain gives field `name`: the one it sets; else, when the
 * whole chain was read and nothing else assigns the field or defines an
 * accessor for it, `hasDefault: false`; else undefined, unread.
 */
export function shippedDefaultOf(shipped: ShippedClass, name: string): DeclaredDefault | undefined {
  const set = shipped.defaults.get(name);
  if (set !== undefined) return set;
  return shipped.chainRead && !shipped.accessors.has(name) && !shipped.assignedElsewhere.has(name) ? { hasDefault: false } : undefined;
}

/** One class's part of a `ShippedClass`, the fields it declares with no value, which undo a default an ancestor set, and the fields it decorates (see `decoratedFields`). */
type ClassRead = Omit<ShippedClass, "chainRead" | "queries"> & { cleared: Set<string>; decorated: Map<string, boolean>; read: boolean };

/** The most classes one chain walks before giving up as unread. */
const MAX_CHAIN = 32;

/**
 * What the class `value` holds, and each class it extends, say about its
 * fields. Null when `value` isn't a class.
 *
 * - **Defaults:** a field's initialiser, or a top-level `this.x = …` in the
 *   constructor, including one item of a comma sequence such as
 *   `super(...arguments), this.size = y.size`. A literal, including the `!1`
 *   and `-1` a minifier writes, is the default. `obj.key`, where `obj` is an
 *   object literal the module binds or imports, reads that key's value.
 *   Another value gives `hasDefault: true`. A field with no value,
 *   `undefined` or `void 0` sets no default, and undoes one an ancestor set.
 * - **Elsewhere:** any other `this.x` assignment, and a `static properties`
 *   entry with a `value`.
 * - **Unread chain:** in a constructor, a computed `this[k] =`,
 *   `Object.assign(this, …)` or `Object.defineProperty(this, …)`; or a
 *   superclass that isn't a class this module binds or imports, a call to a
 *   mixin function whose returned class extends its first parameter, or a
 *   built-in element class the module doesn't bind. Outside constructors, a
 *   computed assignment is ignored, and so are decorators other than Lit's
 *   query decorators.
 * - **Queries:** see `decoratedFields`.
 * - **Signal inputs,** with `options.signalInputs`: a value that calls
 *   `input` or `model` imported from `@angular/core` (or through a namespace
 *   import of it) sets its first argument, read as above; with no argument,
 *   or as `input.required(…)`, it sets none.
 */
export function readShippedClass(modules: ShippedModules, value: ShippedValue, options: ShippedClassOptions = {}): ShippedClass | null {
  if (!isClassNode(value.node)) return null;
  const reads: ClassRead[] = [];
  const seen = new Set<Node>();
  let chainRead = true;
  let current: ShippedValue | null = value;
  let superClass: { file: string; expr: Expression | null } = { file: value.file, expr: value.node.superClass };
  while (current !== null) {
    const cls = current.node as Class;
    seen.add(cls);
    reads.push(readClass(modules, current.file, cls, options));
    if (superClass.expr === null) break;
    const step = superStep(modules, superClass.file, superClass.expr);
    if (step === "built-in") break;
    if (step === null || seen.has(step.cls.node) || reads.length >= MAX_CHAIN) {
      chainRead = false;
      break;
    }
    current = step.cls;
    superClass = step.next;
  }

  const result: ShippedClass = { defaults: new Map(), assignedElsewhere: new Set(), accessors: new Set(), queries: new Set(), chainRead };
  for (const read of reads.reverse()) {
    for (const name of read.cleared) if (result.defaults.delete(name)) result.assignedElsewhere.add(name);
    for (const [name, state] of read.defaults) result.defaults.set(name, state);
    for (const name of read.assignedElsewhere) result.assignedElsewhere.add(name);
    for (const name of read.accessors) result.accessors.add(name);
    for (const [name, isQuery] of read.decorated) {
      if (isQuery) result.queries.add(name);
      else result.queries.delete(name);
    }
    if (!read.read) result.chainRead = false;
  }
  return result;
}

type SuperStep = { cls: ShippedValue; next: { file: string; expr: Expression | null } };

/** The class `expr`, a superclass written in `file`, names, and the superclass after it; `"built-in"` for a platform element class; null when it can't be read. */
function superStep(modules: ShippedModules, file: string, expr: Expression): SuperStep | "built-in" | null {
  const node = unwrapParens(expr);
  if (isClassNode(node)) return { cls: { file, node }, next: { file, expr: node.superClass } };
  if (node.type === "Identifier") {
    if (!modules.isBound(file, node.name)) return isBuiltInElementClass(node.name) ? "built-in" : null;
    const bound = modules.bindingValue(file, node.name);
    if (bound === null || !isClassNode(bound.node)) return null;
    return { cls: bound, next: { file: bound.file, expr: bound.node.superClass } };
  }
  if (node.type === "CallExpression" && node.callee.type === "Identifier") {
    const base = node.arguments[0];
    if (base === undefined || base.type === "SpreadElement") return null;
    const mixin = modules.bindingValue(file, node.callee.name);
    const cls = mixin === null ? null : mixinClass(mixin.node);
    if (mixin === null || cls === null) return null;
    return { cls: { file: mixin.file, node: cls }, next: { file, expr: base } };
  }
  return null;
}

/**
 * The class a mixin function returns, when it extends the function's first
 * parameter: `(t) => class extends t {}`, or a body that binds the class in a
 * `const` or a `let` nothing reassigns and returns it, as
 * `(t) => { const s = class s extends t {}; let e = s; return e; }` does.
 */
function mixinClass(node: Node): Class | null {
  if (node.type !== "ArrowFunctionExpression" && node.type !== "FunctionExpression" && node.type !== "FunctionDeclaration") return null;
  const fn = node as OxcFunction | ArrowFunctionExpression;
  const param = fn.params[0];
  if (param?.type !== "Identifier" || fn.body === null) return null;
  let returned: Node | undefined;
  const locals = new Map<string, Node | null>();
  if (fn.body.type !== "BlockStatement") {
    returned = fn.body;
  } else {
    for (const statement of fn.body.body) {
      if (statement.type === "ReturnStatement") returned = statement.argument ?? undefined;
      else if (statement.type === "ClassDeclaration" && statement.id) locals.set(statement.id.name, statement);
      else if (statement.type === "VariableDeclaration") {
        for (const d of statement.declarations) if (d.id.type === "Identifier") locals.set(d.id.name, d.init);
      }
    }
    walk(fn.body, {
      enter(n: Node) {
        if (n.type === "AssignmentExpression" && n.left.type === "Identifier") locals.set(n.left.name, null);
      },
    });
  }
  const seen = new Set<string>();
  let current = returned === undefined ? null : unwrapParens(returned);
  while (current?.type === "Identifier" && !seen.has(current.name)) {
    seen.add(current.name);
    const local = locals.get(current.name);
    current = local === undefined || local === null ? null : unwrapParens(local);
  }
  if (current === null || !isClassNode(current)) return null;
  const extended = current.superClass === null ? null : unwrapParens(current.superClass);
  return extended?.type === "Identifier" && extended.name === param.name ? current : null;
}

/** What one class body says about its fields. */
function readClass(modules: ShippedModules, file: string, cls: Class, options: ShippedClassOptions): ClassRead {
  const read: ClassRead = { defaults: new Map(), assignedElsewhere: new Set(), accessors: new Set(), cleared: new Set(), decorated: decoratedFields(modules, file, cls), read: true };
  const setDefault = (name: string, expr: Expression | null): void => {
    const state = options.signalInputs ? signalInputDefault(modules, file, expr) : shippedDefault(modules, file, expr);
    if (state === undefined) {
      read.defaults.delete(name);
      read.cleared.add(name);
    } else {
      read.defaults.set(name, state);
      read.cleared.delete(name);
    }
  };
  const assignedIn = (node: Node, inConstructor: boolean): void => {
    walk(node, {
      enter(n: Node) {
        const target = n.type === "AssignmentExpression" ? n.left : n.type === "UpdateExpression" ? n.argument : undefined;
        if (target?.type === "MemberExpression" && target.object.type === "ThisExpression") {
          const name = memberName(target);
          if (name !== undefined) read.assignedElsewhere.add(name);
          else if (target.computed && inConstructor) read.read = false;
        } else if (inConstructor && n.type === "CallExpression" && definesOnThis(n)) {
          read.read = false;
        }
      },
    });
  };

  for (const member of cls.body.body) {
    if (member.type === "PropertyDefinition") {
      if (member.static) {
        if (staticKeyName(member) === "properties" && member.value?.type === "ObjectExpression") {
          for (const name of propertiesWithValue(member.value)) read.assignedElsewhere.add(name);
        }
        continue;
      }
      if (member.value !== null) assignedIn(member.value, false);
      const name = staticKeyName(member);
      if (name !== undefined) setDefault(name, member.value);
    } else if (member.type === "AccessorProperty") {
      const name = staticKeyName(member);
      if (name !== undefined && !member.static) read.accessors.add(name);
    } else if (member.type === "MethodDefinition" && !member.static && member.value.body !== null) {
      const name = staticKeyName(member);
      if (member.kind === "get" || member.kind === "set") {
        if (name !== undefined) read.accessors.add(name);
        assignedIn(member.value.body, false);
      } else if (member.kind === "constructor") {
        for (const statement of member.value.body.body) {
          if (statement.type !== "ExpressionStatement") {
            assignedIn(statement, true);
            continue;
          }
          for (const item of sequenceItems(statement.expression)) {
            const target = item.type === "AssignmentExpression" && item.operator === "=" ? item.left : undefined;
            const name = target?.type === "MemberExpression" && target.object.type === "ThisExpression" ? memberName(target) : undefined;
            if (item.type === "AssignmentExpression" && name !== undefined) {
              setDefault(name, item.right);
              assignedIn(item.right, true);
            } else {
              assignedIn(item, true);
            }
          }
        }
      } else {
        assignedIn(member.value.body, false);
      }
    }
  }
  return read;
}

const LIT_PACKAGES = new Set(["lit", "lit-element", "@lit/reactive-element"]);

/** The Lit decorators that set a field to what a query of the element's rendered content finds. */
const LIT_QUERIES = new Set(["query", "queryAll", "queryAsync", "queryAssignedElements", "queryAssignedNodes"]);

/** The fields of `cls` that a compiled decorator call at module level, `f([d("…")], C.prototype, "field", …)`, decorates, and whether one of its decorators is a Lit query. */
function decoratedFields(modules: ShippedModules, file: string, cls: Class): Map<string, boolean> {
  const fields = new Map<string, boolean>();
  for (const statement of modules.program(file)?.body ?? []) {
    if (statement.type !== "ExpressionStatement") continue;
    for (const item of sequenceItems(statement.expression)) {
      if (item.type !== "CallExpression") continue;
      const [decorators, target, key] = item.arguments;
      if (decorators?.type !== "ArrayExpression" || target?.type !== "MemberExpression" || key === undefined) continue;
      if (target.object.type !== "Identifier" || memberName(target) !== "prototype") continue;
      const name = readLiteralValue(key);
      if (typeof name !== "string" || modules.bindingValue(file, target.object.name)?.node !== cls) continue;
      const isQuery = decorators.elements.some((d) => d?.type === "CallExpression" && isLitQuery(modules, file, d.callee));
      fields.set(name, isQuery);
    }
  }
  return fields;
}

function isLitQuery(modules: ShippedModules, file: string, callee: Node): boolean {
  const imported = calleeImport(modules, file, callee);
  return imported !== null && LIT_QUERIES.has(imported.imported) && LIT_PACKAGES.has(packageNameFromSpecifier(imported.source) ?? "");
}

/** What `callee` imports, as `f` or as `ns.f` on a namespace import: the specifier as written and the name it asks for; null for anything else. */
function calleeImport(modules: ShippedModules, file: string, callee: Node): { source: string; imported: string } | null {
  const node = unwrapParens(callee);
  if (node.type === "Identifier") return modules.importOf(file, node.name);
  if (node.type !== "MemberExpression" || node.computed || node.object.type !== "Identifier" || node.property.type !== "Identifier") return null;
  const namespace = modules.importOf(file, node.object.name);
  return namespace?.imported === "*" ? { source: namespace.source, imported: node.property.name } : null;
}

/** The items of a comma sequence, flattened; the expression itself otherwise. */
function sequenceItems(expr: Expression): Expression[] {
  const node = unwrapParens(expr) as Expression;
  return node.type === "SequenceExpression" ? node.expressions.flatMap(sequenceItems) : [node];
}

/** The property a member such as `x.y` or `x["y"]` names; undefined for a computed or private one. */
function memberName(member: { computed: boolean; property: Node }): string | undefined {
  if (!member.computed) return member.property.type === "Identifier" ? member.property.name : undefined;
  const { property } = member;
  return property.type === "Literal" && typeof property.value === "string" ? property.value : undefined;
}

/** Whether `call` is `Object.assign(this, …)`, `Object.defineProperty(this, …)` or `Object.defineProperties(this, …)`. */
function definesOnThis(call: Node): boolean {
  if (call.type !== "CallExpression" || call.arguments[0]?.type !== "ThisExpression") return false;
  const { callee } = call;
  if (callee.type !== "MemberExpression" || callee.computed || callee.object.type !== "Identifier" || callee.object.name !== "Object") return false;
  return callee.property.type === "Identifier" && ["assign", "defineProperty", "defineProperties"].includes(callee.property.name);
}

/** The keys of a `static properties` object whose options object has a `value`. */
function propertiesWithValue(properties: Node): string[] {
  if (properties.type !== "ObjectExpression") return [];
  return properties.properties.flatMap((p) => {
    if (p.type !== "Property" || p.value.type !== "ObjectExpression") return [];
    const name = staticKeyName(p);
    const hasValue = p.value.properties.some((option) => option.type === "Property" && staticKeyName(option) === "value");
    return name !== undefined && hasValue ? [name] : [];
  });
}

/**
 * The default an assigned value sets: a literal; for `obj.key` on an object
 * literal the module binds or imports, that key's value read the same way;
 * `hasDefault: true` for any other value. Undefined, for no default, when
 * there's no value, or it's `undefined`, `void 0` or a key the object
 * doesn't have.
 */
function shippedDefault(modules: ShippedModules, file: string, expr: Expression | null): DeclaredDefault | undefined {
  if (expr === null) return undefined;
  const node = unwrapParens(expr) as Expression;
  if (node.type === "MemberExpression" && !node.computed && node.object.type === "Identifier" && node.property.type === "Identifier") {
    const holder = modules.bindingValue(file, node.object.name);
    if (holder?.node.type === "ObjectExpression") {
      const { properties } = holder.node;
      if (properties.some((p) => p.type !== "Property" || p.computed || p.kind !== "init")) return { hasDefault: true };
      const key = node.property.name;
      const property = properties.find((p) => p.type === "Property" && staticKeyName(p) === key);
      return property?.type === "Property" ? literalDefault(property.value as Expression) : undefined;
    }
  }
  return literalDefault(node);
}

/** The Angular signal-input functions whose first argument is the input's initial value. */
const SIGNAL_INPUTS = new Set(["input", "model"]);

/** What `expr` sets when it may be an Angular signal input: see `readShippedClass`. Otherwise as `shippedDefault`. */
function signalInputDefault(modules: ShippedModules, file: string, expr: Expression | null): DeclaredDefault | undefined {
  const node = expr === null ? null : (unwrapParens(expr) as Expression);
  if (node?.type !== "CallExpression") return shippedDefault(modules, file, expr);
  const kind = signalInputCall(modules, file, node.callee);
  if (kind === null) return shippedDefault(modules, file, expr);
  if (kind === "required") return undefined;
  const first = node.arguments[0];
  if (first === undefined) return undefined;
  return first.type === "SpreadElement" ? { hasDefault: true } : shippedDefault(modules, file, first);
}

/** Whether `callee` names Angular's `input` or `model` (`"input"`), or their `.required` (`"required"`); null for anything else. */
function signalInputCall(modules: ShippedModules, file: string, callee: Node): "input" | "required" | null {
  const imported = calleeImport(modules, file, callee);
  if (imported !== null) return imported.source === "@angular/core" && SIGNAL_INPUTS.has(imported.imported) ? "input" : null;
  const node = unwrapParens(callee);
  if (node.type !== "MemberExpression" || node.computed || memberName(node) !== "required") return null;
  return signalInputCall(modules, file, node.object) === "input" ? "required" : null;
}

/** `readDefault` without a `defaultRef`; undefined for no default. */
function literalDefault(expr: Expression): DeclaredDefault | undefined {
  const state = readDefault(expr);
  if (state.default !== undefined) return state;
  return state.hasDefault === true ? { hasDefault: true } : undefined;
}
