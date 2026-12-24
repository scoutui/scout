// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, within } from "@testing-library/react";
import type { PackageSummary } from "@scoutui/web-shared";
import { PackagesTable } from "@/components/packages/packages-table";
import { PackagesExplorer } from "@/components/packages/packages-explorer";

// PackagesExplorer reads its facets from the URL; the mock re-renders on a
// history write, as Next.js does.
vi.mock("next/navigation", async () =>
  (await import("../helpers/search-params-mock")).searchParamsNavigationMock(),
);

const rows: PackageSummary[] = [
  { packageName: "@x/lib",  consumerCount: 3, componentCount: 12, totalOccurrences: 40, deprecatedCount: 0, distinctVersionCount: 2, versionRange: { oldest: "1.0.0", newest: "1.2.0" } },
  { packageName: "@x/wc",   consumerCount: 1, componentCount: 4,  totalOccurrences: 5,  deprecatedCount: 1, distinctVersionCount: 1, versionRange: { oldest: "2.1.0", newest: "2.1.0" } },
  { packageName: "lodash",  consumerCount: 2, componentCount: 1,  totalOccurrences: 20, deprecatedCount: 0, distinctVersionCount: 3, versionRange: { oldest: "4.0.0", newest: "4.17.21" } },
];

describe("PackagesTable", () => {
  it("renders all rows, default sort by Occurrences desc", () => {
    render(<PackagesTable rows={rows} />);
    const renderedNames = screen
      .getAllByRole("row")
      .slice(1) // skip header row
      .map(r => r.textContent ?? "");
    expect(renderedNames[0]).toContain("@x/lib");   // 40 occurrences
    expect(renderedNames[1]).toContain("lodash");    // 20
    expect(renderedNames[2]).toContain("@x/wc");     // 5
  });

  it("shows the version string when a package has exactly one version", () => {
    render(<PackagesTable rows={rows} />);
    // Version column is the 4th data cell (index 3): Package, Repos, Components, Version…
    const xwcRow = screen.getByTitle("@x/wc").closest("tr")!;
    expect(within(xwcRow as HTMLElement).getAllByRole("cell")[3]).toHaveTextContent("2.1.0");
  });

  it("shows the oldest to the newest version when a package has several", () => {
    render(<PackagesTable rows={rows} />);
    const lodashRow = screen.getByRole("link", { name: /lodash/ }).closest("tr")!;
    const versionCell = within(lodashRow as HTMLElement).getAllByRole("cell")[3]!;
    expect(versionCell).toHaveTextContent("4.0.0 – 4.17.21");
    expect(within(versionCell).getByTitle("3 versions")).toBeInTheDocument();
  });

  it("renders an em-dash when the package is unversioned (workspace-local)", () => {
    const zeroVersion: PackageSummary[] = [
      { packageName: "@no/versions", consumerCount: 1, componentCount: 2, totalOccurrences: 3, deprecatedCount: 0, distinctVersionCount: 0, versionRange: null },
    ];
    render(<PackagesTable rows={zeroVersion} />);
    const row = screen.getByTitle("@no/versions").closest("tr")!;
    const versionsCell = within(row as HTMLElement).getAllByRole("cell")[3]!;
    expect(versionsCell).toHaveTextContent("—");
    expect(versionsCell).not.toHaveTextContent("0");
  });

  it("links each package row to /packages/[packageName]", () => {
    render(<PackagesTable rows={rows} />);
    const link = screen.getByTitle("@x/lib");
    expect(link).toHaveAttribute("href", "/packages/%40x%2Flib");
  });

  it("carries the deprecated filter into each package's link", () => {
    render(<PackagesTable rows={rows} deprecatedOnly />);
    expect(screen.getByTitle("@x/lib")).toHaveAttribute("href", "/packages/%40x%2Flib?deprecated=true");
  });

  it("sorts by Package name when the header is clicked", () => {
    render(<PackagesTable rows={rows} />);
    const pkgHeader = screen.getByRole("button", { name: /^package/i });
    fireEvent.click(pkgHeader); // first click → asc
    expect(screen.getByRole("columnheader", { name: /^package/i })).toHaveAttribute("aria-sort", "ascending");
    const namesAsc = screen.getAllByRole("row").slice(1).map(r => r.textContent ?? "");
    expect(namesAsc[0]).toContain("@x/lib");
    expect(namesAsc[1]).toContain("@x/wc");
    expect(namesAsc[2]).toContain("lodash");
    fireEvent.click(pkgHeader); // second click → desc
    const namesDesc = screen.getAllByRole("row").slice(1).map(r => r.textContent ?? "");
    expect(namesDesc[0]).toContain("lodash");
    expect(namesDesc[2]).toContain("@x/lib");
  });

  it("sorts by Version count when the header is clicked", () => {
    render(<PackagesTable rows={rows} />);
    const header = screen.getByRole("button", { name: /^version/i });
    fireEvent.click(header); // first click → desc (numeric default)
    const names = screen.getAllByRole("row").slice(1).map(r => r.textContent ?? "");
    expect(names[0]).toContain("lodash"); // 3 versions
    expect(names[2]).toContain("@x/wc");   // 1 version
  });

  it("flags deprecated rows with warn styling when count > 0", () => {
    render(<PackagesTable rows={rows} />);
    const xwcRow = screen.getByTitle("@x/wc").closest("tr")!;
    const cells = within(xwcRow as HTMLElement).getAllByRole("cell");
    const depCell = cells[cells.length - 1]!;
    expect(depCell).toHaveTextContent("1");
    expect(within(depCell).getByRole("link").className).toMatch(/text-status-warn-text/);
    const xlibRow = screen.getByTitle("@x/lib").closest("tr")!;
    const xlibCells = within(xlibRow as HTMLElement).getAllByRole("cell");
    const xlibDep = xlibCells[xlibCells.length - 1]!;
    expect(within(xlibDep).getByRole("link").className).not.toMatch(/status-warn|status-err|destructive/);
  });

  it("makes every cell in a row clickable, all pointing at the same href", () => {
    render(<PackagesTable rows={rows} />);
    const row = screen.getByTitle("@x/lib").closest("tr")!;
    const links = within(row as HTMLElement).getAllByRole("link");
    expect(links.length).toBeGreaterThan(1); // not just the package-name cell
    for (const link of links) {
      expect(link).toHaveAttribute("href", "/packages/%40x%2Flib");
    }
  });

  it("puts repos, components and the version under the name for phones, in the singular for one", () => {
    const one: PackageSummary = { packageName: "@x/wc", consumerCount: 1, componentCount: 1, totalOccurrences: 1, deprecatedCount: 0, distinctVersionCount: 1, versionRange: { oldest: "2.1.0", newest: "2.1.0" } };
    render(<PackagesTable rows={[one, { ...one, packageName: "@x/local", distinctVersionCount: 0, versionRange: null }]} />);
    const under = (name: string) => [...(screen.getByTitle(name).lastElementChild?.children ?? [])].map(fact => fact.textContent);
    expect(under("@x/wc")).toEqual(["1 repo", "1 component", "2.1.0"]);
    expect(under("@x/local")).toEqual(["1 repo", "1 component", "unversioned"]);
  });
});

