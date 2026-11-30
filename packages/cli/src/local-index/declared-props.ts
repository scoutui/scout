import type {
  ObjectPattern,
  ObjectExpression,
  TSTypeLiteral,
  Expression,
  Node,
  Program,
  Function as OxcFunction,
  ArrowFunctionExpression,
  CallExpression,
  Class,
  ConditionalExpression,
} from "@oxc-project/types";
import type { DeclaredProp, DeclaredPropApi } from "@scoutui/scan-format";
import { memberPath } from "@scoutui/parser-react";
import { camelize } from "@scoutui/parser-vue";

/** Read a literal expression node into its JS value, or undefined if non-literal.
 *  oxc uses a unified ESTree `Literal` node; the value lives on `.value`. */
export function readLiteralValue(
  node: Expression | Node,
): string | number | boolean | null | undefined {
  if (node.type === "Literal") {
    const v = (node as unknown as { value: unknown }).value;
    if (v === null || typeof v === "string" || typeof v === "number" || typeof v === "boolean") {
      return v;
    }
  }
  return undefined;
}

/** The fields of a `DeclaredProp` that state its default. All absent: the default wasn't read. */
export type DeclaredDefault = Pick<DeclaredProp, "default" | "hasDefault" | "defaultRef">;

const NO_DEFAULT: DeclaredDefault = { hasDefault: false };

/** What a default's initialiser states: its literal value, including the
 *  `!0`, `!1` and `-1` a minifier writes; for another expression, that a
 *  default exists, with the identifier or dotted path it names; and no
 *  default for a missing initialiser, `undefined` or `void 0`. */
export function readDefault(node: Expression | null | undefined): DeclaredDefault {
  if (!node || isUndefinedValue(node)) return NO_DEFAULT;
  const literal = readLiteralValue(node);
  if (literal !== undefined) return { default: literal };
  const folded = foldedLiteral(node);
  if (folded !== undefined) return { default: folded };
  const ref = memberPath(node);
  return ref ? { hasDefault: true, defaultRef: ref } : { hasDefault: true };
}

/** Whether `node` is `undefined`, or `void` of a literal (`void 0`). */
function isUndefinedValue(node: Expression): boolean {
  if (node.type === "Identifier") return node.name === "undefined";
  return node.type === "UnaryExpression" && node.operator === "void" && node.argument.type === "Literal";
}

/** The value of `!` before a number (`!0` is `true`, `!1` is `false`), or of `-` or `+` before one. */
function foldedLiteral(node: Expression): boolean | number | undefined {
  if (node.type !== "UnaryExpression") return undefined;
  const operand = readLiteralValue(node.argument);
  if (typeof operand !== "number") return undefined;
  if (node.operator === "!") return !operand;
  if (node.operator === "-") return -operand;
  return node.operator === "+" ? operand : undefined;
}

/** `prop` with its default fields replaced by `state`. */
export function withDefaultState(prop: DeclaredProp, state: DeclaredDefault): DeclaredProp {
  const { default: _value, hasDefault: _has, defaultRef: _ref, ...rest } = prop;
  return { ...rest, ...state };
}

/** Whether `state` says the prop has a default, literal or not. */
export const statesDefault = (state: DeclaredDefault): boolean => state.default !== undefined || state.hasDefault === true;

/** The default left after an object spread that may set it: a default with an
 *  unknown value if one was set before, otherwise unread. */
export const afterSpread = (state: DeclaredDefault): DeclaredDefault => (statesDefault(state) ? { hasDefault: true } : {});

/** An object property's static name: an identifier key or a string-literal key. */
export function staticKeyName(property: { key: Node; computed: boolean }): string | undefined {
  if (property.computed) return undefined;
  if (property.key.type === "Identifier") return (property.key as { name: string }).name;
  const literal = readLiteralValue(property.key);
  return typeof literal === "string" ? literal : undefined;
}

/** Object-destructure pattern → declared API. Shared by React destructuring
 *  params and Vue reactive-props destructure (identical oxc shape). oxc emits
 *  `type: "Property"` for binding properties and `type: "RestElement"` for rest. */
