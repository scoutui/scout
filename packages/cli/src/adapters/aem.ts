/**
 * AEM, read from git: FileVault XML under `jcr_root/` and HTL templates.
 *
 * - A component is a folder under `jcr_root/apps/` whose `.content.xml` is a `cq:Component`, named by its
 *   `jcr:title`. Its dialog's fields are its declared props, merged with its super types'.
 * - A use is a content node whose `sling:resourceType` names a component, with the node's properties as prop values
 *   and the nearest enclosing component node as its owner, or a `data-sly-resource` include in a template.
 * - A Core Component used directly belongs to the Core Components package, at the version the project's pom names.
 */
import { existsSync, readFileSync } from "node:fs";
import { join, posix } from "node:path";
import type { ComponentId, PropUsage } from "@scoutui/reference-graph";
import type { DeclaredProp, DeclaredPropApi } from "@scoutui/scan-format";
import type { LocalDefinition } from "../local-index/types.js";
import type { ParsedFile } from "../parse-by-ext.js";
import type { FileRef, FrameworkAdapter, PrepareContext } from "./adapter.js";
import { matchesWithPositions, parseXml, type XmlElement } from "./aem/xml.js";

const DIALECT = "htl";
/** The Maven package Core Components ship in. */
export const CORE_COMPONENTS_PACKAGE = "com.adobe.cq/core.wcm.components";
/** Longer files are generated content exports. */
const MAX_FILE_LENGTH = 2 * 1024 * 1024;
/** Names AEM and JCR reserve, which are never a component's own prop. */
const RESERVED = /^(jcr:|sling:|cq:|xmlns|mix:|rep:)/;
/** Longer text is content: a value the use sets, not one to list. */
const MAX_LISTED_TEXT = 80;
const MAX_SUPER_TYPES = 20;

/** A file's path inside its FileVault package; null outside `jcr_root/`. */
function jcrPath(path: string): string | null {
  const posixPath = path.replaceAll("\\", "/");
  const at = posixPath.indexOf("/jcr_root/");
  if (at >= 0) return posixPath.slice(at + "/jcr_root/".length);
  return posixPath.startsWith("jcr_root/") ? posixPath.slice("jcr_root/".length) : null;
}

/** XML anywhere under `jcr_root/` but DAM assets, and HTML under `apps/`. */
function isAemPath(path: string): boolean {
  const inJcr = jcrPath(path);
  if (inJcr === null || inJcr.startsWith("content/dam/")) return false;
  return path.endsWith(".xml") || inJcr.startsWith("apps/");
}

