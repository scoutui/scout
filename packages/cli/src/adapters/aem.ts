/**
 * The AEM adapter: an AEM project's components and their uses, read from git (FileVault XML under `jcr_root/` and
 * HTL templates), not from a running instance.
 *
 * - A component is a folder under `jcr_root/apps/` whose `.content.xml` is a `cq:Component`. Its resource type is
 *   its path under `apps/`; it is a repository declaration (the folder as its path, framework `htl`), named by its
 *   `jcr:title`. Its dialog's fields (`_cq_dialog`, `name="./x"`) are its declared props. A component that inherits
 *   (`sling:resourceSuperType`) may have more props than its own dialog lists.
 * - A use is a content node (under `jcr_root/content/` or `jcr_root/conf/`) whose `sling:resourceType` names a
 *   component, with the node's properties as prop values and the nearest enclosing component node as its owner; or
 *   a `data-sly-resource` include in an HTL template, owned by the template's component.
 * - A Core Component used directly (`core/wcm/components/<name>/vN/<name>`) is a component of the package
 *   `com.adobe.cq/core.wcm.components`, at the version the project's pom names.
 *
 * Uses are keyed: the adapter resolves each resource type itself and hands the engine the component.
 */
import { existsSync, readFileSync } from "node:fs";
import { join, posix } from "node:path";
import type { ComponentId, PropUsage } from "@scoutui/reference-graph";
import type { DeclaredProp, DeclaredPropApi } from "@scoutui/scan-format";
import type { LocalDefinition } from "../local-index/types.js";
import type { ParsedFile } from "../parse-by-ext.js";
import type { FileRef, FrameworkAdapter, PrepareContext, Prepared } from "./adapter.js";
import { matchesWithPositions, parseXml, type XmlElement } from "./aem/xml.js";

const DIALECT = "htl";
/** The Maven package Core Components ship in, as the scan names it. */
export const CORE_COMPONENTS_PACKAGE = "com.adobe.cq/core.wcm.components";
/** Larger files under `jcr_root` are generated content exports, not worth reading. */
const MAX_FILE_BYTES = 2 * 1024 * 1024;
/** Property names AEM and JCR reserve: never a component's own prop. */
const RESERVED = /^(jcr:|sling:|cq:|xmlns|mix:|rep:)/;
/** Longer text, and rich text, is content: counted as a value the use sets, not listed. */
const MAX_LISTED_TEXT = 80;

/** Where a file sits in a FileVault content package, from its POSIX path; null outside `jcr_root/`. */
function jcrPath(path: string): string | null {
  const at = path.indexOf("/jcr_root/");
  if (at >= 0) return path.slice(at + "/jcr_root/".length);
  return path.startsWith("jcr_root/") ? path.slice("jcr_root/".length) : null;
}

/** Whether a file under `jcr_root/` is one the adapter reads: XML anywhere but DAM assets, and HTL under `apps/`. */
function isReadable(path: string, source: string): boolean {
  const inJcr = jcrPath(path);
  if (inJcr === null || inJcr.startsWith("content/dam/") || source.length > MAX_FILE_BYTES) return false;
  if (path.endsWith(".xml")) return true;
  return path.endsWith(".html") && inJcr.startsWith("apps/") && source.includes("data-sly-");
}

/** An element's attribute, or undefined when it has none. */
const attr = (el: XmlElement, name: string): string | undefined => el.attrs[name];

// ---- AEM's typed property values: {Boolean}true, {Long}5, {Double}1.5, {Date}…, and [a,b] arrays ----

function typedScalar(type: string | undefined, value: string): string | number | boolean {
  if (type === "Boolean") return value === "true";
  if (type === "Long" || type === "Double" || type === "Decimal") {
    const n = Number(value);
    return Number.isFinite(n) ? n : value;
  }
  return value;
}

