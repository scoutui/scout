// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from "vitest";
import { act, render, screen, fireEvent, within } from "@testing-library/react";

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

type Row = PackageDetail["components"][number];
const row = (componentId: string, displayName: string, uses: number, repoIds: string[], over: Partial<Row> = {}): Row => ({
  componentId, displayName, kind: "react-component", scope: "external", disambiguator: null, totalOccurrences: uses, consumerCount: repoIds.length, fileCount: Math.min(uses, 3),
  repos: repoIds.map(repoId => ({ repoId, version: null, occurrenceCount: uses / repoIds.length })), deprecated: false, usage: uses > 0 ? "direct" : "none", ...over,
});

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
    row("c1", "Address", 8, ["r1", "r2"]),
    row("c2", "Button", 3, ["r1"], { deprecated: true }),
  ],
};

const coreTag: Tag = { id: "t1", value: "core", category: "library", color: "teal", rule: { glob: [], exact: [] } };

const rowsWithDeadLocal: PackageDetail["components"] = [
  row("w1", "FakeButton", 5, ["r1", "r2"]),
  row("c2", "UnusedComponent", 4, ["r1"]),
  row("ce1", "fake-button", 3, ["r1"], { kind: "tag" }),
  row("c3", "DeadLocal", 0, ["r1"]),
];