export function objectPatternToDeclared(pattern: ObjectPattern): DeclaredPropApi {
  const props: Record<string, DeclaredProp> = {};
  let hasRest = false;
  for (const p of pattern.properties) {
    if (p.type === "RestElement") {
      hasRest = true;
      continue;
    }
    if (p.type !== "Property") continue;
    if (p.key.type !== "Identifier") continue; // skip computed / string keys
    const name = p.key.name;
    props[name] = p.value.type === "AssignmentPattern" ? { required: false, ...readDefault(p.value.right) } : NO_DEFAULT;
  }
  return { props, hasRest };
}

/** Vue inline type-literal `defineProps<{ ... }>()` → declared API. Names +
 *  required (from `?`) + verbatim type text. An index signature → hasRest. */
export function typeLiteralToDeclared(typeLit: TSTypeLiteral, scriptSource: string): DeclaredPropApi {
  const props: Record<string, DeclaredProp> = {};
  let hasRest = false;
  for (const m of typeLit.members) {
    if (m.type === "TSIndexSignature") {
      hasRest = true;
      continue;
    }
    if (m.type !== "TSPropertySignature") continue;
    if (m.key.type !== "Identifier") continue;
    const decl: DeclaredProp = { required: !m.optional };
    if (m.typeAnnotation) {
      const t = m.typeAnnotation.typeAnnotation;
      decl.type = scriptSource.slice(t.start, t.end);
    }
    props[m.key.name] = { ...decl, ...NO_DEFAULT };
  }
  return { props, hasRest };
}

/** A Vue prop options object (`{ type, required, default }`) → what it states.
 *  A spread or computed key may set the default, so it isn't read past one. */
export function propOptionsToDeclared(options: ObjectExpression): DeclaredProp {
  const decl: DeclaredProp = {};
  let state = NO_DEFAULT;
  for (const d of options.properties) {
    if (d.type !== "Property" || d.computed) {
      state = afterSpread(state);
      continue;
    }
    const key = staticKeyName(d);
    if (key === "type" && d.value.type === "Identifier") {
      decl.type = d.value.name;
    } else if (key === "required") {
      const r = readLiteralValue(d.value);
      if (typeof r === "boolean") decl.required = r;
    } else if (key === "default") {
      state = readDefault(d.value);
    }
  }
  return { ...decl, ...state };
}

/** Vue's built-in prop type constructors: a shorthand naming one declares no default. */
const VUE_TYPE_CONSTRUCTORS = new Set(["String", "Number", "Boolean", "Array", "Object", "Date", "Function", "Symbol", "BigInt"]);

/** A Vue runtime prop value that isn't an options object: a constructor
 *  shorthand (`variant: String`) or a type list (`[String, Number]`). Any other
 *  identifier may name a shared options object, so its default isn't read. */
function shorthandToDeclared(value: Expression): DeclaredProp {
  if (value.type === "Identifier") {
    return VUE_TYPE_CONSTRUCTORS.has(value.name) ? { type: value.name, ...NO_DEFAULT } : { type: value.name };
  }
  return value.type === "ArrayExpression" ? NO_DEFAULT : {};
}

/** Vue object-runtime `defineProps({ ... })` → declared API. Reads each key's
 *  descriptor (`{ type, required, default }`) or shorthand constructor.
 *  With `readSpread`, as for a package's shipped `props` option, a quoted key
 *  counts too, under the camelCase name Vue gives it (`"icon-size"` →
 *  `iconSize`), and each spread is read with `readSpread`. A spread it can't
 *  read (null) or read in full (`hasRest`), or a computed key, sets `hasRest`
 *  and leaves the props before it with their defaults unread (`afterSpread`). */
export function objectRuntimeToDeclared(obj: ObjectExpression, readSpread?: (argument: Expression) => DeclaredPropApi | null): DeclaredPropApi {
  const props: Record<string, DeclaredProp> = {};
  let hasRest = false;
  for (const p of obj.properties) {
    if (readSpread !== undefined && (p.type === "SpreadElement" || p.computed)) {
      const spread = p.type === "SpreadElement" ? readSpread(p.argument) : null;
      if (spread === null || spread.hasRest) {
        hasRest = true;
        for (const [name, prop] of Object.entries(props)) props[name] = withDefaultState(prop, afterSpread(prop));
      }
      if (spread !== null) Object.assign(props, spread.props);
      continue;
    }
    if (p.type !== "Property") continue;
    const key = readSpread === undefined ? (p.key.type === "Identifier" ? p.key.name : undefined) : staticKeyName(p);
    if (key === undefined) continue;
    const val = p.value;
    props[readSpread === undefined ? key : camelize(key)] = val.type === "ObjectExpression" ? propOptionsToDeclared(val) : shorthandToDeclared(val);
  }
  return { props, hasRest };
}

