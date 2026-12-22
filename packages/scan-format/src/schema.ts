import { z } from "zod";
import { componentKey } from "./component-key.js";
import { SCHEMA_VERSION } from "./schema-version.js";

/** A non-null, non-array object. */
export function isPlainObject(value: unknown): value is object {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** A nested shape typed here in TypeScript, checked as a plain object only. */
const plainObject = <T>() => z.custom<T>((value) => isPlainObject(value));

const nonEmptyString = z.string().min(1);
const finiteNumber = z.number().finite();
/** A string `Date.parse` accepts. */
const timestamp = z.string().refine((value) => !Number.isNaN(Date.parse(value)));

/** Adds a cross-field issue at `path`, relative to the refined value. */
function fail(ctx: z.RefinementCtx, path: (string | number)[]): void {
  ctx.addIssue({ code: z.ZodIssueCode.custom, path });
}

/** A value in an open list whose `kind` this version doesn't know. Its other fields are kept, unchecked. */
type OtherKind = { kind: string };

/**
 * An open list keyed by `kind`: a known kind is checked against its variant, and any other non-empty kind passes
 * with its other fields kept, unchecked.
 */
function openKinds<
  Variants extends [z.ZodDiscriminatedUnionOption<"kind">, ...z.ZodDiscriminatedUnionOption<"kind">[]],
>(...variants: Variants): z.ZodType<z.infer<Variants[number]> | OtherKind> {
  const known = z.discriminatedUnion("kind", variants);
  const other = z
    .object({ kind: nonEmptyString })
    .passthrough()
    .superRefine((value, ctx) => {
      // A known kind gets here only when its variant failed: its variant's issues, at their fields, reject it.
      if (!known.optionsMap.has(value.kind)) return;
      for (const issue of known.safeParse(value).error?.issues ?? []) ctx.addIssue(issue);
    });
  return z.union([known, other]);
}

/** An open list of plain values: any non-empty string passes, including one this version doesn't know. */
const openValue = nonEmptyString;

/**
 * The variants of an open `kind` list that this scanner writes: `T` without the fallback for a kind it doesn't know.
 * The scanner builds these values as `Known<T>`, so the compiler checks each one against its variant.
 */
export type Known<T extends { kind: string }> = T extends unknown ? (string extends T["kind"] ? never : T) : never;

/**
 * Whether an open-list value has the known `kind`, narrowing it to that variant. The narrowing holds for a value
 * `validateArtifact` accepted, which checks a known kind's fields, and for one the scanner built as `Known<T>`.
 */
export function isKind<T extends { kind: string }, const K extends Known<T>["kind"]>(
  value: T,
  kind: K,
): value is Extract<T, { kind: K }> {
  return value.kind === kind;
}

/** The fields naming a repository declaration, in both an identity and an attribution target. */
const repositoryDeclarationFields = { repoId: nonEmptyString, filePath: nonEmptyString, exportName: nonEmptyString };

const identitySchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("package-export"), packageName: nonEmptyString, publicEntry: z.string(), exportName: nonEmptyString }),
  z.object({ kind: z.literal("repository-declaration"), ...repositoryDeclarationFields }),
  z.object({ kind: z.literal("tag"), tagName: nonEmptyString }),
]);
export type Identity = z.infer<typeof identitySchema>;

/** An open list: any non-empty string passes, including a framework this version doesn't know. */
const frameworkSchema = openValue;
export type Framework = z.infer<typeof frameworkSchema>;

const creditSchema = openKinds(
  z.object({ kind: z.literal("render") }),
  z.object({ kind: z.literal("argument"), callee: z.string(), index: finiteNumber }),
);
export type Credit = z.infer<typeof creditSchema>;

const sourceLocSchema = z.object({ file: z.string(), line: finiteNumber, column: finiteNumber });
export type SourceLoc = z.infer<typeof sourceLocSchema>;

const traceStepSchema = openKinds(
  z.object({ kind: z.literal("import"), specifier: z.string(), name: z.string() }),
  z.object({ kind: z.literal("tag"), written: z.string() }),
  /** `mayAddProps`: the wrapper may pass the component props the use doesn't write. Absent for one that passes them through unchanged (`memo`, `forwardRef`). */
  z.object({ kind: z.literal("hoc"), callee: z.string(), mayAddProps: z.literal(true).optional() }),
  z.object({ kind: z.literal("lazy"), callee: z.string() }),
  z.object({ kind: z.literal("dynamic-map"), mapName: z.string(), mapLoc: sourceLocSchema }),
  z.object({ kind: z.literal("helper-call"), callee: z.string(), calleeFile: z.string() }),
  z.object({ kind: z.literal("prop-forward"), bindingName: z.string(), constructionSite: sourceLocSchema }),
);
export type TraceStep = z.infer<typeof traceStepSchema>;

