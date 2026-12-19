// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, within } from "@testing-library/react";

// The header hosts QuickTag, whose server actions pull in next-auth, which does
// not resolve under vitest.
vi.mock("@/app/packages/tag-actions", () => ({
  saveTag: vi.fn(async () => ({ ok: true })),
  deleteTag: vi.fn(async () => ({ ok: true })),
  quickTagPackage: vi.fn(async () => ({ ok: true })),
}));

// PackageComponentsTable reads its filters from the URL; the mock re-renders on
// a history write, as Next.js does.
vi.mock("next/navigation", async () =>
  (await import("../helpers/search-params-mock")).searchParamsNavigationMock(),
);
import type { PackageDetail, Tag } from "@scoutui/web-shared";
import { PackageDetailHeader } from "@/components/packages/package-detail-header";
import { PackageConsumersTable } from "@/components/packages/package-consumers-table";
import { PackageComponentsTable } from "@/components/packages/package-components-table";

const baseDetail: PackageDetail = {
  packageName: "@x/lib",
  consumerCount: 2,
  componentCount: 4,
  totalOccurrences: 11,
  deprecatedCount: 1,
  distinctVersionCount: 2,
  versionRange: { oldest: "1.2.3", newest: "2.0.0" },
  cells: [
    { repoId: "r1", version: "1.2.3", occurrenceCount: 3, committedAt: "2026-05-15T10:00:00Z" },
    { repoId: "r1", version: null, occurrenceCount: 0, committedAt: "2026-05-15T10:00:00Z" },
    { repoId: "r2", version: "2.0.0", occurrenceCount: 8, committedAt: "2026-05-15T11:00:00Z" },
  ],
  components: [
    { componentId: "c1", displayName: "Address", kind: "react-component", disambiguator: null, totalOccurrences: 8, consumerCount: 2, deprecated: false, usage: "direct" },
    { componentId: "c2", displayName: "Button", kind: "react-component", disambiguator: null, totalOccurrences: 3, consumerCount: 1, deprecated: true, usage: "direct" },
  ],
};

const coreTag: Tag = { id: "t1", value: "core", category: "library", color: "teal", rule: { glob: [], exact: [] } };

const rowsWithDeadLocal: PackageDetail["components"] = [
  { componentId: "w1", displayName: "FakeButton", kind: "react-component", disambiguator: null, totalOccurrences: 5, consumerCount: 2, deprecated: false, usage: "direct" },
  { componentId: "c2", displayName: "UnusedComponent", kind: "react-component", disambiguator: null, totalOccurrences: 4, consumerCount: 1, deprecated: false, usage: "direct" },
  { componentId: "ce1", displayName: "fake-button", kind: "custom-element", disambiguator: null, totalOccurrences: 3, consumerCount: 1, deprecated: false, usage: "direct" },
  { componentId: "c3", displayName: "DeadLocal", kind: "react-component", disambiguator: null, totalOccurrences: 0, consumerCount: 0, deprecated: false, usage: "none" },
];