/** A top-level component a module declares: a function, or a class. */
type ComponentDecl = { fn: OxcFunction | ArrowFunctionExpression } | { cls: Class };

/** What a `propTypes` or `defaultProps` assignment holds: an object literal
 *  the scan can read, or `null` for a value it can't. */
type StaticValue = ObjectExpression | null;

/**
 * The declared prop API of every top-level function or class component in a
 * React module, keyed by its local symbol. An anonymous default export is
 * keyed `"default"`. Exported or not, whatever its name or body.
 *
 * Read from a function's destructured first parameter (for a component with
 * `propTypes`, else the destructure in its body that `bodyPattern` finds), and from the
 * component's `propTypes` and `defaultProps`: a `static` field of a class,
 * or a module-level `X.propTypes = …` (the last assignment wins, as when the
 * module runs), including one a production check leaves out of production
 * builds (`process.env.NODE_ENV !== "production" ? X.propTypes = {…} : void 0`).
 * Each holds an object literal, a module-level `const` bound to one, a
 * one-argument call around one (`forbidExtraProps({…})`), or the branch of a
 * production check that runs outside production. `mergeDeclared` combines
 * them. `reactMajor` decides whether a function component's `defaultProps`
 * applies: React 19 ignores it. With `onlyWithPropTypes`, a component without
 * `propTypes` is left out. With `bodyDestructure`, a function component
 * without `propTypes` whose parameter is a name is read from the first
 * top-level `const {…} = name` in its body.
 */
export function extractReactDeclaredProps(
  program: Program,
  options: {
    /** React's installed major version for this module, or `null` when unknown. */
    reactMajor?: number | null;
    /** Leave out a component that sets no `propTypes`. */
    onlyWithPropTypes?: boolean;
    /** Read a component without `propTypes` from a destructure of its parameter in its body. */
    bodyDestructure?: boolean;
  } = {},
): Map<string, DeclaredPropApi> {
  const reactMajor = options.reactMajor ?? null;
  const components = new Map<string, ComponentDecl>();
  const constObjects = new Map<string, Node>();
  const assignments: { symbol: string; member: "propTypes" | "defaultProps"; value: Node }[] = [];
  const propTypesNames = new Set<string>();
  const renamed = renamedReactWrappers(program);
  const addFn = (symbol: string, fn: OxcFunction | ArrowFunctionExpression | null): void => {
    if (fn) components.set(symbol, { fn });
  };
  for (const stmt of program.body) {
    if (stmt.type === "ImportDeclaration") {
      if (stmt.source.value === "prop-types") for (const spec of stmt.specifiers ?? []) propTypesNames.add(spec.local.name);
      continue;
    }
    if (stmt.type === "ExpressionStatement") {
      const expression = unwrap(stmt.expression);
      const assignment = staticPropsAssignment((expression.type === "ConditionalExpression" ? developmentBranch(expression) : undefined) ?? expression);
      if (assignment) assignments.push(assignment);
      continue;
    }
    if (stmt.type === "ExportDefaultDeclaration") {
      const decl = stmt.declaration;
      if (decl.type === "FunctionDeclaration") addFn(decl.id?.name ?? "default", decl);
      else if (decl.type === "ClassDeclaration") components.set(decl.id?.name ?? "default", { cls: decl });
      else addFn("default", functionFromInit(decl, renamed));
      continue;
    }
    const decl = stmt.type === "ExportNamedDeclaration" ? stmt.declaration : stmt;
    if (decl?.type === "FunctionDeclaration" && decl.id) {
      addFn(decl.id.name, decl);
    } else if (decl?.type === "ClassDeclaration" && decl.id) {
      components.set(decl.id.name, { cls: decl });
    } else if (decl?.type === "VariableDeclaration") {
      for (const d of decl.declarations) {
        if (d.id.type !== "Identifier" || !d.init) continue;
        if (d.init.type === "ClassExpression") components.set(d.id.name, { cls: d.init });
        else if (functionFromInit(d.init, renamed)) addFn(d.id.name, functionFromInit(d.init, renamed));
        else if (decl.kind === "const") constObjects.set(d.id.name, d.init);
      }
    }
  }

  const readStatic = (value: Node): StaticValue => staticObject(value, constObjects);
  const found = new Map<string, DeclaredPropApi>();
  for (const [symbol, component] of components) {
    let propTypes: StaticValue | undefined;
    let defaultProps: StaticValue | undefined;
    if ("cls" in component) {
      for (const member of component.cls.body.body) {
        if (member.type !== "PropertyDefinition" || !member.static || member.computed || member.key.type !== "Identifier" || !member.value) continue;
        if (member.key.name === "propTypes") propTypes = readStatic(member.value);
        if (member.key.name === "defaultProps") defaultProps = readStatic(member.value);
      }
    }
    for (const a of assignments) {
      if (a.symbol !== symbol) continue;
      if (a.member === "propTypes") propTypes = readStatic(a.value);
      else defaultProps = readStatic(a.value);
    }
    if (options.onlyWithPropTypes && propTypes === undefined) continue;
    const declared = mergeDeclared({
      pattern:
        "fn" in component
          ? (destructuredParam(component.fn) ??
            (propTypes !== undefined ? bodyPattern(component.fn, propTypes)
            : options.bodyDestructure ? bodyPattern(component.fn, null)
            : undefined))
          : undefined,
      forwardsAll: forwardsAllProps(component),
      propTypes,
      defaultProps,
      propTypesNames,
      defaultPropsUse: defaultPropsUse(component, reactMajor),
    });
    if (declared) found.set(symbol, declared);
  }
  return found;
}

