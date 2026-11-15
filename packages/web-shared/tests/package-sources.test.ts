import { describe, it, expect } from "vitest";
import { matchSourceComponent, packageSourceSuggestions, type SourceCandidate } from "../src/package-sources.js";

const declared = (componentId: string, exportName: string, filePath: string): SourceCandidate => ({ componentId, exportName, filePath });

describe("matchSourceComponent", () => {
  const named = (exportName: string, publicEntry = "") => ({ exportName, publicEntry });
  it.each([
    { name: "a named import to the component declared under its name", use: named("Button"), candidates: [declared("a", "Button", "src/Button.tsx"), declared("b", "Card", "src/Card.tsx")], match: "a" },
    { name: "a named import to a default export whose file has its name", use: named("Badge"), candidates: [declared("a", "default", "src/badge/Badge.tsx")], match: "a" },
    { name: "a named import to the named declaration over a default export in a file of that name", use: named("Badge"), candidates: [declared("a", "default", "src/Badge.tsx"), declared("b", "Badge", "src/legacy.tsx")], match: "b" },
    { name: "a named import to nothing when no candidate has its name", use: named("Card"), candidates: [declared("a", "Button", "src/Card.tsx")], match: null },
    { name: "a named import to nothing when a default export's file has another name", use: named("Card"), candidates: [declared("a", "default", "src/Button.tsx")], match: null },
    { name: "a named import to nothing when two candidates have its name", use: named("Button"), candidates: [declared("a", "Button", "src/Button.tsx"), declared("b", "Button", "src/old/Button.tsx")], match: null },
    { name: "a default import to the default export whose file is its entry, ignoring case", use: named("default", "modal"), candidates: [declared("a", "default", "src/Modal.tsx"), declared("b", "default", "src/Sheet.tsx")], match: "a" },
    { name: "a default import to the default export in its entry's folder's index file", use: named("default", "dist/modal"), candidates: [declared("a", "default", "src/modal/index.tsx")], match: "a" },
    { name: "a default import to nothing from the package root", use: named("default"), candidates: [declared("a", "default", "src/index.tsx")], match: null },
    { name: "a default import to nothing when no default export's file has its entry's name", use: named("default", "modal"), candidates: [declared("a", "default", "src/Sheet.tsx")], match: null },
    { name: "a default import to nothing from a named export of its entry's name", use: named("default", "modal"), candidates: [declared("a", "Modal", "src/Modal.tsx")], match: null },
  ])("matches $name", ({ use, candidates, match }) => {
    expect(matchSourceComponent(use, candidates)?.componentId ?? null).toBe(match);
  });
});

describe("packageSourceSuggestions", () => {
  it("suggests a declared package other repos import and no repo is the source of", () => {
    const declared = [
      { packageName: "@example/ui", repoCount: 3 },
      { packageName: "@example/tools", repoCount: 0 },
      { packageName: "@example/icons", repoCount: 1 },
      { packageName: "@example/forms", repoCount: 2 },
    ];
    const sources = [{ packageName: "@example/icons", repoId: "example-ui" }, { packageName: "@example/forms", repoId: "example-forms" }];
    expect(packageSourceSuggestions(declared, sources)).toEqual([{ packageName: "@example/ui", repoCount: 3 }]);
  });
});