function typedValue(raw: string): { value: string | number | boolean } | { valueSet: (string | number | boolean)[] } {
  const typed = /^\{(\w+)\}([\s\S]*)$/.exec(raw);
  const type = typed?.[1];
  const value = typed ? (typed[2] ?? "") : raw;
  if (value.startsWith("[") && value.endsWith("]")) {
    const items = value.slice(1, -1).split(/(?<!\\),/).map((s) => s.trim()).filter(Boolean);
    return { valueSet: items.map((s) => typedScalar(type, s)) };
  }
  return { value: typedScalar(type, value) };
}

const shorten = (v: string | number | boolean) => (typeof v === "string" && v.length > MAX_LISTED_TEXT ? `${v.slice(0, MAX_LISTED_TEXT)}…` : v);

/** A content node's property as the prop value its use sets. */
function propUsage(name: string, raw: string): PropUsage {
  const typed = typedValue(raw);
  if ("valueSet" in typed) return { name, tier: "written", valueSet: typed.valueSet.map(shorten) };
  const { value } = typed;
  if (typeof value === "string" && (value.length > MAX_LISTED_TEXT || /<[a-z][\s\S]*>/i.test(value))) return { name, tier: "dynamic" };
  return { name, tier: "written", value };
}

// ---- components ----

type AemComponent = {
  resourceType: string;
  /** The engine's id: the folder as a scan-root-relative graph key, as every engine id is. */
  id: ComponentId;
  definition: LocalDefinition;
  superType: string | null;
  dialog: XmlElement | undefined;
};

/**
 * One dialog's contribution to a component's props, keyed by each field node's path in the dialog, as AEM's Sling
 * Resource Merger merges a component's dialog with its super types': a field at the same path overrides, a node marked
 * `sling:hideResource` removes the super type's node there, and `sling:hideChildren` removes the named children.
 */
type DialogLevel = {
  fields: Map<string, { prop: string; declared: DeclaredProp }>;
  hidden: string[];
  hiddenChildren: Map<string, readonly string[] | "*">;
  /** The dialog includes fields from elsewhere that Scout can't read (other than AEM's style tab, whose only field is the reserved `cq:styleIds`). */
  includesUnread: boolean;
};

const STYLE_TAB = /\/cq\/gui\/components\/authoring\/dialog\/style\//;

export function dialogLevel(dialog: XmlElement | undefined): DialogLevel {
  const level: DialogLevel = { fields: new Map(), hidden: [], hiddenChildren: new Map(), includesUnread: false };
  if (dialog === undefined) return level;
  const visit = (el: XmlElement, path: string) => {
    if (attr(el, "sling:hideResource") === "{Boolean}true") level.hidden.push(path);
    const hideChildren = attr(el, "sling:hideChildren");
    if (hideChildren !== undefined) {
      const typed = typedValue(hideChildren);
      const names = "valueSet" in typed ? typed.valueSet.map(String) : [String(typed.value)];
      level.hiddenChildren.set(path, names.includes("*") ? "*" : names);
    }
    if (attr(el, "sling:resourceType") === "granite/ui/components/coral/foundation/include" && !STYLE_TAB.test(attr(el, "path") ?? "")) {
      level.includesUnread = true;
    }
    const prop = fieldProp(attr(el, "name"));
    if (prop !== undefined) level.fields.set(path, { prop, declared: fieldDeclared(el) });
    for (const child of el.children) visit(child, path === "" ? child.name : `${path}/${child.name}`);
  };
  visit(dialog, "");
  return level;
}

/**
 * The prop a dialog field writes (`name="./title"` → `title`), or undefined for one a use never records as a prop
 * value: a helper (`./x@Delete`), a child node's property (`./image/file`), or a reserved JCR, Sling or CQ name.
 */
function fieldProp(name: string | undefined): string | undefined {
  if (!name?.startsWith("./")) return undefined;
  const prop = name.slice(2);
  return prop === "" || prop.includes("@") || prop.includes("/") || RESERVED.test(prop) ? undefined : prop;
}

const CHECKBOX = /\/form\/(?:checkbox|switch)$/;