describe("PackageDetailHeader", () => {
  it("titles the page with the package name, under Packages", () => {
    render(<PackageDetailHeader migrationStatus={{ status: "active" }} detail={baseDetail} canEdit />);
    const heading = screen.getByRole("heading", { level: 1 });
    expect(heading).toHaveTextContent("@x/lib");
    expect(screen.getByRole("link", { name: "Packages" })).toHaveAttribute("href", "/packages");
  });

  it("renders identity counts in the meta line: repos, components, uses", () => {
    render(<PackageDetailHeader migrationStatus={{ status: "active" }} detail={baseDetail} canEdit />);
    expect(screen.getByText(/2 repos/)).toBeInTheDocument();
    expect(screen.getByText(/4 components/)).toBeInTheDocument();
    expect(screen.getByText(/11 uses/)).toBeInTheDocument();
  });

  it("counts a single use as `1 use`", () => {
    render(<PackageDetailHeader migrationStatus={{ status: "active" }} detail={{ ...baseDetail, totalOccurrences: 1 }} canEdit />);
    expect(screen.getByText("1 use")).toBeInTheDocument();
  });

  it("shows the oldest to the newest version in the meta line", () => {
    render(<PackageDetailHeader migrationStatus={{ status: "active" }} detail={baseDetail} canEdit />);
    expect(screen.getByTitle("2 versions")).toHaveTextContent("1.2.3 – 2.0.0");
  });

  it("shows no versions for a package with none recorded", () => {
    render(<PackageDetailHeader migrationStatus={{ status: "active" }} detail={{ ...baseDetail, distinctVersionCount: 0, versionRange: null }} canEdit />);
    expect(screen.queryByTitle(/version/)).toBeNull();
  });

  it("renders the deprecated count as plain warn-coloured status text when non-zero", () => {
    render(<PackageDetailHeader migrationStatus={{ status: "active" }} detail={baseDetail} canEdit />);
    const alarm = screen.getByText(/deprecated component in use/);
    expect(alarm.textContent).toBe("1deprecated component in use");
    expect(alarm.className).toMatch(/text-status-warn-text/);
    expect(alarm.closest("a")).toBeNull();
    expect(alarm.className).not.toMatch(/underline/);
  });

  it("puts the package's replacement in the warning row, beside the deprecated count", () => {
    render(<PackageDetailHeader migrationStatus={{ status: "superseded", by: { packageName: "@x/next" } }} detail={baseDetail} canEdit />);
    const alarm = screen.getByText(/deprecated component in use/);
    const replaced = screen.getByText("Replaced by").closest("p");
    expect(replaced).toHaveClass("text-xs");
    expect(replaced?.parentElement).toBe(alarm.parentElement);
  });

  it("renders no deprecated count when it is zero", () => {
    render(<PackageDetailHeader migrationStatus={{ status: "active" }} detail={{ ...baseDetail, deprecatedCount: 0 }} canEdit />);
    expect(screen.queryByText(/deprecated component/)).toBeNull();
  });

  it("shows the tag button to someone who can edit", () => {
    render(<PackageDetailHeader migrationStatus={{ status: "active" }} detail={baseDetail} allTags={[coreTag]} canEdit />);
    expect(screen.getByRole("button", { name: "Tag @x/lib" })).toBeInTheDocument();
  });

  it("hides the tag button from someone who can't edit", () => {
    render(<PackageDetailHeader migrationStatus={{ status: "active" }} detail={baseDetail} allTags={[coreTag]} canEdit={false} />);
    expect(screen.queryByRole("button", { name: "Tag @x/lib" })).toBeNull();
  });
});

