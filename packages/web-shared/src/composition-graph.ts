/** One component in the repo-wide composition graph. */
export type CompositionGraphNode = {
  /** Component id. */
  id: string;
  displayName: string;
  packageName: string | null;
  /** Local definition path; null for externals. */
  filePath: string | null;
  scope: "external" | "local";
  deprecated: boolean;
  occurrenceCount: number;
};

/** `source` renders `target`, `count` direct call sites. Self-edges dropped. */
export type CompositionGraphEdge = { source: string; target: string; count: number };

export type CompositionGraph = {
  nodes: CompositionGraphNode[];
  edges: CompositionGraphEdge[];
};