/**
 * A dialog field's declared prop. A checkbox's default is its `checked` state (its `value` is what it submits when
 * ticked); any other field's is its `value`. A default written as an expression (`${…}`) is a default that isn't a
 * literal; an empty one is none.
 */
function fieldDeclared(el: XmlElement): DeclaredProp {
  const declared: DeclaredProp = {};
  if (attr(el, "required") === "{Boolean}true") declared.required = true;
  const checkbox = CHECKBOX.test(attr(el, "sling:resourceType") ?? "");
  const raw = attr(el, checkbox ? "checked" : "value");
  if (raw === undefined || raw === "") return declared;
  if (raw.includes("${")) {
    declared.hasDefault = true;
    return declared;
  }
  const typed = typedValue(raw);
  if (checkbox) declared.default = "value" in typed && (typed.value === true || typed.value === "true");
  else declared.default = "value" in typed ? typed.value : null;
  return declared;
}

const under = (path: string, parent: string) => path === parent || path.startsWith(`${parent}/`);

/** The props a chain of dialogs declares, the component's own first, merged from the furthest super type down. */
export function mergedProps(levels: readonly DialogLevel[]): Record<string, DeclaredProp> {
  const merged = new Map<string, { prop: string; declared: DeclaredProp }>();
  for (const level of [...levels].reverse()) {
    for (const hidden of level.hidden) for (const path of [...merged.keys()]) if (under(path, hidden)) merged.delete(path);
    for (const [parent, names] of level.hiddenChildren) {
      for (const path of [...merged.keys()]) {
        if (!path.startsWith(`${parent}/`)) continue;
        const child = path.slice(parent.length + 1).split("/")[0] ?? "";
        if (names === "*" || names.includes(child)) merged.delete(path);
      }
    }
    for (const [path, field] of level.fields) merged.set(path, field);
  }
  const props: Record<string, DeclaredProp> = {};
  for (const { prop, declared } of merged.values()) props[prop] = declared;
  return props;
}

/** A resource type as Scout can read it: a project component, a Core Component in a checkout, a folder (nothing to inherit), or nothing it can read. */
type SuperType =
  | { kind: "component"; dialog: XmlElement | undefined; superType: string | null; title?: string }
  | { kind: "folder" }
  | null;

/** Reads Core Components' component definitions and dialogs from a checkout, once each. */
function coreComponentsReader(checkout: string | undefined, warn: (message: string) => void): (resourceType: string) => SuperType {
  const apps = checkout === undefined ? undefined : join(checkout, "content", "src", "content", "jcr_root", "apps");
  if (checkout !== undefined && (apps === undefined || !existsSync(apps))) {
    warn(`"aem.coreComponents" in scout.config.json is ${checkout}, which isn't an AEM Core Components checkout (no content/src/content/jcr_root/apps), so components based on Core Components may have props Scout can't list.`);
  }
  const cache = new Map<string, SuperType>();
  const readXml = (path: string): XmlElement | undefined => {
    try {
      return existsSync(path) ? parseXml(readFileSync(path, "utf8")) : undefined;
    } catch {
      return undefined;
    }
  };
  return (resourceType) => {
    if (apps === undefined || !existsSync(apps) || !resourceType.startsWith("core/")) return null;
    const cached = cache.get(resourceType);
    if (cached !== undefined) return cached;
    const definition = readXml(join(apps, resourceType, ".content.xml"));
    const read: SuperType =
      definition === undefined
        ? null
        : attr(definition, "jcr:primaryType") === "cq:Component"
          ? {
              kind: "component",
              dialog: readXml(join(apps, resourceType, "_cq_dialog", ".content.xml")),
              superType: attr(definition, "sling:resourceSuperType") ?? null,
              ...(attr(definition, "jcr:title") ? { title: attr(definition, "jcr:title") as string } : {}),
            }
          : { kind: "folder" };
    cache.set(resourceType, read);
    return read;
  };
}

