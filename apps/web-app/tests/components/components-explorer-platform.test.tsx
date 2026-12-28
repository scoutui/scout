// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import type { ComponentRow, ScanDiff } from "@scoutui/web-shared";
import { ComponentsExplorer } from "@/components/repos/components-explorer";

vi.mock("next/navigation", async () =>
  (await import("../helpers/search-params-mock")).searchParamsNavigationMock(),
);

const base: ComponentRow = {
  componentId: "", kind: "react-component", scope: "external", packageName: "@x/lib",
  displayName: "", disambiguator: null, version: "1.0.0", occurrenceCount: 1, fileCount: 1,
  deprecated: false, tags: [],
};
const rows: ComponentRow[] = [
  { ...base, componentId: "card", displayName: "Card", occurrenceCount: 4 },
  { ...base, componentId: "view", displayName: "View", occurrenceCount: 9, packageName: "react-native" },
];
const removed = { scope: "external" as const, kind: "react-component", deprecated: false, tags: [] };
// Since the previous scan: Card grew, View is new, and Badge and react-native's Text are gone.
const diff: ScanDiff = {
  baselineScanId: "S1", baselineCommittedAt: "2026-01-01T00:00:00Z",
  marks: { card: { kind: "changed", delta: 2 }, view: { kind: "added" }, badge: { kind: "removed" }, text: { kind: "removed" } },
  added: 1, changed: 1, removed: 2,
  removedRows: [
    { ...removed, componentId: "badge", displayName: "Badge", packageName: "@x/lib", occurrenceCount: 3 },
    { ...removed, componentId: "text", displayName: "Text", packageName: "react-native", occurrenceCount: 7 },
  ],
  deprecatedPrev: 0, deprecatedNow: 0,
};

const explorer = () => render(<ComponentsExplorer repoId="r1" scanId="S2" source={null} rows={rows} deprecatedTotal={0} diff={diff} packages={[]} canEdit />);
const at = (search: string) => window.history.replaceState(null, "", `http://localhost:3000/repos/r1${search}`);
const names = () => screen.getAllByRole("row").slice(1).map((row) => row.textContent ?? "");

describe("ComponentsExplorer platform components in the changed view", () => {
  beforeEach(() => {
    vi.spyOn(window, "matchMedia").mockImplementation((query: string) => ({
      matches: true, media: query, onchange: null,
      addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => false,
    }) as MediaQueryList);
    vi.stubGlobal("fetch", vi.fn(async () => new Response("{}")));
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("leaves hidden platform components out of the changed rows and their count, current or removed", () => {
    at("?changed=true");
    explorer();
    expect(names().some((row) => row.includes("View") || row.includes("Text"))).toBe(false);
    expect(names().filter((row) => row.includes("Card") || row.includes("Badge"))).toHaveLength(2);
    expect(screen.getByText("2 changes")).toBeInTheDocument();
  });

  it("counts them all once platform components are shown", () => {
    at("?changed=true&platform=show");
    explorer();
    expect(names().filter((row) => /View|Text|Card|Badge/.test(row))).toHaveLength(4);
    expect(screen.getByText("4 changes")).toBeInTheDocument();
  });
});