/** A resource type as components are keyed: relative to Sling's search paths. */
const relativeType = (resourceType: string): string => resourceType.replace(/^\/(?:apps|libs)\//, "");

const attr = (el: XmlElement, name: string): string | undefined => el.attrs[name];
const resourceTypeOf = (el: XmlElement, name: "sling:resourceType" | "sling:resourceSuperType"): string | undefined => {
  const value = attr(el, name);
  return value === undefined ? undefined : relativeType(value);
};

/** A component's dialog in any of FileVault's forms: a `cq:dialog` child, `_cq_dialog/.content.xml`, or `_cq_dialog.xml`. */
function dialogOf(definition: XmlElement, readBeside: (relativePath: string) => XmlElement | undefined): XmlElement | undefined {
  return definition.children.find((child) => child.name === "cq:dialog") ?? readBeside("_cq_dialog/.content.xml") ?? readBeside("_cq_dialog.xml");
}

// AEM's typed property values: {Boolean}true, {Long}5, {Double}1.5, and [a,b] arrays.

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

/** A boolean property is written typed (`{Boolean}true`) or plain (`true`). */
const isTrue = (raw: string | undefined): boolean => raw === "true" || raw === "{Boolean}true";

const shorten = (v: string | number | boolean) => (typeof v === "string" && v.length > MAX_LISTED_TEXT ? `${v.slice(0, MAX_LISTED_TEXT)}…` : v);

function propUsage(name: string, raw: string): PropUsage {
  const typed = typedValue(raw);
  if ("valueSet" in typed) return { name, tier: "written", valueSet: typed.valueSet.map(shorten) };
  const { value } = typed;
  if (typeof value === "string" && (value.length > MAX_LISTED_TEXT || /<[a-z][\s\S]*>/i.test(value))) return { name, tier: "dynamic" };
  return { name, tier: "written", value };
}

type AemComponent = {
  resourceType: string;
  /** Names its folder scan-root-relative, as engine ids do; `definition.componentId` names it output-root-relative. */
  id: ComponentId;
  definition: LocalDefinition;
  superType: string | null;
  dialog: XmlElement | undefined;
};

/**
 * One dialog's part in a component's props, by each node's path in the dialog. Sling Resource Merger merges a
 * dialog over its super type's: a field at the same path overrides, `sling:hideResource` removes the node there,
 * and `sling:hideChildren` removes the children it names.
 */
type DialogLevel = {
  fields: Map<string, { prop: string; declared: DeclaredProp }>;
  hidden: string[];
  hiddenChildren: Map<string, readonly string[] | "*">;
  /** It includes fields from elsewhere, other than AEM's style tab, whose one field is reserved. */
  includesUnread: boolean;
};

const STYLE_TAB = /\/cq\/gui\/components\/authoring\/dialog\/style\//;

export function dialogLevel(dialog: XmlElement | undefined): DialogLevel {
  const level: DialogLevel = { fields: new Map(), hidden: [], hiddenChildren: new Map(), includesUnread: false };
  if (dialog === undefined) return level;
  const visit = (el: XmlElement, path: string) => {
    if (isTrue(attr(el, "sling:hideResource"))) level.hidden.push(path);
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

/** The prop a field writes (`./title` → `title`); none for a helper (`./x@Delete`), a child node's property (`./image/file`) or a reserved name. */
function fieldProp(name: string | undefined): string | undefined {
  if (!name?.startsWith("./")) return undefined;
  const prop = name.slice(2);
  return prop === "" || prop.includes("@") || prop.includes("/") || RESERVED.test(prop) ? undefined : prop;
}

const CHECKBOX = /\/form\/(?:checkbox|switch)$/;

/** A checkbox's default is `checked` (its `value` is what it submits); any other field's is its `value`. An expression (`${…}`) is a non-literal default. */
function fieldDeclared(el: XmlElement): DeclaredProp {
  const declared: DeclaredProp = {};
  if (isTrue(attr(el, "required"))) declared.required = true;
  const checkbox = CHECKBOX.test(attr(el, "sling:resourceType") ?? "");
  const raw = attr(el, checkbox ? "checked" : "value");
  if (raw === undefined || raw === "") return declared;
  if (raw.includes("${")) {
    declared.hasDefault = true;
    return declared;
  }
  const typed = typedValue(raw);
  if (checkbox) declared.default = isTrue(raw);
  else declared.default = "value" in typed ? typed.value : null;
  return declared;
}

const under = (path: string, parent: string) => path === parent || path.startsWith(`${parent}/`);

/** `levels` is the component's own dialog, then each super type's. */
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

/** What a super type resolves to; `null` when Scout can't read it. A folder has nothing to inherit. */
type SuperType =
  | { kind: "component"; dialog: XmlElement | undefined; superType: string | null; title?: string }
  | { kind: "folder" }
  | null;

/** Reads each Core Component from the checkout once. */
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
    const title = definition === undefined ? undefined : attr(definition, "jcr:title");
    const read: SuperType =
      definition === undefined
        ? null
        : attr(definition, "jcr:primaryType") === "cq:Component"
          ? {
              kind: "component",
              dialog: dialogOf(definition, (relativePath) => readXml(join(apps, resourceType, relativePath))),
              superType: resourceTypeOf(definition, "sling:resourceSuperType") ?? null,
              ...(title ? { title } : {}),
            }
          : { kind: "folder" };
    cache.set(resourceType, read);
    return read;
  };
}

/** Undefined when the chain declares no props. `hasRest` when Scout can't read a super type, or an include, in the chain. */
function declaredProps(own: XmlElement | undefined, superType: string | null, lookup: (resourceType: string) => SuperType): DeclaredPropApi | undefined {
  const levels = [dialogLevel(own)];
  let complete = true;
  const seen = new Set<string>();
  for (let next = superType; next !== null; ) {
    if (seen.has(next) || seen.size > MAX_SUPER_TYPES) break;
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

/** `core/wcm/components/teaser/v2/teaser` is the Core Component `teaser/v2`. */
function coreComponentId(resourceType: string): ComponentId | null {
  const m = /^core\/wcm\/components\/(.+)\/(v\d+)\/[^/]+$/.exec(resourceType);
  if (!m) return null;
  return { kind: `${DIALECT}-component`, export: `${m[1]}/${m[2]}`, source: { type: "external", package: CORE_COMPONENTS_PACKAGE } };
}

/** The root pom's `core.wcm.components.version`. */
function coreComponentsVersion(scanRoot: string): string | null {
  const pom = join(scanRoot, "pom.xml");
  if (!existsSync(pom)) return null;
  return /<core\.wcm\.components\.version>([^<]+)</.exec(readFileSync(pom, "utf8"))?.[1]?.trim() ?? null;
}

type ParsedAem = Extract<ParsedFile, { kind: "aem-xml" } | { kind: "htl" }>;
const isAem = (parsed: ParsedFile): parsed is ParsedAem => parsed.kind === "aem-xml" || parsed.kind === "htl";

export const aemAdapter: FrameworkAdapter = {
  manifest: { id: DIALECT, model: "template", extensions: [".xml", ".html"] },

  reads: isAemPath,

  parse(filePath, source) {
    if (!isAemPath(filePath) || source.length > MAX_FILE_LENGTH) return { kind: "unsupported" };
    if (filePath.endsWith(".xml")) return { kind: "aem-xml", root: parseXml(source), source };
    return source.includes("data-sly-") ? { kind: "htl", source } : { kind: "unsupported" };
  },

  claim: (file) => isAem(file.parsed),

  prepare(claimed, context) {
    const byPath = new Map(claimed.map((f) => [f.definitionPath, f] as const));
    const components = new Map<string, AemComponent>();

    const parsedXml = (definitionPath: string): XmlElement | undefined => {
      const parsed = byPath.get(definitionPath)?.parsed;
      return parsed?.kind === "aem-xml" ? parsed.root : undefined;
    };

    // `jcr_root/apps/<resource type>/.content.xml` declaring a `cq:Component`.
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
      components.set(resourceType, {
        resourceType,
        id,
        superType: resourceTypeOf(parsed.root, "sling:resourceSuperType") ?? null,
        dialog: dialogOf(parsed.root, (relativePath) => parsedXml(`${folder}/${relativePath}`)),
        definition: {
          componentId: component(folder),
          exportName: name,
          isDefault: false,
          detector: "aem-component",
          loc: { file: file.definitionPath, line: parsed.root.line, column: parsed.root.column },
        },
      });
    }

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
        // Core's own title, since `contentfragment/v1` can't say where its words break.
        const read = readCore(c.superType);
        const title = read?.kind === "component" ? read.title : undefined;
        c.definition.basedOn = { componentId: core, version: coreVersion, ...(title !== undefined ? { title } : {}) };
      }
    }
    context.define([...components.values()].map((c) => c.definition));

    const resolveType = (resourceType: string): ComponentId | null => components.get(resourceType)?.id ?? coreComponentId(resourceType);

    for (const file of claimed) {
      try {
        emitUses(file, context, resolveType, components);
      } catch (err) {
        context.onEmitError(file.absPath, err);
      }
    }

    return { packageVersion: (packageName) => (packageName === CORE_COMPONENTS_PACKAGE ? coreVersion : undefined) };
  },

  emit() {
    // `prepare` emits.
  },
};