/**
 * A component's declared props: its dialog's fields merged with its super types', or undefined when the chain
 * declares none. `hasRest` when the chain leaves what Scout can read (a super type in neither the project nor the
 * Core Components checkout) or a dialog includes fields Scout can't read.
 */
function declaredProps(own: XmlElement | undefined, superType: string | null, lookup: (resourceType: string) => SuperType): DeclaredPropApi | undefined {
  const levels = [dialogLevel(own)];
  let complete = true;
  const seen = new Set<string>();
  for (let next = superType; next !== null; ) {
    if (seen.has(next) || seen.size > 20) break;
    seen.add(next);
    const found = lookup(next);
    if (found === null) {
      complete = false;
      break;
    }
    if (found.kind === "folder") break;
    levels.push(dialogLevel(found.dialog));
    next = found.superType;
  }
  const props = mergedProps(levels);
  if (Object.keys(props).length === 0) return undefined;
  return { props, hasRest: !complete || levels.some((l) => l.includesUnread) };
}

/** The Core Component a resource type names (`core/wcm/components/teaser/v2/teaser` → `teaser/v2`), if it does. */
function coreComponentId(resourceType: string): ComponentId | null {
  const m = /^core\/wcm\/components\/(.+)\/(v\d+)\/[^/]+$/.exec(resourceType);
  if (!m) return null;
  return { kind: `${DIALECT}-component`, export: `${m[1]}/${m[2]}`, source: { type: "external", package: CORE_COMPONENTS_PACKAGE } };
}

/** The Core Components version the project's root pom names (`core.wcm.components.version`), if it names one. */
function coreComponentsVersion(scanRoot: string): string | null {
  const pom = join(scanRoot, "pom.xml");
  if (!existsSync(pom)) return null;
  return /<core\.wcm\.components\.version>([^<]+)</.exec(readFileSync(pom, "utf8"))?.[1]?.trim() ?? null;
}

type ParsedAem = Extract<ParsedFile, { kind: "aem-xml" } | { kind: "htl" }>;
const isAem = (parsed: ParsedFile): parsed is ParsedAem => parsed.kind === "aem-xml" || parsed.kind === "htl";

