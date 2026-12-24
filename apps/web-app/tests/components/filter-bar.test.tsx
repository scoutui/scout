// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import { useState } from "react";
import { formatShortDay } from "@/lib/dashboard-format";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { FilterBar } from "@/components/repos/filter-bar";
import { PackageFilterBar } from "@/components/packages/package-filter-bar";
import { emptyFacets, isFiltering, type FacetOptions, type FacetState } from "@/lib/component-facets";
import { emptyPackageFacets } from "@/lib/package-facets";

const options: FacetOptions = {
  origin: { external: 3, local: 1 },
  kinds: [
    { value: "react", count: 3 },
    { value: "wc", count: 1 },
  ],
  packages: [{ value: "@x/lib", count: 3 }],
  tags: [{ value: "icons", color: "#0f766e", count: 3 }],
  deprecatedCount: 2,
  changedCount: null,
  deprecatedMax: 2,
  hasUnusedPropsCount: 0,
  hasUnusedPropsMax: 0,
};

type UsedInProps = Pick<React.ComponentProps<typeof FilterBar>, "usedIn" | "packageFolders">;

function renderBar(
  opts: FacetOptions = options,
  facets: FacetState = emptyFacets(),
  deprecatedTotal = 2,
  canEdit = true,
  { usedIn, packageFolders }: UsedInProps = { usedIn: [], packageFolders: new Map() },
) {
  const onChange = vi.fn();
  render(
    <FilterBar
      facets={facets}
      onChange={onChange}
      options={opts}
      usedIn={usedIn}
      packageFolders={packageFolders}
      resultCount={4}
      total={4}
      deprecatedTotal={deprecatedTotal}
      diffShown={null}
      filtering={isFiltering(facets)}
      canEdit={canEdit}
    />,
  );
  return onChange;
}

/** The deprecated toggle: "2 deprecated" while off, "Deprecated" while on. */
const deprecatedToggle = /^Deprecated$|^[\d,]+( of [\d,]+)? deprecated$/;
/** The since-previous-scan toggle, in a bar given no scan date or breakdown. */
const changesToggle = /^Changed since previous scan$|^[\d,]+ changes? since previous scan$/;

/** Matches the count line: its <span> holds the whole sentence, and child spans
 *  hold the numbers. */
const sentence = (t: string) => (_: string, el: Element | null) => el?.tagName === "SPAN" && el.textContent === t;

/** Open the `+ Filter` popover and step into one facet. Base UI popovers open
 *  under fireEvent.click in jsdom (governance-manager.test.tsx does the same). */
async function openFacet(label: RegExp) {
  fireEvent.click(screen.getByRole("button", { name: /^filter/i }));
  fireEvent.click(await screen.findByRole("button", { name: label }));
}

type TagOption = { value: string; color: string; count: number };

/** Each page's bar, set up through its own options so one case runs on both. */
const PAGES: {
  page: string;
  renderTags: (tags: TagOption[], selected?: string[], canEdit?: boolean) => void;
  /** The facet that leaves the menu with one value left: counts for its first
   *  two values, and whether the first is selected. */
  oneValueFacet: RegExp;
  renderOneValueFacet: (counts: [number, number], selected: boolean) => void;
}[] = [
  {
    page: "repo page",
    renderTags: (tags, selected = [], canEdit = true) => renderBar({ ...options, tags }, { ...emptyFacets(), tags: selected }, 2, canEdit),
    oneValueFacet: /^type/i,
    renderOneValueFacet: ([react, vue], selected) =>
      renderBar(
        { ...options, kinds: [{ value: "react", count: react }, { value: "vue", count: vue }] },
        { ...emptyFacets(), kinds: selected ? ["react"] : [] },
      ),
  },
  {
    page: "Packages page",
    renderTags: (tags, selected = [], canEdit = true) =>
      renderPackageBar({ tags }, { tags: selected }, canEdit),
    oneValueFacet: /^versions/i,
    renderOneValueFacet: ([multi, single], selected) =>
      renderPackageBar({ versions: { multi, single, unversioned: 0 } }, { versions: selected ? "multi" : null }),
  },
];

