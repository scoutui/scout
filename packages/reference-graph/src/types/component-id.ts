/** `react-component`, `vue-component`, `angular-component`, or another framework's. */
export type FrameworkComponentKind = `${string}-component`;
export type ComponentKind = "custom-element" | FrameworkComponentKind;

const KIND_SUFFIX = "-component";

export function frameworkOfKind(kind: FrameworkComponentKind): string {
  return kind.slice(0, -KIND_SUFFIX.length);
}

export type ExternalSource = { type: "external"; package: string; publicEntry?: string };
type LocalSource = { type: "local"; filePath: string; exportName?: string };
/** Where a component comes from. Only a tag can be of unknown source: a React, Vue or Angular component has a package or a file. */
export type ComponentSource = ExternalSource | LocalSource | { type: "unknown" };

export type ComponentId =
  | { kind: "custom-element"; tagName: string; source: ComponentSource }
  | { kind: FrameworkComponentKind; export: string; source: ExternalSource | LocalSource };

function sourceSegment(source: ComponentSource): string {
  switch (source.type) {
    case "external":
      return `external:${source.package}`;
    case "local":
      return `local:${source.filePath}`;
    case "unknown":
      return "unknown";
  }
}

function identityPayload(id: ComponentId): string {
  return id.kind === "custom-element" ? id.tagName : id.export;
}

export function serialiseComponentId(id: ComponentId): string {
  return `${id.kind}:${sourceSegment(id.source)}::${identityPayload(id)}`;
}
