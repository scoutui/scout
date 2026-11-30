/**
 * Reads the values an installed package's shipped JavaScript binds at module
 * level: what a module exports under a name, followed through re-exports,
 * imports and aliases to the expression or declaration that gives it.
 */
import { readFileSync } from "node:fs";
import type { AssignmentExpression, Class, Node, ObjectExpression, Program, UpdateExpression } from "@oxc-project/types";
import { walk } from "oxc-walker";
import { isValidCustomElementName } from "@scoutui/reference-graph";
import { parseByExt } from "../parse-by-ext.js";
import { createLazyResolver } from "../barrels/lazy-resolver.js";
import { createDiagnosticCollector } from "../diagnostic.js";
import { readLiteralValue, staticKeyName } from "../local-index/declared-props.js";
import { shippedModuleResolver } from "./package-types.js";

/** An expression or declaration a module-level binding holds, and the file it's written in. */
export type ShippedValue = { file: string; node: Node };

/** A module-level variable, function or class, by its name in the file that declares it. */
export type ShippedBinding = { file: string; local: string };

/**
 * A module-level binding: a variable, function or class the module declares,
 * with every assignment to it elsewhere in the module for a `let` or `var`;
 * or an import, by the name it asks the target for (`"default"`, or `"*"`
 * for a namespace).
 */
type Binding =
  | { kind: "declared"; node: Node | null; mutable: boolean; assignments: (AssignmentExpression | UpdateExpression)[] }
  | { kind: "import"; source: string; imported: string };

/** A module's bindings, and what it exports itself: each exported name → the local binding's name, or the expression `export default` gives. */
type ModuleScope = { bindings: Map<string, Binding>; exports: Map<string, string | Node> };

export type ShippedModules = {
  /** The value `file` exports as `name`, followed through re-exports, imports and aliases; null when it can't be followed. */
  exportedValue(file: string, name: string): ShippedValue | null;
  /** The value module-level binding `name` in `file` holds, followed through imports and aliases; null when it can't be followed. */
  bindingValue(file: string, name: string): ShippedValue | null;
  /** Whether `file` declares or imports `name` at module level. */
  isBound(file: string, name: string): boolean;
  /** The declaration `file` exports as `name`, followed through re-exports, imports, `export default x` and a variable nothing reassigns that's set to another binding's name (`const Root = Dialog`); null when another expression gives it or it can't be followed. */
  exportedBinding(file: string, name: string): ShippedBinding | null;
  /** `file` parsed, once; null when it can't be read or parsed. */
  program(file: string): Program | null;
  /** What module-level `name` in `file` imports: the specifier as written and the name it asks for (`"default"`, or `"*"` for a namespace); null when `name` isn't an import. */
  importOf(file: string, name: string): { source: string; imported: string } | null;
};

/**
 * A reader of shipped modules, resolving imports with
 * `shippedModuleResolver` and parsing each file once. A binding is followed
 * through a `const`, a `let` or `var` nothing reassigns, an import, and an
 * identifier initialiser naming another binding. A `let` holding a class may
 * also be reassigned as `c = f([…], c)`, a call that passes it the class, as
 * compiled decorators do; it still holds that class. Reading reports no
 * diagnostics.
 */