describe("PackageConsumersTable", () => {
  it("renders one row per (repo, version) cell, linking to the repo filtered to the package", () => {
    render(<PackageConsumersTable packageName="@x/lib" cells={baseDetail.cells} />);
    const rows = screen.getAllByRole("row");
    expect(rows).toHaveLength(4); // header + 3 cells
    const r2Link = screen.getAllByRole("link", { name: /r2/ })[0];
    expect(r2Link).toHaveAttribute("href", "/repos/r2?package=@x/lib");
  });

  it("keeps the same table shape for a single consumer (no collapsed summary)", () => {
    render(
      <PackageConsumersTable
        packageName="@x/lib"
        cells={[{ repoId: "r1", version: "1.0.0", occurrenceCount: 42, committedAt: "2026-05-15T00:00:00Z" }]}
      />,
    );
    expect(screen.getByRole("table")).toBeInTheDocument();
    expect(screen.getAllByRole("row")).toHaveLength(2); // header + 1 cell
    expect(screen.getAllByText("1.0.0")).toHaveLength(2); // the phone line and the Version column
  });

  it("dates each repo's commit by day, with the year when it isn't this one", () => {
    const year = new Date().getUTCFullYear();
    render(
      <PackageConsumersTable
        packageName="@x/lib"
        cells={[
          { repoId: "r1", version: null, occurrenceCount: 2, committedAt: `${year}-05-15T10:00:00Z` },
          { repoId: "r2", version: null, occurrenceCount: 1, committedAt: "2024-11-03T10:00:00Z" },
        ]}
      />,
    );
    expect(screen.getByTitle(`${year}-05-15 10:00 UTC`)).toHaveTextContent(/^15 May$/);
    expect(screen.getByTitle("2024-11-03 10:00 UTC")).toHaveTextContent(/^3 Nov 2024$/);
  });

  it("says use or uses after the count, for the phone row that has no heading", () => {
    render(<PackageConsumersTable packageName="@x/lib" cells={[
      { repoId: "r1", version: null, occurrenceCount: 2, committedAt: "2026-05-15T10:00:00Z" },
      { repoId: "r2", version: null, occurrenceCount: 1, committedAt: "2026-05-15T10:00:00Z" },
    ]} />);
    expect(screen.getByRole("link", { name: "2 uses" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "1 use" })).toBeInTheDocument();
  });

  it("sorts by occurrences desc by default", () => {
    const cells = [
      { repoId: "low", version: "1.0.0", occurrenceCount: 2, committedAt: "2026-05-15T00:00:00Z" },
      { repoId: "high", version: "1.0.0", occurrenceCount: 50, committedAt: "2026-05-15T00:00:00Z" },
      { repoId: "mid", version: "1.0.0", occurrenceCount: 10, committedAt: "2026-05-15T00:00:00Z" },
    ];
    render(<PackageConsumersTable packageName="@x/lib" cells={cells} />);
    const bodyRows = screen.getAllByRole("row").slice(1).map(r => r.textContent ?? "");
    expect(bodyRows[0]).toContain("high");
    expect(bodyRows[1]).toContain("mid");
    expect(bodyRows[2]).toContain("low");
  });

  it("sorts by Version in SemVer order, unversioned last", () => {
    const cells = [
      { repoId: "a", version: "1.14.0", occurrenceCount: 1, committedAt: "2026-05-15T00:00:00Z" },
      { repoId: "n", version: null, occurrenceCount: 1, committedAt: "2026-05-15T00:00:00Z" },
      { repoId: "b", version: "1.5.0", occurrenceCount: 1, committedAt: "2026-05-15T00:00:00Z" },
    ];
    render(<PackageConsumersTable packageName="@x/lib" cells={cells} />);
    fireEvent.click(screen.getByRole("button", { name: /^version/i }));
    expect(screen.getByRole("columnheader", { name: /^version/i })).toHaveAttribute("aria-sort", "ascending");
    expect(screen.getAllByRole("row").slice(1).map(r => r.querySelector("a")?.title)).toEqual(["b", "a", "n"]);
  });

  it("renders an em-dash version for fully unversioned packages", () => {
    render(
      <PackageConsumersTable
        packageName="@x/lib"
        cells={[{ repoId: "r1", version: null, occurrenceCount: 3, committedAt: "2026-05-15T00:00:00Z" }]}
      />,
    );
    expect(screen.getByText("—")).toBeInTheDocument();
  });

  it("renders an empty-state when no cells provided", () => {
    render(<PackageConsumersTable packageName="@x/lib" cells={[]} />);
    expect(screen.getByText(/No repos use this package yet/i)).toBeInTheDocument();
  });
});

