// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ComponentSummary, PackageSummary } from "@scoutui/web-shared";
import { findResults, matchingLists, repoHoldings } from "@/components/search/results";
import { SearchResults } from "@/components/search/search-results";
import { searchEverything } from "@/lib/identity-search";

let refresh = () => {};
vi.mock("next/navigation", async () => ({
  ...(await import("../helpers/search-params-mock")).searchParamsNavigationMock(),
  useRouter: () => ({ refresh: () => refresh() }),
}));

const component = (componentId: string, displayName: string, totalOccurrences: number, extra: Partial<ComponentSummary> = {}): ComponentSummary => ({
  componentId, displayName, totalOccurrences, kind: "react" as ComponentSummary["kind"], packageName: "@acme/ui", scope: "external",
  disambiguator: null, repoCount: 1, repoId: "acme/web", deprecated: false, usage: "direct" as ComponentSummary["usage"], ...extra,
});
const pkg = (packageName: string, totalOccurrences: number): PackageSummary => ({
  packageName, totalOccurrences, consumerCount: 2, componentCount: 1, deprecatedCount: 0, distinctVersionCount: 1,
  versionRange: { oldest: "1.0.0", newest: "1.0.0" },
});

const components = [
  component("a", "Button", 10, { repoId: null, repoCount: 2 }),
  component("b", "IconButton", 90, { packageName: "@acme/icons", repoId: "acme/app" }),
  component("c", "Card", 500),
];
const packages = [pkg("@acme/button", 30), pkg("@acme/ui", 510)];
const holdings = { a: { "acme/web": 4, "acme/app": 6 } };

const urlQuery = () => new URLSearchParams(window.location.search).get("q")?.trim() ?? "";

/** Stands in for the page: a refresh loads what the query now in the URL finds. */
function Page({ all = components, allPackages = packages }) {
  const [loadedQuery, setLoadedQuery] = useState(urlQuery);
  refresh = () => setLoadedQuery(urlQuery());
  return <SearchResults {...matchingLists({ components: all, packages: allPackages }, loadedQuery)} holdings={holdings} loadedQuery={loadedQuery} />;
}

const show = (query: string) => {
  window.history.replaceState(null, "", `/search${query}`);
  return render(<Page />);
};
const field = () => screen.getByRole("searchbox");
const names = () => within(screen.getByRole("region", { name: "Components" })).getAllByRole("row").slice(1)
  .map((row) => within(row).getAllByRole("link")[0]?.querySelector("span > span")?.textContent);
const tab = (name: RegExp) => within(screen.getByRole("navigation", { name: "Result types" })).getByRole("link", { name });

afterEach(cleanup);

describe("findResults", () => {
  const base = { components, packages, holdings, query: "button", repos: [], packageNames: [], sort: "best" as const };

  it("keeps the top bar search's order and counts", () => {
    const everything = searchEverything({ components, packages, repos: [], records: [], charts: [], query: "button" });
    expect(findResults(base).components).toEqual(everything.components);
    expect(findResults(base).packages).toEqual(everything.packages);
  });

  it("sorts by use when asked", () => {
    expect(findResults({ ...base, sort: "uses" }).components.map((r) => r.exportName)).toEqual(["IconButton", "Button"]);
  });

  it("counts only the chosen repo's uses", () => {
    const found = findResults({ ...base, repos: ["acme/web"] });
    expect(found.components.map((r) => [r.exportName, r.pick.totalOccurrences, r.pick.repoId])).toEqual([["Button", 4, "acme/web"]]);
    expect(found.repoOptions).toEqual(["acme/app", "acme/web"]);
  });

  it("finds the same from only a query's matching lists, filtered or not", () => {
    const lists = matchingLists({ components, packages }, "button");
    for (const filters of [{}, { repos: ["acme/web"] }, { packageNames: ["@acme/icons"] }, { sort: "uses" as const }]) {
      const whole = findResults({ ...base, ...filters });
      const part = findResults({ ...base, ...filters, ...lists });
      expect(part.components.map((r) => [r.pick.componentId, r.pick.totalOccurrences])).toEqual(whole.components.map((r) => [r.pick.componentId, r.pick.totalOccurrences]));
      expect(part.packages.map((m) => m.summary.packageName)).toEqual(whole.packages.map((m) => m.summary.packageName));
    }
    expect(lists.components.map((c) => c.componentId)).toEqual(["a", "b"]);
    expect(lists.components[0]).not.toHaveProperty("usage");
  });

  it("adds up each repo's uses from its scan", () => {
    const scan = (repo: string, n: number) => ({
      meta: { scanId: repo, committedAt: "", arrivedAt: "", repo: { id: repo } },
      components: [{ id: "a", stats: { occurrenceCount: n } }],
    });
    expect(repoHoldings([scan("x", 2), scan("y", 3)] as never)).toEqual({ a: { x: 2, y: 3 } });
  });
});