/** `X.propTypes = v` or `X.defaultProps = v`, with `X` an identifier. */
function staticPropsAssignment(node: Node): { symbol: string; member: "propTypes" | "defaultProps"; value: Node } | undefined {
  const expr = unwrap(node);
  if (expr.type !== "AssignmentExpression" || expr.operator !== "=") return undefined;
  const left = expr.left;
  if (left.type !== "MemberExpression" || left.computed || left.property.type !== "Identifier" || left.object.type !== "Identifier") return undefined;
  const member = left.property.name;
  if (member !== "propTypes" && member !== "defaultProps") return undefined;
  return { symbol: left.object.name, member, value: expr.right };
}

/** Parentheses and TS-only wrappers (`as`, `satisfies`, `!`, `<T>x`) removed. */
function unwrap(node: Node): Node {
  let current = node;
  while (
    current.type === "ParenthesizedExpression" ||
    current.type === "TSAsExpression" ||
    current.type === "TSSatisfiesExpression" ||
    current.type === "TSNonNullExpression" ||
    current.type === "TSTypeAssertion"
  ) {
    current = (current as unknown as { expression: Node }).expression;
  }
  return current;
}

/**
 * The branch of `test ? a : b` that runs outside production, when `test`
 * compares `process.env.NODE_ENV` with `"production"`; undefined for any
 * other test.
 */
function developmentBranch(node: ConditionalExpression): Node | undefined {
  const test = unwrap(node.test);
  if (test.type !== "BinaryExpression") return undefined;
  const sides = [test.left, test.right] as Expression[];
  const comparesNodeEnv = sides.some((side) => memberPath(side) === "process.env.NODE_ENV") && sides.some((side) => readLiteralValue(side) === "production");
  if (!comparesNodeEnv) return undefined;
  if (test.operator === "!==" || test.operator === "!=") return node.consequent;
  if (test.operator === "===" || test.operator === "==") return node.alternate;
  return undefined;
}

/** The object literal a `propTypes` or `defaultProps` value holds: itself, a
 *  module-level `const` bound to one, the one argument of a call around one,
 *  or the branch of a production check that runs outside production; `null`
 *  for anything else. */