export const aemAdapter: FrameworkAdapter = {
  manifest: { id: DIALECT, model: "template", extensions: [".xml", ".html"] },

  parse(filePath, source) {
    const path = filePath.split("\\").join("/");
    if (!isReadable(path, source)) return { kind: "unsupported" };
    if (path.endsWith(".html")) return { kind: "htl", source };
    return { kind: "aem-xml", root: parseXml(source), source };
  },

  claim: (file) => isAem(file.parsed),

  prepare(claimed, context) {
    const byPath = new Map(claimed.map((f) => [f.definitionPath, f] as const));
    const components = new Map<string, AemComponent>();

    // Component folders: `jcr_root/apps/<resource type>/.content.xml` declaring a `cq:Component`.
    for (const file of claimed) {
      const { parsed } = file;
      if (parsed.kind !== "aem-xml" || attr(parsed.root, "jcr:primaryType") !== "cq:Component") continue;
      const inJcr = jcrPath(file.definitionPath);
      if (inJcr === null || !inJcr.startsWith("apps/") || !inJcr.endsWith("/.content.xml")) continue;
      const resourceType = inJcr.slice("apps/".length, -"/.content.xml".length);
      const folder = posix.dirname(file.definitionPath);
      const name = attr(parsed.root, "jcr:title") || resourceType.split("/").at(-1) || resourceType;
      const component = (filePath: string): ComponentId => ({ kind: `${DIALECT}-component`, export: name, source: { type: "local", filePath } });
      const id = component(posix.dirname(file.graphKey));
      const dialog = byPath.get(`${folder}/_cq_dialog/.content.xml`)?.parsed;
      components.set(resourceType, {
        resourceType,
        id,
        superType: attr(parsed.root, "sling:resourceSuperType") ?? null,
        dialog: dialog?.kind === "aem-xml" ? dialog.root : undefined,
        // A local definition names its file output-root-relative, the form seeds use.
        definition: {
          componentId: component(folder),
          exportName: name,
          isDefault: false,
          detector: "aem-component",
          loc: { file: file.definitionPath, line: parsed.root.line, column: parsed.root.column },
        },
      });
    }

    // Declared props through each component's super types, and what it is based on.
    const coreVersion = coreComponentsVersion(context.scanRoot);
    const readCore = coreComponentsReader(context.config.aem?.coreComponents, context.scanWarning);
    const lookup = (resourceType: string): SuperType => {
      const local = components.get(resourceType);
      return local !== undefined ? { kind: "component", dialog: local.dialog, superType: local.superType } : readCore(resourceType);
    };
    for (const c of components.values()) {
      const declared = declaredProps(c.dialog, c.superType, lookup);
      if (declared !== undefined) c.definition.declared = declared;
      const base = c.superType === null ? undefined : components.get(c.superType);
      const core = c.superType === null ? null : coreComponentId(c.superType);
      if (base !== undefined) c.definition.basedOn = { componentId: base.definition.componentId, version: null };
      else if (core !== null && c.superType !== null) {
        // Core's own title ("Content Fragment (v1)") when a checkout holds it: its resource path can't say where words break.
        const read = readCore(c.superType);
        const title = read?.kind === "component" ? read.title : undefined;
        c.definition.basedOn = { componentId: core, version: coreVersion, ...(title !== undefined ? { title } : {}) };
      }
    }
    context.define([...components.values()].map((c) => c.definition));

    const resolveType = (resourceType: string | undefined): ComponentId | null =>
      resourceType === undefined ? null : (components.get(resourceType)?.id ?? coreComponentId(resourceType));

    for (const file of claimed) {
      try {
        emitUses(file, context, resolveType, components);
      } catch (err) {
        context.onEmitError(file.absPath, err);
      }
    }

    const prepared: Prepared = {
      packageVersion: (packageName) => (packageName === CORE_COMPONENTS_PACKAGE ? coreVersion : undefined),
    };
    return prepared;
  },

  emit() {
    // Every file is emitted in `prepare`, once every component is known.
  },
};

/** One file's uses: content nodes that name a component, or a template's includes. */
function emitUses(
  file: FileRef,
  context: PrepareContext,
  resolveType: (resourceType: string | undefined) => ComponentId | null,
  components: ReadonlyMap<string, AemComponent>,
): void {
  const { parsed } = file;
  const inJcr = jcrPath(file.definitionPath) ?? "";
  if (parsed.kind === "aem-xml" && (inJcr.startsWith("content/") || inJcr.startsWith("conf/"))) {
    const fb = context.graph.beginFile(file.graphKey, DIALECT);
    const visit = (el: XmlElement, owner: ComponentId | null) => {
      const key = attr(el, "sling:resourceType");
      const componentId = resolveType(key);
      let childOwner = owner;
      if (key !== undefined && componentId !== null) {
        const props = Object.entries(el.attrs).filter(([name]) => !RESERVED.test(name)).map(([name, raw]) => propUsage(name, raw));
        fb.addKeyedUsage({ key, componentId, loc: { line: el.line, column: el.column }, props, owner });
        childOwner = componentId;
      }
      for (const child of el.children) visit(child, childOwner);
    };
    visit(parsed.root, null);
    return;
  }
  if (parsed.kind === "htl") {
    // `apps/<resource type>/<template>.html`: the template's own component owns its includes.
    const owner = components.get(posix.dirname(inJcr).slice("apps/".length))?.id ?? null;
    const includes = matchesWithPositions(parsed.source, /resourceType\s*=\s*'([^']+)'/g);
    if (includes.length === 0) return;
    const fb = context.graph.beginFile(file.graphKey, DIALECT);
    for (const { value: key, line, column } of includes) {
      const componentId = resolveType(key);
      if (componentId !== null) fb.addKeyedUsage({ key, componentId, loc: { line, column }, props: [], owner });
    }
  }
}