describe("SearchResults", () => {
  it("heads the page with the query and counts each type", () => {
    show("?q=button");
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe('Results for "button"');
    expect(tab(/^All/).textContent).toBe("All3");
    expect(tab(/^All/).getAttribute("aria-current")).toBe("page");
    expect(tab(/^Components/).textContent).toBe("Components2");
    expect(tab(/^Packages/).getAttribute("href")).toBe("/search?q=button&type=packages");
  });

  it("lists one type when the URL names it", () => {
    show("?q=button&type=packages");
    expect(screen.queryByRole("region", { name: "Components" })).toBeNull();
    expect(screen.getByRole("region", { name: "Packages" })).toBeTruthy();
    expect(tab(/^Packages/).getAttribute("aria-current")).toBe("page");
  });

  it("writes the field to the URL, keeps the type, and loads the new query's results", async () => {
    show("?q=button&type=components");
    fireEvent.change(field(), { target: { value: "card" } });
    expect(window.location.search).toBe("?type=components&q=card");
    expect(document.title).toBe('Results for "card" · Scout');
    await waitFor(() => expect(names()).toEqual(["Card"]));
  });

  it("asks for results once a first query is typed", async () => {
    show("");
    fireEvent.change(field(), { target: { value: "card" } });
    await waitFor(() => expect(names()).toEqual(["Card"]));
  });

  it("keeps focus on the sort control when the order changes", async () => {
    show("?q=button");
    const sort = screen.getByRole("button", { name: "Sort: Best match" });
    act(() => sort.focus());
    fireEvent.click(sort);
    fireEvent.click(await screen.findByRole("menuitemradio", { name: "Most used" }));
    expect(screen.getByRole("button", { name: "Sort: Most used" })).toBe(sort);
    await waitFor(() => expect(document.activeElement).toBe(sort));
  });

  it("reads the filters and sort from the URL", () => {
    show("?q=button&package=@acme/icons&sort=uses");
    expect(names()).toEqual(["IconButton"]);
    expect(screen.getByRole("button", { name: "Sort: Most used" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Clear filters" }));
    expect(window.location.search).toBe("?q=button&sort=uses");
    expect(document.activeElement).toBe(field());
  });

  it("shows 50 at a time", () => {
    const many = Array.from({ length: 120 }, (_, i) => component(`m${i}`, `Button${i}`, 200 - i));
    window.history.replaceState(null, "", "/search?q=button");
    render(<Page all={many} allPackages={[]} />);
    expect(screen.getByText("50 of 120 shown")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Show 50 more" }));
    expect(screen.getByText("100 of 120 shown")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Show 20 more" }));
    expect(screen.queryByRole("button", { name: /^Show / })).toBeNull();
  });

  it("asks for a query when there is none", () => {
    show("");
    expect(screen.getByText("Type to search components and packages.")).toBeTruthy();
    expect(screen.queryByRole("navigation", { name: "Result types" })).toBeNull();
  });

  it("says when nothing matches and clears the search", () => {
    show("?q=zzz");
    expect(screen.getByText(/No components or packages match/)).toBeTruthy();
    fireEvent.click(screen.getAllByRole("button", { name: "Clear search" }).at(-1) as HTMLElement);
    expect(window.location.search).toBe("");
    expect(document.activeElement).toBe(field());
  });
});