function staticObject(value: Node, constObjects: ReadonlyMap<string, Node>, depth = 0): StaticValue {
  const node = unwrap(value);
  if (node.type === "ObjectExpression") return node;
  if (depth > 3) return null;
  if (node.type === "ConditionalExpression") {
    const branch = developmentBranch(node);
    return branch === undefined ? null : staticObject(branch, constObjects, depth + 1);
  }
  if (node.type === "Identifier") {
    const bound = constObjects.get(node.name);
    return bound ? staticObject(bound, constObjects, depth + 1) : null;
  }
  if (node.type === "CallExpression" && node.arguments.length === 1 && node.arguments[0]?.type !== "SpreadElement") {
    return staticObject(node.arguments[0] as Node, constObjects, depth + 1);
  }
  return null;
}

/** A function component's destructured first parameter (`({…} = {})` unwrapped). */
function destructuredParam(fn: OxcFunction | ArrowFunctionExpression): ObjectPattern | undefined {
  const first = fn.params[0];
  if (!first) return undefined;
  const pat = first.type === "AssignmentPattern" ? first.left : first;
  return pat.type === "ObjectPattern" ? (pat as ObjectPattern) : undefined;
}

/**
 * The object pattern a function component whose first parameter is a name
 * destructures its props with in its body: the first top-level
 * `const {…} = name`; or the first `const {…} = alias`, where an alias is a
 * `const` whose initialiser uses the name or another alias
 * (`const props = useDefaultProps({ props: inProps })`), keeping its rest
 * element and only the names `propTypes` lists, when any are left. With
 * `propTypes` it can't read, only a destructure of the name itself counts.
 */
function bodyPattern(fn: OxcFunction | ArrowFunctionExpression, propTypes: StaticValue): ObjectPattern | undefined {
  const first = fn.params[0];
  if (first?.type !== "Identifier" || fn.body?.type !== "BlockStatement") return undefined;
  const listed = new Set((propTypes?.properties ?? []).map(propertyName).filter((name) => name !== undefined));
  const aliases = new Set<string>();
  for (const stmt of fn.body.body) {
    if (stmt.type !== "VariableDeclaration") continue;
    for (const d of stmt.declarations) {
      if (!d.init) continue;
      const init = unwrap(d.init);
      if (d.id.type === "ObjectPattern" && init.type === "Identifier") {
        const pattern = d.id as ObjectPattern;
        if (init.name === first.name) return pattern;
        if (propTypes === null || !aliases.has(init.name)) continue;
        const kept = pattern.properties.filter((p) => p.type === "RestElement" || (p.key.type === "Identifier" && listed.has(p.key.name)));
        if (kept.some((p) => p.type !== "RestElement")) return { ...pattern, properties: kept };
      }
      if (d.id.type === "Identifier" && usesName(init, new Set([first.name, ...aliases]))) aliases.add(d.id.name);
    }
  }
  return undefined;
}

/** Whether `node` refers to any of `names`, outside nested functions. */
function usesName(node: unknown, names: ReadonlySet<string>): boolean {
  if (node === null || typeof node !== "object") return false;
  if (Array.isArray(node)) return node.some((n) => usesName(n, names));
  const n = node as { type?: unknown; name?: unknown };
  if (n.type === "Identifier") return typeof n.name === "string" && names.has(n.name);
  if (n.type === "ArrowFunctionExpression" || n.type === "FunctionExpression") return false;
  return Object.entries(node).some(([key, v]) => key !== "key" && typeof v === "object" && v !== null && usesName(v, names));
}

/** Whether a component spreads its whole props object somewhere in its body:
 *  `{...props}` for a function whose first parameter is the name `props`, or
 *  `{...this.props}` in a class. Such a component passes on props it doesn't
 *  name. */
function forwardsAllProps(component: ComponentDecl): boolean {
  let isWhole: (arg: Node) => boolean;
  let body: Node;
  if ("fn" in component) {
    const first = component.fn.params[0];
    if (first?.type !== "Identifier") return false;
    const name = first.name;
    isWhole = (arg) => arg.type === "Identifier" && arg.name === name;
    body = component.fn.body as Node;
  } else {
    isWhole = (arg) =>
      arg.type === "MemberExpression" && !arg.computed && arg.object.type === "ThisExpression" && arg.property.type === "Identifier" && arg.property.name === "props";
    body = component.cls.body as unknown as Node;
  }
  const visit = (node: unknown): boolean => {
    if (node === null || typeof node !== "object") return false;
    if (Array.isArray(node)) return node.some(visit);
    const n = node as { type?: unknown; argument?: Node };
    if ((n.type === "JSXSpreadAttribute" || n.type === "SpreadElement") && n.argument && isWhole(unwrap(n.argument))) return true;
    return Object.values(node).some((v) => typeof v === "object" && v !== null && visit(v));
  };
  return visit(body);
}