describe("PackagesExplorer", () => {
  // jsdom keeps the URL between tests, so an earlier test's URL write would
  // seed the next one.
  beforeEach(() => window.history.replaceState(null, "", "http://localhost:3000/packages"));

  it("counts the packages in the filter's placeholder, and keeps counting them all while it narrows", () => {
    render(<PackagesExplorer rows={rows} canEdit />);
    const all = `Filter ${rows.length} packages…`;
    fireEvent.change(screen.getByPlaceholderText(all), { target: { value: "zzz" } });
    expect(screen.getByPlaceholderText(all)).toBeInTheDocument();
  });

  it("filters rows by the search input (substring, case-insensitive)", () => {
    render(<PackagesExplorer rows={rows} canEdit />);
    const input = screen.getByPlaceholderText(/^Filter \d+ packages…$/);
    fireEvent.change(input, { target: { value: "WC" } });
    expect(screen.queryByTitle("@x/lib")).toBeNull();
    expect(screen.getByTitle("@x/wc")).toBeInTheDocument();
    expect(screen.queryByTitle("lodash")).toBeNull();
  });

  it("seeds facet state from the URL", () => {
    window.history.replaceState(null, "", "http://localhost:3000/packages?deprecated=true");
    render(<PackagesExplorer rows={rows} canEdit />);
    expect(screen.getByTitle("@x/wc")).toBeInTheDocument();
    expect(screen.queryByTitle("@x/lib")).toBeNull();
    expect(screen.queryByTitle("lodash")).toBeNull();
  });

  it("seeds the versions facet from ?versions=multi", () => {
    window.history.replaceState(null, "", "http://localhost:3000/packages?versions=multi");
    render(<PackagesExplorer rows={rows} canEdit />);
    expect(screen.getByTitle("@x/lib")).toBeInTheDocument();
    expect(screen.getByTitle("lodash")).toBeInTheDocument();
    expect(screen.queryByTitle("@x/wc")).toBeNull();
  });

  it("renders a no-results state with a clear affordance when filters exclude everything", () => {
    render(<PackagesExplorer rows={rows} canEdit />);
    const input = screen.getByPlaceholderText(/^Filter \d+ packages…$/);
    fireEvent.change(input, { target: { value: "zzzzz" } });
    expect(screen.getByText(/No packages match/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /clear filters/i }));
    expect(screen.getByTitle("lodash")).toBeInTheDocument();
  });
});


describe("PackagesExplorer sort control", () => {
  beforeEach(() => window.history.replaceState(null, "", "http://localhost:3000/packages"));

  it("shares the headings' sort and shows only where they're hidden", async () => {
    render(<PackagesExplorer rows={rows} canEdit />);
    const control = screen.getByRole("button", { name: "Sort: Most used" });
    expect(control.className).toContain("md:hidden");
    fireEvent.click(control);
    fireEvent.click(await screen.findByRole("menuitemradio", { name: "Name" }));
    expect(screen.getByRole("button", { name: "Sort: Name" })).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "Package" })).toHaveAttribute("aria-sort", "ascending");
  });
});