/** `resourceType='…'` in an HTL expression, in either quote. */
const INCLUDED_TYPE = /resourceType\s*=\s*(?:'([^']+)'|"([^"]+)")/g;

/** Content nodes that name a component, or a template's includes. */
function emitUses(
  file: FileRef,
  context: PrepareContext,
  resolveType: (resourceType: string) => ComponentId | null,
  components: ReadonlyMap<string, AemComponent>,
): void {
  const { parsed } = file;
  const inJcr = jcrPath(file.definitionPath) ?? "";
  if (parsed.kind === "aem-xml" && (inJcr.startsWith("content/") || inJcr.startsWith("conf/"))) {
    const fb = context.graph.beginFile(file.graphKey, DIALECT);
    const visit = (el: XmlElement, owner: ComponentId | null) => {
      const key = attr(el, "sling:resourceType");
      const componentId = key === undefined ? null : resolveType(relativeType(key));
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
    // The component whose folder holds the template owns its includes.
    const owner = components.get(posix.dirname(inJcr).slice("apps/".length))?.id ?? null;
    const includes = matchesWithPositions(parsed.source, INCLUDED_TYPE);
    if (includes.length === 0) return;
    const fb = context.graph.beginFile(file.graphKey, DIALECT);
    for (const { value: key, line, column } of includes) {
      const componentId = resolveType(relativeType(key));
      if (componentId !== null) fb.addKeyedUsage({ key, componentId, loc: { line, column }, props: [], owner });
    }
  }
}