/** A static property key's name: an identifier, or a string literal. Undefined for a spread. */
function propertyName(p: ObjectExpression["properties"][number]): string | undefined {
  return p.type === "Property" ? staticKeyName(p) : undefined;
}

/** What a `defaultProps` object states: the default state of each prop it
 *  names, and whether it was read in full. `null` when it can't be read. */
type DefaultPropsRead = { entries: Map<string, DeclaredDefault>; complete: boolean } | null;

/** Reads `defaultProps` in source order. A spread or computed key may set any
 *  prop, so the entries before it lose a known value (`afterSpread`) and the
 *  object counts as partly read. An absent `defaultProps` is read in full: it
 *  sets nothing. */
function readDefaultProps(value: StaticValue | undefined): DefaultPropsRead {
  if (value === null) return null;
  const entries = new Map<string, DeclaredDefault>();
  let complete = true;
  for (const p of value?.properties ?? []) {
    const name = propertyName(p);
    if (p.type === "Property" && name !== undefined) {
      entries.set(name, readDefault(p.value as Expression));
      continue;
    }
    for (const [key, state] of entries) entries.set(key, afterSpread(state));
    complete = false;
  }
  return { entries, complete };
}

/**
 * A component's declared API from what it states about its props. Names are
 * the union of its destructured names and its `propTypes` keys, in that
 * order; a `defaultProps` key names no prop of its own. Undefined when there
 * are no names.
 *
 * - `required`: `false` for a prop with a default (destructured or in
 *   `defaultProps`), else `true` for a `propTypes` value ending `.isRequired`
 *   and `false` for another `prop-types` validator. A value the scan can't
 *   read as either leaves it absent.
 * - The default (`default`, `hasDefault`, `defaultRef`): a destructured
 *   default, which applies in every React version, else what `defaultProps`
 *   states (see `defaultState`).
 * - `hasRest`: the destructure collects `...rest`, the component spreads its
 *   whole props object (`forwardsAll`), or `propTypes` names props the scan
 *   can't read (a spread, a computed key, or a value that isn't an object).
 */
function mergeDeclared(input: {
  pattern: ObjectPattern | undefined;
  forwardsAll: boolean;
  propTypes: StaticValue | undefined;
  defaultProps: StaticValue | undefined;
  propTypesNames: ReadonlySet<string>;
  /** How React treats this component's `defaultProps` (see `defaultPropsUse`). */
  defaultPropsUse: DefaultPropsUse;
}): DeclaredPropApi | undefined {
  const fromPattern = input.pattern ? objectPatternToDeclared(input.pattern) : { props: {}, hasRest: false };
  const props = new Map<string, DeclaredProp>(Object.entries(fromPattern.props).map(([name, decl]) => [name, { ...decl }]));
  const destructuredDefaults = new Set<string>();
  for (const p of input.pattern?.properties ?? []) {
    if (p.type === "Property" && p.key.type === "Identifier" && p.value.type === "AssignmentPattern") destructuredDefaults.add(p.key.name);
  }
  let hasRest = fromPattern.hasRest || input.forwardsAll || input.propTypes === null;
  for (const p of input.propTypes?.properties ?? []) {
    const name = propertyName(p);
    if (p.type !== "Property" || name === undefined) {
      hasRest = true;
      continue;
    }
    const decl = props.get(name) ?? {};
    if (!destructuredDefaults.has(name)) {
      const required = requiredFromPropType(p.value, input.propTypesNames);
      if (required !== undefined) decl.required = required;
    }
    props.set(name, decl);
  }
  const defaults = readDefaultProps(input.defaultProps);
  for (const [name, decl] of props) {
    // A destructured default, literal or not, is the one recorded.
    if (destructuredDefaults.has(name)) continue;
    const entry = defaults?.entries.get(name);
    if (entry !== undefined && statesDefault(entry) && input.defaultPropsUse !== "ignored") decl.required = false;
    props.set(name, withDefaultState(decl, defaultState(defaults, entry, input.defaultPropsUse)));
  }
  return props.size > 0 ? { props: Object.fromEntries(props), hasRest } : undefined;
}