export function shippedModules(): ShippedModules {
  const resolver = createLazyResolver({ resolveImport: shippedModuleResolver, collector: createDiagnosticCollector() });
  const scopes = new Map<string, ModuleScope | null>();
  const programs = new Map<string, Program | null>();

  const programOf = (file: string): Program | null => {
    let program = programs.get(file);
    if (program === undefined) {
      program = parseProgram(file);
      programs.set(file, program);
    }
    return program;
  };

  const scopeOf = (file: string): ModuleScope | null => {
    let scope = scopes.get(file);
    if (scope === undefined) {
      const program = programOf(file);
      scope = program === null ? null : moduleScope(program);
      scopes.set(file, scope);
    }
    return scope;
  };

  const exportedValue = (file: string, name: string, seen: Set<string>): ShippedValue | null => {
    const terminal = resolver.terminalOf(file, name);
    if ("bailed" in terminal) return null;
    const exported = scopeOf(terminal.filePath)?.exports.get(terminal.exportName);
    if (exported === undefined) return null;
    if (typeof exported === "string") return bindingValue(terminal.filePath, exported, seen);
    return heldValue(terminal.filePath, exported, seen);
  };

  const bindingValue = (file: string, name: string, seen: Set<string>): ShippedValue | null => {
    const key = `${file}::${name}`;
    if (seen.has(key)) return null;
    seen.add(key);
    const binding = scopeOf(file)?.bindings.get(name);
    if (binding === undefined) return null;
    if (binding.kind === "import") {
      if (binding.imported === "*") return null;
      const target = shippedModuleResolver(file, binding.source);
      return target === null ? null : exportedValue(target, binding.imported, seen);
    }
    if (binding.node === null) return null;
    if (binding.mutable && !binding.assignments.every((a) => isClassNode(binding.node) && rewrapsItself(a, name))) return null;
    return heldValue(file, binding.node, seen);
  };

  const exportedBinding = (file: string, name: string, seen: Set<string>): ShippedBinding | null => {
    const terminal = resolver.terminalOf(file, name);
    if ("bailed" in terminal) return null;
    const exported = scopeOf(terminal.filePath)?.exports.get(terminal.exportName);
    const local = typeof exported === "string" ? exported : exported?.type === "Identifier" ? exported.name : undefined;
    return local === undefined ? null : declaringBinding(terminal.filePath, local, seen);
  };

  const declaringBinding = (file: string, name: string, seen: Set<string>): ShippedBinding | null => {
    const key = `${file}::${name}`;
    if (seen.has(key)) return null;
    seen.add(key);
    const binding = scopeOf(file)?.bindings.get(name);
    if (binding === undefined) return null;
    if (binding.kind === "declared") {
      const init = binding.node === null ? null : unwrapParens(binding.node);
      return init?.type === "Identifier" && binding.assignments.length === 0 ? declaringBinding(file, init.name, seen) : { file, local: name };
    }
    if (binding.imported === "*") return null;
    const target = shippedModuleResolver(file, binding.source);
    return target === null ? null : exportedBinding(target, binding.imported, seen);
  };

  const heldValue = (file: string, node: Node, seen: Set<string>): ShippedValue | null => {
    const value = unwrapParens(node);
    return value.type === "Identifier" ? bindingValue(file, value.name, seen) : { file, node: value };
  };

  return {
    exportedValue: (file, name) => exportedValue(file, name, new Set()),
    bindingValue: (file, name) => bindingValue(file, name, new Set()),
    isBound: (file, name) => scopeOf(file)?.bindings.has(name) ?? false,
    exportedBinding: (file, name) => exportedBinding(file, name, new Set()),
    program: programOf,
    importOf: (file, name) => {
      const binding = scopeOf(file)?.bindings.get(name);
      return binding?.kind === "import" ? { source: binding.source, imported: binding.imported } : null;
    },
  };
}

/** The tag a wrapper call names, and its options object when it has one. */
export type WrapperTag = { tagName: string; options: ObjectExpression | null };

/**
 * The custom element a wrapper call creates, read from its first argument
 * only: an object literal whose `tagName` is a string or names a binding
 * holding one, or a string. The name must be a valid custom element name.
 * The callee is never looked at. Null when `value` isn't such a call.
 */
export function wrapperTag(modules: ShippedModules, value: ShippedValue): WrapperTag | null {
  const call = value.node;
  if (call.type !== "CallExpression") return null;
  const first = call.arguments[0];
  if (first === undefined) return null;
  if (first.type === "ObjectExpression") {
    const property = first.properties.find((p) => p.type === "Property" && staticKeyName(p) === "tagName");
    if (property?.type !== "Property") return null;
    const tagName = stringValue(modules, value.file, property.value);
    return tagName !== null && isValidCustomElementName(tagName) ? { tagName, options: first } : null;
  }
  const tagName = readLiteralValue(first);
  return typeof tagName === "string" && isValidCustomElementName(tagName) ? { tagName, options: null } : null;
}