/** The codes this scanner writes for a `chain-bailed` reason. The scan file's list is open. */
export type ChainBailedCode = "cycle-detected" | "chain-too-deep";

const unresolvedReasonSchema = openKinds(
  z.object({ kind: z.literal("package-not-installed"), packageName: nonEmptyString }),
  z.object({ kind: z.literal("module-not-found") }),
  z.object({ kind: z.literal("unbound-name"), name: nonEmptyString }),
  z.object({ kind: z.literal("chain-bailed"), code: openValue }),
);
export type UnresolvedReason = z.infer<typeof unresolvedReasonSchema>;

const resolutionSchema = z.discriminatedUnion("status", [
  z.object({ status: z.literal("resolved"), componentId: z.string() }),
  z.object({
    status: z.literal("unresolved"),
    reason: unresolvedReasonSchema,
    /** Never present on an unresolved occurrence. */
    componentId: z.never().optional(),
  }),
]);
export type Resolution = z.infer<typeof resolutionSchema>;

/**
 * Per-occurrence prop value (keyed by prop name on an occurrence's `props`).
 * Same tiers as PropUsage minus `name`. Absent prop → key omitted.
 */
export type PropValueState =
  | { tier: "written"; value: string | number | boolean | null }
  | { tier: "written"; valueSet: (string | number | boolean)[] }
  | { tier: "reference"; ref: string }
  | { tier: "dynamic" };

const occurrenceSchema = z.object({
  occurrenceId: nonEmptyString,
  resolution: resolutionSchema,
  filePath: z.string(),
  /** The name of the deepest package in `meta.scope.packages` whose folder holds `filePath`. Present only when `meta.scope.packages` has more than one entry. */
  usedIn: nonEmptyString.optional(),
  line: finiteNumber,
  column: finiteNumber,
  credit: creditSchema,
  trace: z.array(traceStepSchema),
  /**
   * The reference the file renders the component through, with its member path (`SettingsHeader`,
   * `Filters.FilterBar`). Present only when it names the component differently from its declaration.
   */
  writtenName: nonEmptyString.optional(),
  props: z.record(z.string(), plainObject<PropValueState>()),
  events: z.array(z.string()).optional(),
  ownerComponentId: z.string().optional(),
});
export type Occurrence = z.infer<typeof occurrenceSchema>;
export type ResolvedOccurrence = Occurrence & { resolution: { status: "resolved"; componentId: string } };

const attributionTargetSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("package"), packageName: nonEmptyString }),
  z.object({ kind: z.literal("repository"), ...repositoryDeclarationFields }),
]);
export type AttributionTarget = z.infer<typeof attributionTargetSchema>;

const evidenceRecordSchema = z.object({
  source: openValue,
  strength: openValue,
  /** Repository-relative file, or a package coordinate. Never an absolute path. */
  locator: z.union([
    z.object({ filePath: z.string(), line: finiteNumber }),
    z.object({ packageName: z.string(), version: z.string().nullable() }),
  ]),
  target: attributionTargetSchema.optional(),
  disposition: openValue,
});
export type EvidenceRecord = z.infer<typeof evidenceRecordSchema>;

/** An evidence record as this scanner writes it: `source`, `strength` and `disposition` hold only values it knows. */
export type KnownEvidenceRecord = EvidenceRecord & {
  source: "registration" | "global-declaration" | "cem" | "tag-map";
  strength: "observed" | "declared";
  disposition: "supports" | "candidate" | "contradicts" | "unresolved";
};

const tagAttributionSchema = z.discriminatedUnion("status", [
  z.object({
    status: z.literal("resolved"),
    target: attributionTargetSchema,
    confidence: openValue,
    evidence: z.array(evidenceRecordSchema),
  }),
  z.object({ status: z.literal("unknown"), reason: openValue, evidence: z.array(evidenceRecordSchema) }),
  z.object({
    status: z.literal("conflict"),
    strongestClass: openValue,
    candidates: z.array(attributionTargetSchema),
    evidence: z.array(evidenceRecordSchema),
  }),
]);
export type TagAttribution = z.infer<typeof tagAttributionSchema>;

/** A tag attribution as this scanner writes it: its open values and its evidence hold only values it knows. */
export type KnownTagAttribution = { evidence: KnownEvidenceRecord[] } & (
  | (Extract<TagAttribution, { status: "resolved" }> & { confidence: KnownEvidenceRecord["strength"] })
  | (Extract<TagAttribution, { status: "unknown" }> & { reason: "absent" | "unresolved" })
  | (Extract<TagAttribution, { status: "conflict" }> & { strongestClass: KnownEvidenceRecord["strength"] })
);