/**
 * How React treats a component's `defaultProps`: `"applied"` for a class
 * component, or a function component on React 18 or earlier; `"ignored"` for
 * a function component on React 19 or later, which ignores `defaultProps`;
 * `"unknown"` for a function component when the React version isn't known.
 */
type DefaultPropsUse = "applied" | "ignored" | "unknown";

/** The `DefaultPropsUse` for a component, from React's installed major version (`null` when unknown). */
function defaultPropsUse(component: ComponentDecl, reactMajor: number | null): DefaultPropsUse {
  if ("cls" in component) return "applied";
  if (reactMajor === null) return "unknown";
  return reactMajor >= 19 ? "ignored" : "applied";
}

/**
 * A prop's default from `defaultProps`, for a prop without a destructured one:
 * - no default when React ignores `defaultProps`, or when the read-in-full
 *   object (or its absence) doesn't name the prop;
 * - not read when the object can't be read, when a spread or computed key may
 *   name the prop, or when the object names it but the React version that
 *   decides whether it applies isn't known;
 * - otherwise the entry's own state: a literal, a non-literal default, or none.
 */
function defaultState(defaults: DefaultPropsRead, entry: DeclaredDefault | undefined, use: DefaultPropsUse): DeclaredDefault {
  if (use === "ignored") return NO_DEFAULT;
  if (defaults === null) return {};
  if (entry === undefined) return defaults.complete ? NO_DEFAULT : {};
  return use === "unknown" ? {} : entry;
}

/** `true` for a validator ending `.isRequired`, `false` for another one built
 *  from a `prop-types` import (`PropTypes.string`, `oneOf([…])`), undefined
 *  for a value the scan can't tell (`shared.title`, a custom function). */
function requiredFromPropType(value: Node, propTypesNames: ReadonlySet<string>): boolean | undefined {
  const node = unwrap(value);
  if (node.type === "MemberExpression" && !node.computed && node.property.type === "Identifier" && node.property.name === "isRequired") return true;
  let root: Node = node;
  while (root.type === "MemberExpression" || root.type === "CallExpression") {
    root = unwrap(root.type === "MemberExpression" ? root.object : root.callee);
  }
  return root.type === "Identifier" && propTypesNames.has(root.name) ? false : undefined;
}

/** The local names a module gives its imports of React's `memo` and `forwardRef`, such as `$r$forwardRef` in `import { forwardRef as $r$forwardRef } from "react"`. */
function renamedReactWrappers(program: Program): Set<string> {
  const names = new Set<string>();
  for (const stmt of program.body) {
    if (stmt.type !== "ImportDeclaration" || stmt.source.value !== "react") continue;
    for (const spec of stmt.specifiers) {
      if (spec.type === "ImportSpecifier" && spec.imported.type === "Identifier" && (spec.imported.name === "memo" || spec.imported.name === "forwardRef")) {
        names.add(spec.local.name);
      }
    }
  }
  return names;
}

/** The underlying component function for a variable init: an arrow/fn-expr, or
 *  the one inside memo/forwardRef/observer wrappers, however nested, including
 *  a `memo` or `forwardRef` imported under another name (`renamed`). */
function functionFromInit(init: Node, renamed: ReadonlySet<string>): OxcFunction | ArrowFunctionExpression | null {
  if (init.type === "ArrowFunctionExpression" || init.type === "FunctionExpression") {
    return init as OxcFunction | ArrowFunctionExpression;
  }
  if (init.type === "CallExpression") {
    const c = init as CallExpression;
    let name: string | undefined;
    if (c.callee.type === "Identifier") name = c.callee.name;
    else if (c.callee.type === "MemberExpression" && c.callee.property.type === "Identifier") name = c.callee.property.name;
    const isWrapper = name === "memo" || name === "forwardRef" || name === "observer" || (c.callee.type === "Identifier" && renamed.has(c.callee.name));
    if (isWrapper && c.arguments[0]) {
      return functionFromInit(c.arguments[0], renamed);
    }
  }
  return null;
}