function renderPackageBar(
  opts: Partial<React.ComponentProps<typeof PackageFilterBar>["options"]>,
  facets: Partial<React.ComponentProps<typeof PackageFilterBar>["facets"]>,
  canEdit = true,
) {
  return render(
    <PackageFilterBar
      facets={{ ...emptyPackageFacets(), ...facets }}
      onChange={vi.fn()}
      options={{
        tags: [{ value: "icons", color: "#0f766e", count: 3 }],
        versions: { multi: 1, single: 2, unversioned: 1 },
        deprecatedCount: 0,
        deprecatedMax: 0,
        total: 4,
        ...opts,
      }}
      resultCount={4}
      canEdit={canEdit}
    />,
  );
}

describe.each(PAGES)("the filter bar on the $page", ({ renderTags, oneValueFacet, renderOneValueFacet }) => {
  it("marks an option pressed or not, and hides its checkbox from screen readers", async () => {
    renderTags([{ value: "core", color: "#0f766e", count: 3 }]);
    await openFacet(/^tag/i);
    const option = await screen.findByRole("button", { name: /^core/ });
    expect(option).toHaveAttribute("aria-pressed", "false");
    expect(within(option).queryByRole("checkbox")).toBeNull();
  });

  it("draws a palette tag colour through its theme token", async () => {
    renderTags([{ value: "core", color: "teal", count: 3 }]);
    await openFacet(/^tag/i);
    const option = await screen.findByRole("button", { name: /^core/ });
    expect(option.querySelector("span[style]")?.getAttribute("style")).toContain("var(--viz-primary)");
  });

  it("hides a tag the other filters leave at zero, and keeps a selected one visible at 0", async () => {
    renderTags(
      [
        { value: "core", color: "#0f766e", count: 3 },
        { value: "forms", color: "#0f766e", count: 0 },
        { value: "picked", color: "#0f766e", count: 0 },
      ],
      ["picked"],
    );
    await openFacet(/^tag/i);
    expect((await screen.findByRole("button", { name: /^core/ })).textContent).toBe("core3");
    expect(screen.queryByRole("button", { name: /^forms/ })).toBeNull();
    const picked = screen.getByRole("button", { name: /^picked/ });
    expect(picked.textContent).toBe("picked0");
    expect(picked).toHaveAttribute("aria-pressed", "true");
  });

  it("says None match the other filters when every tag is at zero, distinct from an estate with no tags", async () => {
    renderTags([{ value: "icons", color: "#0f766e", count: 0 }]);
    await openFacet(/^tag/i);
    expect(await screen.findByText("None match the other filters.")).toBeInTheDocument();
    expect(screen.queryByText(/No library tags/)).toBeNull();
  });

  it("points an estate with no tags at the Tags tab of Packages instead of saying No matches", async () => {
    renderTags([]);
    await openFacet(/^tag/i);
    expect(await screen.findByText(/No library tags yet/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Add a tag" })).toHaveAttribute("href", "/packages?tab=tags");
    expect(screen.queryByText("No matches.")).toBeNull();
  });

  it("says only that there are no tags, without the link to add one, to someone who can't edit", async () => {
    renderTags([], [], false);
    await openFacet(/^tag/i);
    expect(await screen.findByText("No library tags yet.")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Add a tag" })).toBeNull();
  });

  it("sets tag names in the body font in the Tag list", async () => {
    renderTags([{ value: "core", color: "#0f766e", count: 3 }]);
    await openFacet(/^tag/i);
    const option = await screen.findByRole("button", { name: /^core/ });
    expect(within(option).getByText("core").className).not.toContain("font-mono");
  });

  it("still says No matches when a tag search misses", async () => {
    // >8 items so the search input renders.
    renderTags(Array.from({ length: 9 }, (_, i) => ({ value: `lib-${i}`, color: "#0f766e", count: 1 })));
    await openFacet(/^tag/i);
    fireEvent.change(await screen.findByPlaceholderText("Search tags…"), { target: { value: "zzz" } });
    expect(screen.getByText("No matches.")).toBeInTheDocument();
  });

  it("lists the one-value facet while the other filters leave it two values", async () => {
    renderOneValueFacet([3, 1], false);
    fireEvent.click(screen.getByRole("button", { name: /^filter/i }));
    expect(await screen.findByRole("button", { name: oneValueFacet })).toBeInTheDocument();
  });

  it("drops the one-value facet when the other filters leave it one value", async () => {
    renderOneValueFacet([3, 0], false);
    fireEvent.click(screen.getByRole("button", { name: /^filter/i }));
    await screen.findByRole("button", { name: /^tag/i });
    expect(screen.queryByRole("button", { name: oneValueFacet })).toBeNull();
  });

  it("keeps the one-value facet while a value is selected, even the only one left", async () => {
    renderOneValueFacet([4, 0], true);
    fireEvent.click(screen.getByRole("button", { name: /^filter/i }));
    expect(await screen.findByRole("button", { name: oneValueFacet })).toBeInTheDocument();
  });
});

describe("FilterBar status chips", () => {
  it("a pressed status chip the other filters leave at 0 stays, so it can be unpressed", () => {
    const onChange = renderBar({ ...options, deprecatedCount: 0, changedCount: 0 }, { ...emptyFacets(), deprecated: true, changed: true });
    const deprecated = screen.getByRole("button", { name: deprecatedToggle });
    expect(deprecated.textContent).toBe("Deprecated");
    expect(deprecated).toHaveAttribute("aria-pressed", "true");
    const since = screen.getByRole("button", { name: changesToggle });
    expect(since.textContent).toBe("Changed since previous scan");
    fireEvent.click(since);
    expect(onChange).toHaveBeenCalledWith({ ...emptyFacets(), deprecated: true, changed: false });
  });

  it("the deprecated chip is absent when the table has no deprecated components at all", () => {
    renderBar({ ...options, deprecatedMax: 0, deprecatedCount: 0 });
    expect(screen.queryByRole("button", { name: deprecatedToggle })).toBeNull();
  });

  it("the deprecated chip renders pressed and enabled under a pasted ?deprecated=true, even with no deprecated components, so it can be unpressed", () => {
    renderBar({ ...options, deprecatedMax: 0, deprecatedCount: 0 }, { ...emptyFacets(), deprecated: true });
    const chip = screen.getByRole("button", { name: deprecatedToggle });
    expect(chip).toHaveAttribute("aria-pressed", "true");
    expect(chip).not.toBeDisabled();
  });

  it("the deprecated chip stays in place, disabled, when the other filters leave it no rows", () => {
    renderBar({ ...options, deprecatedMax: 2, deprecatedCount: 0 }, { ...emptyFacets(), tags: ["icons"] });
    const chip = screen.getByRole("button", { name: deprecatedToggle });
    expect(chip.textContent).toBe("0 of 2 deprecated");
    expect(chip).toBeDisabled();
  });

  // `deprecatedTotal` is 2 in every row. A null `changedCount` means there is no changed view, so `changed:true` changes nothing.
  it.each([
    { when: "no other filter is on", facets: {}, changedCount: null, count: 2, text: "2 deprecated" },
    { when: "a tag narrows the table", facets: { tags: ["icons"] }, changedCount: null, count: 1, text: "1 of 2 deprecated" },
    { when: "search text narrows the table", facets: { text: "but" }, changedCount: null, count: 1, text: "1 of 2 deprecated" },
    { when: "only a pasted deprecated:false is on", facets: { deprecated: false }, changedCount: null, count: 2, text: "2 deprecated" },
    { when: "only its own deprecated:true is on", facets: { deprecated: true }, changedCount: null, count: 2, text: "Deprecated" },
    { when: "a tag is on and changed:true is inert", facets: { changed: true, tags: ["icons"] }, changedCount: null, count: 1, text: "1 of 2 deprecated" },
  ] satisfies { when: string; facets: Partial<FacetState>; changedCount: number | null; count: number; text: string }[])(
    "when $when, the deprecated chip reads $text",
    ({ facets, changedCount, count, text }) => {
      renderBar({ ...options, deprecatedCount: count, changedCount }, { ...emptyFacets(), ...facets }, 2);
      expect(screen.getByRole("button", { name: deprecatedToggle }).textContent).toBe(text);
    },
  );
});

describe("FilterBar Props facet", () => {
  it("leaves Props out of the Filter menu when no component in the table has an unused declared prop", async () => {
    renderBar({ ...options, hasUnusedPropsMax: 0, hasUnusedPropsCount: 0 });
    fireEvent.click(screen.getByRole("button", { name: /^filter/i }));
    await screen.findByRole("button", { name: /^package/i });
    expect(screen.queryByRole("button", { name: /^props/i })).toBeNull();
  });

  it("offers Has unused props under Filter > Props, with its count and no description, and ticks hasUnusedProps:true", async () => {
    const onChange = renderBar({ ...options, hasUnusedPropsMax: 3, hasUnusedPropsCount: 3 });
    expect(screen.queryByRole("button", { name: /unused props/i })).toBeNull();
    await openFacet(/^props/i);
    const option = await screen.findByRole("button", { name: /^Has unused props/ });
    expect(option).toHaveTextContent(/^Has unused props\s*3$/);
    fireEvent.click(option);
    expect(onChange).toHaveBeenCalledWith({ ...emptyFacets(), hasUnusedProps: true });
  });

  it("shows hasUnusedProps:true as a removable props: unused pill and counts it on Filter, even with no matching components", () => {
    const onChange = renderBar({ ...options, hasUnusedPropsMax: 0, hasUnusedPropsCount: 0 }, { ...emptyFacets(), hasUnusedProps: true });
    expect(screen.getByRole("button", { name: /^filter/i })).toHaveTextContent("1");
    fireEvent.click(screen.getByRole("button", { name: "Remove props unused" }));
    expect(onChange).toHaveBeenCalledWith(emptyFacets());
  });

  it("shows a pasted ?unused-props=false as a removable props: no unused pill", () => {
    const onChange = renderBar({ ...options, hasUnusedPropsMax: 0, hasUnusedPropsCount: 0 }, { ...emptyFacets(), hasUnusedProps: false });
    fireEvent.click(screen.getByRole("button", { name: "Remove props no unused" }));
    expect(onChange).toHaveBeenCalledWith(emptyFacets());
  });
});

describe("PackageFilterBar deprecated chip and count line", () => {
  it("has no deprecated chip when no package has deprecated components in use", () => {
    renderPackageBar({ deprecatedMax: 0, deprecatedCount: 0 }, {});
    expect(screen.queryByRole("button", { name: deprecatedToggle })).toBeNull();
  });

  // `deprecatedMax` is 3 in every row.
  it.each([
    { when: "no filter is on", facets: {}, count: 3, text: "3 deprecated" },
    { when: "a tag narrows the list", facets: { tags: ["icons"] }, count: 1, text: "1 of 3 deprecated" },
    { when: "only a pasted deprecated:false is on", facets: { deprecated: false }, count: 3, text: "3 deprecated" },
  ] satisfies { when: string; facets: Partial<React.ComponentProps<typeof PackageFilterBar>["facets"]>; count: number; text: string }[])(
    "when $when, the deprecated chip reads $text",
    ({ facets, count, text }) => {
      renderPackageBar({ deprecatedMax: 3, deprecatedCount: count }, facets);
      expect(screen.getByRole("button", { name: deprecatedToggle }).textContent).toBe(text);
    },
  );

  it("counts the packages left only while a filter is on", () => {
    const { unmount } = renderPackageBar({ total: 162 }, { tags: ["icons"] });
    expect(screen.getByText(sentence("4 of 162 packages"))).toBeInTheDocument();
    unmount();
    renderPackageBar({ total: 162 }, {});
    expect(screen.queryByText(/162/)).toBeNull();
  });
});

describe("FilterBar pills", () => {
  it("names a package pill's field package, and each remove button by its pill's field and value", () => {
    const onChange = renderBar(options, { ...emptyFacets(), packages: ["@x/lib"], tags: ["icons"] });
    expect(screen.getByText("package")).toBeInTheDocument();
    expect(screen.queryByText("pkg")).toBeNull();
    expect(screen.getByRole("button", { name: "Remove package @x/lib" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Remove tag icons" }));
    expect(onChange).toHaveBeenCalledWith({ ...emptyFacets(), packages: ["@x/lib"], tags: [] });
  });

  it("names a kind pill's field type, with the kind's label as its value", () => {
    renderBar(options, { ...emptyFacets(), kinds: ["undefined-element"] });
    expect(screen.getByRole("button", { name: "Remove type Undefined element" })).toBeInTheDocument();
  });
});

describe("FilterBar count placement", () => {
  it("leaves the count to the tab until something filters the list, then puts it after Clear all in the pills row", () => {
    renderBar();
    expect(screen.queryByText(/components$/)).toBeNull();
    cleanup();

    renderBar(options, { ...emptyFacets(), tags: ["icons"] });
    const count = screen.getByText(sentence("4 of 4 components"));
    const pills = count.parentElement as HTMLElement;
    expect(within(pills).getByRole("button", { name: "Clear all" }).nextElementSibling).toBe(count);
    expect(within(pills).queryByRole("textbox")).toBeNull();
  });
});

describe("FilterBar Used in facet", () => {
  const usedIn = [{ value: "@example/web", count: 2 }, { value: "whole-repo-scope", count: 1 }];
  const packageFolders = new Map([["@example/web", "apps/web"], ["whole-repo-scope", ""]]);

  it("lists each package with its folder, and the repo root for a package at the top of the repo", async () => {
    renderBar(options, emptyFacets(), 2, true, { usedIn, packageFolders });
    await openFacet(/^used in/i);
    expect(within(await screen.findByRole("button", { name: /^@example\/web/ })).getByText("apps/web")).toBeInTheDocument();
    expect(within(screen.getByRole("button", { name: /^whole-repo-scope/ })).getByText("repo root")).toBeInTheDocument();
  });

  it("leaves the menu when the rows are used in one package", async () => {
    renderBar(options, emptyFacets(), 2, true, { usedIn: [{ value: "@example/web", count: 2 }], packageFolders });
    fireEvent.click(screen.getByRole("button", { name: /^filter/i }));
    await screen.findByRole("button", { name: /^tag/i });
    expect(screen.queryByRole("button", { name: /^used in/i })).toBeNull();
  });

  it("shows a selected package as a used in pill whose remove button clears it", () => {
    const onChange = renderBar(options, { ...emptyFacets(), usedIn: "@example/web" }, 2, true, { usedIn, packageFolders });
    expect(screen.getByText("used in")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Remove used in @example/web" }));
    expect(onChange).toHaveBeenCalledWith(emptyFacets());
  });
});

describe("FilterBar Origin facet", () => {
  it("says under each value where its components come from", async () => {
    renderBar();
    await openFacet(/^origin/i);
    expect(within(screen.getByRole("button", { name: /^external/i })).getByText("From outside this repo")).toBeInTheDocument();
    expect(within(screen.getByRole("button", { name: /^local/i })).getByText("Defined in this repo")).toBeInTheDocument();
  });
});

describe("FilterBar uses vocabulary", () => {
  it("labels the active uses pill with the word uses", () => {
    renderBar(options, { ...emptyFacets(), occurrences: { op: ">=", value: 100 } });
    expect(screen.getByText("uses")).toBeInTheDocument();
    expect(screen.getByText("≥ 100")).toBeInTheDocument();
    expect(screen.queryByText(/\boccurrences?\b|\busages?\b/)).toBeNull();
  });

  it("names the facet Uses in the filter menu", async () => {
    renderBar();
    fireEvent.click(screen.getByRole("button", { name: /^filter/i }));
    expect(await screen.findByRole("button", { name: /^uses/i })).toBeInTheDocument();
  });
});

describe("FilterBar since-previous-scan chip", () => {
  const withChanged: FacetOptions = { ...options, changedCount: 29 };

  it("comes before the deprecated toggle as words alone, and toggles changed:true", () => {
    const onChange = vi.fn();
    render(
      <FilterBar
        facets={emptyFacets()}
        onChange={onChange}
        options={withChanged}
        usedIn={[]}
        packageFolders={new Map()}
        resultCount={4}
        total={4}
        deprecatedTotal={2}
        diffShown={null}
        filtering={false}
        canEdit
      />,
    );
    const chip = screen.getByRole("button", { name: changesToggle });
    expect(chip).toHaveAttribute("aria-pressed", "false");
    expect(chip.textContent).toBe("29 changes since previous scan");
    expect(chip.querySelector("svg")).toBeNull();
    const deprecated = screen.getByRole("button", { name: deprecatedToggle });
    expect(chip.compareDocumentPosition(deprecated) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(deprecated.querySelector("svg")).toHaveAttribute("aria-hidden", "true");
    fireEvent.click(chip);
    expect(onChange).toHaveBeenCalledWith({ ...emptyFacets(), changed: true });
  });

  it("pressed, it takes the neutral selected state and adds no pill", () => {
    renderBar(withChanged, { ...emptyFacets(), changed: true });
    const chip = screen.getByRole("button", { name: changesToggle });
    expect(chip).toHaveAttribute("aria-pressed", "true");
    expect(chip.querySelector("svg")).toHaveAttribute("aria-hidden", "true");
    expect(chip.className).toMatch(/(^|\s)selected(\s|$)/);
    expect(chip.className).not.toMatch(/accent-soft/);
    // Pressed keeps the idle weight, so toggling never widens the chip.
    expect(chip.className).not.toMatch(/(^|\s)font-medium(\s|$)/);
    expect(chip.className).not.toMatch(/destructive/);
    expect(screen.queryByRole("button", { name: /^Remove / })).toBeNull();
    expect(screen.queryByText("Clear all")).toBeNull();
  });

  it("renders nothing when there is no changed view (no diff, or nothing changed), even under a pasted ?changed=true", () => {
    renderBar(options, { ...emptyFacets(), changed: true }); // options.changedCount is null
    expect(screen.queryByRole("button", { name: /since previous scan/ })).toBeNull();
  });

  it("stays in place at 0, disabled and unpressed, when the other filters leave it no rows", () => {
    renderBar({ ...options, changedCount: 0 });
    const chip = screen.getByRole("button", { name: changesToggle });
    expect(chip.textContent).toBe("0 changes since previous scan");
    expect(chip).toBeDisabled();
    expect(chip).toHaveAttribute("aria-pressed", "false");
  });
});

describe("FilterBar result count in the changed view", () => {
  const renderCount = (
    diffShown: { total: number; added: number; removed: number; changed: number } | null,
    { filtering, resultCount }: { filtering: boolean; resultCount: number },
  ) =>
    render(
      <FilterBar
        facets={{ ...emptyFacets(), changed: diffShown !== null, tags: filtering ? ["primitives"] : [] }}
        onChange={vi.fn()}
        options={{ ...options, changedCount: resultCount }}
        usedIn={[]}
        packageFolders={new Map()}
        resultCount={resultCount}
        total={1879}
        deprecatedTotal={2}
        diffShown={diffShown}
        filtering={filtering}
        canEdit
      />,
    );
  const filtered = { total: 29, added: 0, removed: 2, changed: 10 };

  it("unfiltered, reads the view's size: `29 changes`, never repeating the masthead's breakdown", () => {
    renderCount({ total: 29, added: 3, removed: 8, changed: 18 }, { filtering: false, resultCount: 29 });
    expect(screen.getByText(sentence("29 changes"))).toBeInTheDocument();
    expect(screen.queryByText(/removed/)).toBeNull();
  });

  it("filtered, anchors the shown rows to the view's size, then their breakdown with zero parts omitted", () => {
    renderCount(filtered, { filtering: true, resultCount: 12 });
    const count = screen.getByText(sentence("12 of 29 changes · 2 removed · 10 changed"));
    expect(screen.queryByText(/added/)).toBeNull();
    // The shown count and the breakdown's numbers take the ink; the anchor stays muted.
    expect(within(count).getByText("12").className).toBe("font-medium text-foreground");
    expect(within(count).getByText("10").className).toBe("font-medium text-foreground");
    expect(within(count).queryByText("29")).toBeNull();
  });

  it("outside the changed view the count is N of M components", () => {
    renderCount(null, { filtering: true, resultCount: 21 });
    expect(screen.getByText(sentence("21 of 1,879 components"))).toBeInTheDocument();
    expect(screen.queryByText(sentence("21 changes"))).toBeNull();
  });

  it("is not hidden below sm: phones get the breakdown, on its own line in the wrapping row", () => {
    renderCount(filtered, { filtering: true, resultCount: 12 });
    const count = screen.getByText(sentence("12 of 29 changes · 2 removed · 10 changed"));
    expect(count.className).not.toMatch(/(^|\s)hidden(\s|$)/);
    expect(count.className).not.toMatch(/sm:inline/);
    expect(count.className).toMatch(/(^|\s)basis-full(\s|$)/);
    expect(count.className).toMatch(/sm:basis-auto/);
  });

  it("from sm up the search is capped and the count is pushed to the end of its row", () => {
    renderCount(filtered, { filtering: true, resultCount: 12 });
    const search = screen.getByRole("textbox", { name: "Filter components by name" }).parentElement as HTMLElement;
    expect(search.className).toBe("relative min-w-28 grow basis-0 sm:min-w-48 sm:max-w-80 xl:min-w-28 xl:max-w-60");
    expect(screen.getByText(sentence("12 of 29 changes · 2 removed · 10 changed")).className).toMatch(/(^|\s)sm:ms-auto(\s|$)/);
  });
});

describe("FilterBar status toggles", () => {
  const since = "2026-09-01T00:00:00.000Z";
  function Bar() {
    const [facets, setFacets] = useState(emptyFacets());
    return (
      <FilterBar facets={facets} onChange={setFacets} options={{ ...options, changedCount: 21 }} usedIn={[]} packageFolders={new Map()}
        resultCount={4} total={4} deprecatedTotal={2} diffShown={null} moves={{ added: 13, removed: 0, changed: 8 }} since={since} filtering={false} canEdit />
    );
  }

  it("reads as words while off and becomes a removable chip beside Filters, keeping focus", () => {
    render(<Bar />);
    const day = formatShortDay(since);
    const filters = screen.getByRole("button", { name: /^filters/i });
    const off = screen.getByRole("button", { name: `13 added, 8 changed since ${day}` });
    fireEvent.click(off);
    const on = screen.getByRole("button", { name: `Changed since ${day}` });
    expect(on).toHaveAttribute("aria-pressed", "true");
    expect(on.previousElementSibling).toBe(filters);
    expect(on).toHaveFocus();
    expect(screen.queryByRole("button", { name: `13 added, 8 changed since ${day}` })).toBeNull();
    fireEvent.click(on);
    expect(screen.getByRole("button", { name: `13 added, 8 changed since ${day}` })).toHaveFocus();
  });
});