describe("PackageDetailHeader", () => {
  it("titles the page with the package name, under Packages", () => {
    render(<PackageDetailHeader migrationStatus={{ status: "active" }} detail={baseDetail} canEdit />);
    const heading = screen.getByRole("heading", { level: 1 });
    expect(heading).toHaveTextContent("@x/lib");
    expect(screen.getByRole("link", { name: "Packages" })).toHaveAttribute("href", "/packages");
  });

  it("counts the repos and the components in use", () => {
    render(<PackageDetailHeader migrationStatus={{ status: "active" }} detail={baseDetail} canEdit />);
    expect(screen.getByText("2 repos")).toBeInTheDocument();
    expect(screen.getByText("4 components in use")).toBeInTheDocument();
    expect(screen.queryByText("11 uses")).toBeNull();
  });

  it("links the one repo that uses a package and dates its scan", () => {
    const [cell] = baseDetail.cells;
    if (!cell) throw new Error("Missing cell");
    render(<PackageDetailHeader migrationStatus={{ status: "active" }} detail={{ ...baseDetail, consumerCount: 1, cells: [{ ...cell, repoId: "acme/shop", committedAt: "2024-11-03T10:00:00Z" }] }} canEdit />);
    expect(screen.getByRole("link", { name: "acme/shop" })).toHaveAttribute("href", "/repos/acme%2Fshop");
    expect(screen.getByTitle("2024-11-03 10:00 UTC")).toHaveTextContent(/^3 Nov 2024$/);
    expect(screen.queryByText("1 repo")).toBeNull();
  });

  it("links what the package's records have left to those records, and says nothing with none", () => {
    const { unmount } = render(<PackageDetailHeader migrationStatus={{ status: "active" }} detail={baseDetail} records="5 migrations, 659 uses left" canEdit />);
    expect(screen.getByRole("link", { name: "5 migrations, 659 uses left" })).toHaveAttribute("href", "/migrations?q=%22@x/lib%22");
    unmount();
    render(<PackageDetailHeader migrationStatus={{ status: "active" }} detail={baseDetail} canEdit />);
    expect(screen.queryByText(/migration/)).toBeNull();
  });

  it("counts a single use as `1 use`", () => {
    render(<PackageDetailHeader migrationStatus={{ status: "active" }} detail={{ ...baseDetail, totalOccurrences: 1 }} showUses canEdit />);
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
    const alarm = screen.getByText(/deprecated in use/);
    expect(alarm.textContent).toBe("1deprecated in use");
    expect(alarm.className).toMatch(/text-status-warn-text/);
    expect(alarm.closest("a")).toBeNull();
    expect(alarm.className).not.toMatch(/underline/);
  });

  it("puts the package's replacement in the warning row, beside the deprecated count", () => {
    render(<PackageDetailHeader migrationStatus={{ status: "superseded", by: { packageName: "@x/next" } }} detail={baseDetail} canEdit />);
    const alarm = screen.getByText(/deprecated in use/);
    const replaced = screen.getByText("Replaced by").closest("p");
    expect(replaced).toHaveClass("text-xs");
    expect(replaced?.parentElement).toBe(alarm.parentElement);
  });

  it("renders no deprecated count when it is zero", () => {
    render(<PackageDetailHeader migrationStatus={{ status: "active" }} detail={{ ...baseDetail, deprecatedCount: 0 }} canEdit />);
    expect(screen.queryByText(/deprecated in use/)).toBeNull();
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
    render(<PackageConsumersTable of={{ packageName: "@x/lib" }} cells={baseDetail.cells} />);
    const rows = screen.getAllByRole("row");
    expect(rows).toHaveLength(4); // header + 3 cells
    const r2Link = screen.getAllByRole("link", { name: /r2/ })[0];
    expect(r2Link).toHaveAttribute("href", "/repos/r2?package=@x/lib");
  });

  it("keeps the same table shape for a single consumer (no collapsed summary)", () => {
    render(
      <PackageConsumersTable
        of={{ packageName: "@x/lib" }}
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
        of={{ packageName: "@x/lib" }}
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
    render(<PackageConsumersTable of={{ packageName: "@x/lib" }} cells={[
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
    render(<PackageConsumersTable of={{ packageName: "@x/lib" }} cells={cells} />);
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
    render(<PackageConsumersTable of={{ packageName: "@x/lib" }} cells={cells} />);
    fireEvent.click(screen.getByRole("button", { name: /^version/i }));
    expect(screen.getByRole("columnheader", { name: /^version/i })).toHaveAttribute("aria-sort", "ascending");
    expect(screen.getAllByRole("row").slice(1).map(r => r.querySelector("a")?.title)).toEqual(["b", "a", "n"]);
  });

  it("lists the first six repos until Show all", () => {
    render(<PackageConsumersTable of={{ packageName: "@x/lib" }} cells={Array.from({ length: 8 }, (_, i) => ({ repoId: `acme/app-${i}`, version: null, occurrenceCount: 8 - i, committedAt: "2026-05-15T10:00:00Z" }))} />);
    expect(screen.getAllByRole("row")).toHaveLength(7);
    fireEvent.click(screen.getByRole("button", { name: "Show all 8" }));
    expect(screen.getAllByRole("row")).toHaveLength(9);
    expect(screen.getByRole("button", { name: "Show fewer" })).toHaveAttribute("aria-expanded", "true");
  });

  it("opens each repo of a component on its page there", () => {
    render(<PackageConsumersTable of={{ componentId: "tag:acme-button" }} cells={[{ repoId: "acme/shop", version: null, occurrenceCount: 2, committedAt: "2026-05-15T10:00:00Z" }]} />);
    expect(screen.getByTitle("acme/shop").closest("a")).toHaveAttribute("href", "/repos/acme%2Fshop/components/tag%3Aacme-button");
  });

  it("renders an em-dash version for fully unversioned packages", () => {
    render(
      <PackageConsumersTable
        of={{ packageName: "@x/lib" }}
        cells={[{ repoId: "r1", version: null, occurrenceCount: 3, committedAt: "2026-05-15T00:00:00Z" }]}
      />,
    );
    expect(screen.getByText("—")).toBeInTheDocument();
  });

  it("renders an empty-state when no cells provided", () => {
    render(<PackageConsumersTable of={{ packageName: "@x/lib" }} cells={[]} />);
    expect(screen.getByText(/No repos use this package yet/i)).toBeInTheDocument();
  });
});

describe("PackageComponentsTable", () => {
  // jsdom keeps the URL between tests, so an earlier test's URL write would
  // seed the next one.
  beforeEach(() => window.history.replaceState(null, "", "http://localhost:3000/packages/x"));

  it("renders one row per component with name, kind, consumers, occurrences", () => {
    render(<PackageComponentsTable severalRepos components={baseDetail.components} />);
    expect(screen.getByText("Address")).toBeInTheDocument();
    expect(screen.getByText("Button")).toBeInTheDocument();
    expect(screen.getByRole("cell", { name: "8 uses" })).toBeInTheDocument();
    expect(screen.getByRole("cell", { name: "3 uses" })).toBeInTheDocument();
  });

  it("marks the column it sorts by, Uses by default", () => {
    render(<PackageComponentsTable severalRepos components={baseDetail.components} />);
    expect(screen.getByRole("columnheader", { name: /^uses/i })).toHaveAttribute("aria-sort", "descending");
  });

  it("shows the entry point under components that share a name", () => {
    render(<PackageComponentsTable severalRepos components={[
      row("b1", "Button", 5, ["r1"], { disambiguator: "" }),
      row("b2", "Button", 3, ["r1"], { disambiguator: "dist/react/button/index" }),
    ]} />);
    expect(screen.getByText("…/button/index")).toHaveAttribute("title", "dist/react/button/index");
  });

  it("marks deprecated rows with the orange warning glyph after the name, never a pill", () => {
    render(<PackageComponentsTable severalRepos components={baseDetail.components} />);
    // Button (deprecated) carries the glyph, its word read by screen readers and in the hover title…
    const buttonLink = screen.getByRole("link", { name: /Button deprecated/ });
    expect(buttonLink).toHaveAttribute("title", "Button (deprecated)");
    const mark = within(buttonLink).getByText("deprecated").parentElement as HTMLElement;
    expect(mark.className).toBe("inline-flex shrink-0 text-status-warn");
    expect(mark.querySelector("svg")).toHaveAttribute("aria-hidden", "true");
    expect(buttonLink.querySelector("[data-slot=badge]")).toBeNull();
    // …Address does not.
    expect(screen.getByRole("button", { name: /^Address/ })).toHaveAttribute("title", "Address");
  });

  it("filters to deprecated rows with uses via the toggle, seeded from ?deprecated=true", () => {
    window.history.replaceState(null, "", "http://localhost:3000/packages/x?deprecated=true");
    const unused = row("c9", "Tree", 0, ["r1"], { deprecated: true });
    render(<PackageComponentsTable severalRepos components={[...baseDetail.components, unused]} />);
    expect(screen.queryByText("Address")).toBeNull();
    expect(screen.queryByRole("link", { name: /Tree/ })).toBeNull();
    expect(screen.getByRole("link", { name: /Button deprecated/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^deprecated/ }).textContent).toBe("deprecated1");
  });

  it("filters by the name search input", () => {
    render(<PackageComponentsTable severalRepos components={baseDetail.components} />);
    const input = screen.getByPlaceholderText("Search components…");
    fireEvent.change(input, { target: { value: "addr" } });
    expect(screen.getByText("Address")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Button/ })).toBeNull();
  });

  it("counts the components left only while a filter is on", () => {
    const { container } = render(<PackageComponentsTable severalRepos components={baseDetail.components} />);
    expect(container).not.toHaveTextContent(/total|of 2/);
    fireEvent.change(screen.getByPlaceholderText("Search components…"), { target: { value: "addr" } });
    expect(container).toHaveTextContent("1 of 2");
  });

  it("finds a component by a name files write for it, and shows that name under its own", () => {
    render(<PackageComponentsTable severalRepos={false} components={[row("p", "Button", 5, ["r1"], { scope: "local", writtenNames: ["PopupList.Button"] }), row("q", "Card", 2, ["r1"])]} />);
    fireEvent.change(screen.getByPlaceholderText("Search components…"), { target: { value: "popuplist" } });
    expect(screen.getByText(/PopupList/)).toBeInTheDocument();
    expect(screen.queryByText("Card")).toBeNull();
  });

  it("links a component in one repo to its page there, counting its files when one repo uses the package", () => {
    render(<PackageComponentsTable severalRepos={false} components={[row("c2", "Button", 5, ["acme/shop"], { fileCount: 4 })]} />);
    expect(screen.getByRole("link", { name: /^Button/ })).toHaveAttribute("href", "/repos/acme%2Fshop/components/c2");
    expect(screen.getAllByRole("columnheader").map(h => h.textContent)).toEqual(["Component", "Files", "Uses"]);
    expect(screen.getAllByRole("cell")[1]).toHaveTextContent("4");
  });

  it("opens a component in several repos on them in place, from a button that keeps it open in the address", () => {
    const shared = row("c1", "Address", 8, ["acme/shop", "acme/docs"], { repos: [{ repoId: "acme/shop", version: "19.1.0", occurrenceCount: 6 }, { repoId: "acme/docs", version: null, occurrenceCount: 2 }] });
    render(<PackageComponentsTable severalRepos components={[shared, row("c2", "Button", 3, ["acme/shop"])]} />);
    const toggle = screen.getByRole("button", { name: /^Address/ });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("link", { name: "acme/docs" })).toBeNull();
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(window.location.search).toBe("?open=c1");
    expect(screen.getAllByRole("row").map(r => r.textContent)).toEqual(["ComponentVersionReposUses", "Address2 repos19.1.028 uses", "acme/shop19.1.019.1.06 uses", "acme/docs—2 uses", "Button1 repo—13 uses"]);
    expect(screen.getByRole("link", { name: "acme/docs" })).toHaveAttribute("href", "/repos/acme%2Fdocs/components/c1");
    fireEvent.click(toggle);
    expect(window.location.search).toBe("");
  });

  it("shows each component's change, biggest drop first when sorted, and leaves the column out with no history", () => {
    const components = [row("c1", "Address", 8, ["acme/shop"]), row("c2", "Button", 3, ["acme/shop"]), row("c3", "Card", 2, ["acme/shop"]), row("c4", "Dialog", 1, ["acme/docs"])];
    const { rerender } = render(<PackageComponentsTable severalRepos={false} components={components} change={{ since: "2026-06-01T00:00:00.000Z", byId: { c1: 5, c2: -127, c3: 0, c4: null } }} />);
    const header = screen.getByRole("button", { name: /^Change/ });
    expect(header).toHaveAttribute("title", "Change since 1 Jun");
    fireEvent.click(header);
    expect(screen.getAllByRole("row").slice(1).map(r => within(r).getAllByRole("cell").at(-1)?.textContent)).toEqual(["↓\u202F127127 fewer", "–no change", "↑\u202F55 more", "—unknown"]);
    rerender(<PackageComponentsTable severalRepos={false} components={components} />);
    expect(screen.queryByRole("columnheader", { name: /^Change/ })).toBeNull();
  });

  it("counts the components gone since then under the table, until a search hides rows", () => {
    const change = { since: "2026-06-01T00:00:00.000Z", byId: { c1: 5, c2: -12, c3: -4, c4: 0 } };
    render(<PackageComponentsTable severalRepos={false} components={[row("c1", "Address", 8, ["acme/shop"])]} change={change} />);
    expect(screen.getByText(/gone since/)).toHaveTextContent("2 components gone since 1 Jun · ↓ 16");
    fireEvent.change(screen.getByLabelText("Search components by name"), { target: { value: "addr" } });
    expect(screen.queryByText(/gone since/)).toBeNull();
  });

  it("scrolls to and focuses a row a link opens, on arrival or while the page is up, but not one opened here", () => {
    const scrolled = vi.fn();
    Element.prototype.scrollIntoView = scrolled;
    const shared = (id: string, name: string) => row(id, name, 4, ["acme/shop", "acme/docs"]);
    window.history.replaceState(null, "", "http://localhost:3000/packages/x?open=b");
    render(<PackageComponentsTable severalRepos components={[shared("a", "Address"), shared("b", "Button"), shared("c", "Card")]} />);
    expect(screen.getByRole("button", { name: /^Button/ })).toHaveFocus();
    expect(scrolled).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole("button", { name: /^Card/ }));
    expect(scrolled).toHaveBeenCalledTimes(1);
    act(() => window.history.pushState(null, "", "http://localhost:3000/packages/x?open=a"));
    expect(screen.getByRole("button", { name: /^Address/ })).toHaveFocus();
    expect(scrolled).toHaveBeenCalledTimes(2);
  });

  it("lists a tag's repos that don't link it to the package apart, and leaves them out of its counts", () => {
    window.history.replaceState(null, "", "http://localhost:3000/packages/x?open=tag:acme-button");
    render(<PackageComponentsTable severalRepos={false} components={[
      row("tag:acme-button", "acme-button", 3, ["acme/shop"], { kind: "tag", unlinkedRepos: [{ repoId: "acme/admin", packageName: null, occurrenceCount: 5 }, { repoId: "acme/docs", packageName: "@acme/legacy", occurrenceCount: 2 }] }),
    ]} />);
    expect(screen.getByRole("button", { name: /^acme-button/ })).toHaveAttribute("aria-expanded", "true");
    expect(screen.getAllByRole("row").map(r => r.textContent)).toEqual([
      "ComponentFilesUses", "acme-button3 files33 uses", "acme/shop3 uses", "acme/adminnot linked, so not counted5 uses", "acme/docscounted in @acme/legacy2 uses",
    ]);
  });

  it("filters to the components with no uses, one status filter at a time", () => {
    render(<PackageComponentsTable severalRepos components={[...baseDetail.components, row("c9", "Tree", 0, ["r1"])]} />);
    const unused = screen.getByRole("button", { name: /^no uses/ });
    expect(unused).toHaveTextContent("no uses1");
    fireEvent.click(screen.getByRole("button", { name: /^deprecated/ }));
    fireEvent.click(unused);
    expect(window.location.search).toBe("?unused=true");
    expect(screen.getAllByRole("row").slice(1).map(r => r.querySelector("a, button")?.getAttribute("title"))).toEqual(["Tree"]);
  });

  it("renders an empty-state when no components are provided", () => {
    render(<PackageComponentsTable severalRepos components={[]} />);
    expect(screen.getByText("No components found.")).toBeInTheDocument();
  });

  it("renders all components in one table, no disclosure", () => {
    render(<PackageComponentsTable severalRepos components={rowsWithDeadLocal} />);
    expect(screen.queryByRole("button", { name: /supporting/i })).toBeNull();
    // zero-occurrence row visible with an honest 0
    const row = screen.getByText("DeadLocal").closest("tr");
    if (!row) throw new Error("DeadLocal row not found");
    const cells = within(row).getAllByRole("cell");
    // Occurrences column is at index 2 (name, consumers, occurrences)
    expect(cells[2]).toHaveTextContent("0");
  });

  it("never renders scanner vocabulary", () => {
    render(<PackageComponentsTable severalRepos components={rowsWithDeadLocal} />);
    for (const word of ["supporting", "catalogue", "unreferenced", "entry point", "registered"]) {
      expect(screen.queryByText(new RegExp(word, "i"))).toBeNull();
    }
  });
});