describe("PackageComponentsTable", () => {
  // jsdom keeps the URL between tests, so an earlier test's URL write would
  // seed the next one.
  beforeEach(() => window.history.replaceState(null, "", "http://localhost:3000/packages/x"));

  it("renders one row per component with name, kind, consumers, occurrences", () => {
    render(<PackageComponentsTable components={baseDetail.components} />);
    expect(screen.getByText("Address")).toBeInTheDocument();
    expect(screen.getByText("Button")).toBeInTheDocument();
    expect(screen.getByText("8")).toBeInTheDocument();
    expect(screen.getByText("3")).toBeInTheDocument();
  });

  it("marks the column it sorts by, Uses by default", () => {
    render(<PackageComponentsTable components={baseDetail.components} />);
    expect(screen.getByRole("columnheader", { name: /^uses/i })).toHaveAttribute("aria-sort", "descending");
  });

  it("shows the entry point under components that share a name", () => {
    render(<PackageComponentsTable components={[
      { componentId: "b1", displayName: "Button", kind: "react-component", disambiguator: "", totalOccurrences: 5, consumerCount: 1, deprecated: false, usage: "direct" },
      { componentId: "b2", displayName: "Button", kind: "react-component", disambiguator: "dist/react/button/index", totalOccurrences: 3, consumerCount: 1, deprecated: false, usage: "direct" },
    ]} />);
    expect(screen.getByText("…/button/index")).toHaveAttribute("title", "dist/react/button/index");
  });

  it("marks deprecated rows with the orange warning glyph after the name, never a pill", () => {
    render(<PackageComponentsTable components={baseDetail.components} />);
    // Button (deprecated) carries the glyph, its word read by screen readers and in the hover title…
    const buttonLink = screen.getByRole("link", { name: /Button deprecated/ });
    expect(buttonLink).toHaveAttribute("title", "Button (deprecated)");
    const mark = within(buttonLink).getByText("deprecated").parentElement as HTMLElement;
    expect(mark.className).toBe("inline-flex shrink-0 text-status-warn");
    expect(mark.querySelector("svg")).toHaveAttribute("aria-hidden", "true");
    expect(buttonLink.querySelector("[data-slot=badge]")).toBeNull();
    // …Address does not.
    expect(screen.getByRole("link", { name: "Address" })).toHaveAttribute("title", "Address");
  });

  it("filters to deprecated rows with uses via the toggle, seeded from ?deprecated=true", () => {
    window.history.replaceState(null, "", "http://localhost:3000/packages/x?deprecated=true");
    const unused: PackageDetail["components"][number] = { componentId: "c9", displayName: "Tree", kind: "react-component", disambiguator: null, totalOccurrences: 0, consumerCount: 0, deprecated: true, usage: "none" };
    render(<PackageComponentsTable components={[...baseDetail.components, unused]} />);
    expect(screen.queryByRole("link", { name: "Address" })).toBeNull();
    expect(screen.queryByRole("link", { name: /Tree/ })).toBeNull();
    expect(screen.getByRole("link", { name: /Button deprecated/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^deprecated/ }).textContent).toBe("deprecated1");
  });

  it("filters by the name search input", () => {
    render(<PackageComponentsTable components={baseDetail.components} />);
    const input = screen.getByPlaceholderText("Search components…");
    fireEvent.change(input, { target: { value: "addr" } });
    expect(screen.getByRole("link", { name: "Address" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Button/ })).toBeNull();
  });

  it("counts the components left only while a filter is on", () => {
    const { container } = render(<PackageComponentsTable components={baseDetail.components} />);
    expect(container).not.toHaveTextContent(/total|of 2/);
    fireEvent.change(screen.getByPlaceholderText("Search components…"), { target: { value: "addr" } });
    expect(container).toHaveTextContent("1 of 2");
  });

  it("renders an empty-state when no components are provided", () => {
    render(<PackageComponentsTable components={[]} />);
    expect(screen.getByText("No components found.")).toBeInTheDocument();
  });

  it("renders all components in one table, no disclosure", () => {
    render(<PackageComponentsTable components={rowsWithDeadLocal} />);
    expect(screen.queryByRole("button", { name: /supporting/i })).toBeNull();
    // zero-occurrence row visible with an honest 0
    const row = screen.getByText("DeadLocal").closest("tr");
    if (!row) throw new Error("DeadLocal row not found");
    const cells = within(row).getAllByRole("cell");
    // Occurrences column is at index 2 (name, consumers, occurrences)
    expect(cells[2]).toHaveTextContent("0");
  });

  it("never renders scanner vocabulary", () => {
    render(<PackageComponentsTable components={rowsWithDeadLocal} />);
    for (const word of ["supporting", "catalogue", "unreferenced", "entry point", "registered"]) {
      expect(screen.queryByText(new RegExp(word, "i"))).toBeNull();
    }
  });
});