/** One enumerable value bucket in a component-grain prop distribution. */
export type PropValueEntry =
  | { provenance: "written"; value: string | number | boolean | null; count: number }
  | { provenance: "written"; valueSet: (string | number | boolean)[]; count: number }
  | { provenance: "reference"; ref: string; count: number };

const propDistributionSchema = z.object({
  values: z.array(plainObject<PropValueEntry>()),
  dynamic: finiteNumber,
  omitted: finiteNumber,
  other: finiteNumber.optional(),
  truncated: finiteNumber.optional(),
});
export type PropDistribution = z.infer<typeof propDistributionSchema>;

/**
 * One prop in a declared API. Every field is explicit-only: present iff the
 * declaration (the component's code, or what its package ships) states it.
 */
export type DeclaredProp = {
  /** Inline type annotation as verbatim source text (Vue type-literal only;
   *  absent for React, where a destructure exposes no reliable type). */
  type?: string;
  /** Optionality when stated. Vue: from the `?` marker. React: `false` when the
   *  prop has any default (a default makes it optional), else from `propTypes`
   *  (`true` for `.isRequired`); otherwise absent. */
  required?: boolean;
  /** Literal default value, when the default is a literal. Same union as
   *  `PropValueEntry.value`, so it stringifies identically to observed written
   *  values. Absent for no default or a non-literal default. */
  default?: string | number | boolean | null;
  /** `true` for a default that isn't a literal, `false` for no default. Absent
   *  when `default` holds a literal, or when the scan didn't read the default. */
  hasDefault?: boolean;
  /** The identifier or dotted path a non-literal default names, such as
   *  `defaultIcon` or `theme.size`. Only with `hasDefault: true`. */
  defaultRef?: string;
};

/** The declared prop fields that break the default contract, as field names. */
function invalidDefaultFields(prop: DeclaredProp): (keyof DeclaredProp)[] {
  const fields: (keyof DeclaredProp)[] = [];
  const { hasDefault, defaultRef } = prop;
  if (hasDefault !== undefined && typeof hasDefault !== "boolean") fields.push("hasDefault");
  else if (hasDefault === false && prop.default !== undefined) fields.push("hasDefault");
  if (defaultRef !== undefined && (hasDefault !== true || typeof defaultRef !== "string" || defaultRef === "")) {
    fields.push("defaultRef");
  }
  return fields;
}

/**
 * Declared prop API: for a local component, read from its own code; for a
 * package export or a tag attributed to a package, read from what the
 * installed package ships. Absent on a component when neither can be read.
 */
export type DeclaredPropApi = {
  /** Prop name → what the site explicitly states. Keys in source order. */
  props: Record<string, DeclaredProp>;
  /** Component destructures `...rest` / declares an index signature, or its package's declaration inherits props the scan can't list. */
  hasRest: boolean;
  /** For a package component, what the API was read from: `"manifest"` for the package's Custom Elements Manifest, `"propsOption"` for a Vue component's `props` option, `"propTypes"` for a React component's `propTypes`, `"types"` for a React or Vue component's TypeScript declarations, `"metadata"` for an Angular library's compiled metadata in its typings. Open-valued; absent for a local component. */
  source?: string;
};

export type CompositionRollup = {
  /** child componentId → count of occurrences owned by this component (owner-edge children). */
  rendersByCount: Record<string, number>;
  /** parent componentId → count of occurrences in which this component is owned by that parent. */
  renderedByCount: Record<string, number>;
  /** # of this component's occurrences with no ownerComponentId. */
  isRootCount: number;
  /** # of this component's occurrences whose component has empty rendersByCount. */
  isLeafCount: number;
};