/** The string `node` is, or the string the binding it names holds; null for anything else. */
function stringValue(modules: ShippedModules, file: string, node: Node): string | null {
  const value = node.type === "Identifier" ? modules.bindingValue(file, node.name)?.node : node;
  const literal = value === undefined ? undefined : readLiteralValue(value);
  return typeof literal === "string" ? literal : null;
}

/** Whether `node` is a class expression or declaration. */
export const isClassNode = (node: Node | null): node is Class => node?.type === "ClassExpression" || node?.type === "ClassDeclaration";

/** Whether `assignment` is `name = f(…, name, …)`. */
function rewrapsItself(assignment: AssignmentExpression | UpdateExpression, name: string): boolean {
  if (assignment.type !== "AssignmentExpression" || assignment.operator !== "=") return false;
  const right = unwrapParens(assignment.right);
  return right.type === "CallExpression" && right.arguments.some((a) => a.type === "Identifier" && a.name === name);
}

export function unwrapParens(node: Node): Node {
  let current = node;
  while (current.type === "ParenthesizedExpression") current = current.expression;
  return current;
}

/** `file` parsed, or null when it can't be read or parsed. */
function parseProgram(file: string): Program | null {
  try {
    const parsed = parseByExt(file, readFileSync(file, "utf8"));
    return parsed.kind === "babel" ? parsed.ast : null;
  } catch {
    return null;
  }
}

/** The bindings `program` declares at module level and the names it exports itself. Re-exports from another module are left to the lazy resolver. */
function moduleScope(program: Program): ModuleScope {
  const bindings = new Map<string, Binding>();
  const exports = new Map<string, string | Node>();
  const declare = (node: Node): string[] => {
    if (node.type === "VariableDeclaration") {
      return node.declarations.flatMap((d) => {
        if (d.id.type !== "Identifier") return [];
        bindings.set(d.id.name, { kind: "declared", node: d.init, mutable: node.kind !== "const", assignments: [] });
        return [d.id.name];
      });
    }
    if ((node.type === "FunctionDeclaration" || node.type === "ClassDeclaration") && node.id) {
      bindings.set(node.id.name, { kind: "declared", node, mutable: false, assignments: [] });
      return [node.id.name];
    }
    return [];
  };
  for (const statement of program.body) {
    if (statement.type === "ImportDeclaration") {
      if (statement.importKind === "type") continue;
      for (const s of statement.specifiers) {
        const imported =
          s.type === "ImportDefaultSpecifier" ? "default"
          : s.type === "ImportNamespaceSpecifier" ? "*"
          : s.imported.type === "Identifier" ? s.imported.name
          : String(s.imported.value);
        bindings.set(s.local.name, { kind: "import", source: statement.source.value, imported });
      }
    } else if (statement.type === "ExportNamedDeclaration") {
      if (statement.declaration) for (const name of declare(statement.declaration)) exports.set(name, name);
      if (statement.source !== null || statement.exportKind === "type") continue;
      for (const s of statement.specifiers) {
        if (s.local.type !== "Identifier") continue;
        const exported = s.exported.type === "Identifier" ? s.exported.name : String(s.exported.value);
        exports.set(exported, s.local.name);
      }
    } else if (statement.type === "ExportDefaultDeclaration") {
      const declaration = statement.declaration as Node;
      const [name] = declare(declaration);
      exports.set("default", name ?? declaration);
    } else {
      declare(statement);
    }
  }
  walk(program, {
    enter(node: Node) {
      const target =
        node.type === "AssignmentExpression" ? node.left : node.type === "UpdateExpression" ? node.argument : undefined;
      if (target?.type !== "Identifier") return;
      const binding = bindings.get(target.name);
      if (binding?.kind === "declared" && binding.mutable) binding.assignments.push(node as AssignmentExpression | UpdateExpression);
    },
  });
  return { bindings, exports };
}