const componentSchema = z
  .object({
    id: z.string(),
    identity: identitySchema,
    /** Package exports and repository declarations only; absent on tags. */
    framework: frameworkSchema.optional(),
    /** Tag identities only; computed from this scan's evidence. */
    attribution: tagAttributionSchema.optional(),
    stats: z.object({ occurrenceCount: finiteNumber, fileCount: finiteNumber }),
    usage: z.enum(["direct", "root", "none"]),
    props: z.record(z.string(), propDistributionSchema),
    events: z.record(z.string(), z.object({ boundCount: finiteNumber })).optional(),
    /** The distinct `writtenName` values of the component's occurrences, most used first. Absent when none. */
    writtenNames: z.array(nonEmptyString).optional(),
    composition: plainObject<CompositionRollup>(),
    /** Repository declarations, and package exports and tags whose package ships a declaration. */
    declared: plainObject<DeclaredPropApi>().optional(),
    /** Repository declarations only: declaration position in `identity.filePath`. */
    definition: z.object({ line: finiteNumber, column: finiteNumber }).optional(),
    /** Repository declarations only: the package its file belongs to, the deepest workspace package holding it or else the root package. */
    owningPackage: z.string().optional(),
    version: z.string().nullable(),
    /**
     * The component this one is based on and inherits from: an AEM component's `sling:resourceSuperType`, a project
     * component or a Core Component. Carries the identity (and a package's version), so a reader can show a component
     * used only through the ones based on it. Absent when it is based on nothing a scan can name. `title` is the base's
     * own title where the scan could read it (an AEM Core Component's `jcr:title`, "Content Fragment (v1)").
     */
    basedOn: z.object({ id: z.string(), identity: identitySchema, version: z.string().nullable(), title: z.string().optional() }).optional(),
  })
  .superRefine((component, ctx) => {
    const onTag = component.identity.kind === "tag";
    if (component.id !== componentKey(component.identity)) fail(ctx, ["id"]);
    if (component.basedOn !== undefined && component.basedOn.id !== componentKey(component.basedOn.identity)) fail(ctx, ["basedOn", "id"]);
    if (component.attribution !== undefined && !onTag) fail(ctx, ["attribution"]);
    if (onTag ? component.framework !== undefined : component.framework === undefined) fail(ctx, ["framework"]);
    const declaredProps = component.declared?.props;
    for (const [name, prop] of Object.entries(isPlainObject(declaredProps) ? declaredProps : {})) {
      if (!isPlainObject(prop)) continue;
      for (const field of invalidDefaultFields(prop)) fail(ctx, ["declared", "props", name, field]);
    }
  });
export type Component = z.infer<typeof componentSchema>;

const scanScopeSchema = z.object({
  /** The config's folder, from the repository root; "" at the root. */
  folder: z.string(),
  /** The config's `include`; absent when the config has none and the scan read every source file. */
  include: z.array(nonEmptyString).optional(),
  /** The config's `exclude`, [] when it has none. */
  exclude: z.array(nonEmptyString),
  /** Each package holding a scanned file: workspace packages, and the root package when a scanned file sits outside every workspace package. Sorted by folder. */
  packages: z.array(z.object({ name: nonEmptyString, folder: z.string() })),
});
export type ScanScope = z.infer<typeof scanScopeSchema>;

const scanMetaSchema = z.object({
  schemaVersion: z.literal(SCHEMA_VERSION),
  /** Package name of the CLI that wrote the scan, such as `@scoutui/cli`. Scans written before Scout don't have it. */
  scannerName: nonEmptyString.optional(),
  scannerVersion: z.string(),
  scanId: nonEmptyString,
  scannedAt: timestamp,
  repo: z.object({
    id: nonEmptyString,
    gitRemote: z.string().nullable(),
    commit: nonEmptyString,
    /** The committer date of `commit`. */
    committedAt: timestamp,
    /** How many commits the tracked branch's first-parent chain has up to and including `commit`. */
    branchPosition: z.number().int().nonnegative().optional(),
    initialCommit: z.string().nullable(),
    branch: z.string().nullable(),
  }),
  /** What the scan covered: the config's folder, its include and exclude, and the packages its files sit in. */
  scope: scanScopeSchema.optional(),
});
export type ScanMeta = z.infer<typeof scanMetaSchema>;

/** A diagnostic as the scan file stores it: each code's other fields belong to the scanner that wrote it. */
export type ScanDiagnostic = { code: string; severity: "info" | "warning" };

/** The whole artefact: component ids and occurrence ids are unique, and a resolved occurrence names a listed component. */
export const artifactSchema = z
  .object({
    meta: scanMetaSchema,
    components: z.array(componentSchema),
    occurrences: z.array(occurrenceSchema),
    diagnostics: z.array(plainObject<ScanDiagnostic>()),
  })
  .superRefine((artifact, ctx) => {
    const componentIds = new Set<string>();
    for (const [index, component] of artifact.components.entries()) {
      if (componentIds.has(component.id)) fail(ctx, ["components", index, "id"]);
      componentIds.add(component.id);
    }
    const occurrenceIds = new Set<string>();
    for (const [index, { occurrenceId, resolution }] of artifact.occurrences.entries()) {
      if (occurrenceIds.has(occurrenceId)) fail(ctx, ["occurrences", index, "occurrenceId"]);
      occurrenceIds.add(occurrenceId);
      if (resolution.status === "resolved" && !componentIds.has(resolution.componentId)) {
        fail(ctx, ["occurrences", index, "resolution", "componentId"]);
      }
    }
  });
/** The whole scan file. `D` narrows `diagnostics` to the codes a scanner writes. */
export type ScanArtifact<D extends ScanDiagnostic = ScanDiagnostic> = Omit<z.infer<typeof artifactSchema>, "diagnostics"> & {
  diagnostics: D[];
};
