// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { ComponentProps } from "react";
import { deriveGovernanceTracking, type ComponentRow, type DeclaredVerdictLists, type DigestScan, type GovernanceRecord } from "@scoutui/web-shared";
import { component, packageExport } from "../../../../packages/web-shared/tests/helpers/builders.ts";
import { ComponentDetailsPanel } from "@/components/repos/component-details-panel";
import type { ComponentPanelFacts } from "@/lib/component-panel";

const row: ComponentRow = {
  componentId: "c1", kind: "react-component", scope: "external", packageName: "@example/ui",
  displayName: "Button", disambiguator: null, version: "1.0.0", occurrenceCount: 40, fileCount: 12, deprecated: false,
};
const loaded: ComponentPanelFacts = { source: null, props: { kept: true, uses: 40, top: [], declared: null }, history: [] };
const variant = { name: "variant", set: 30, values: [{ kind: "value" as const, label: "primary", count: 20 }, { kind: "dynamic" as const, label: "", count: 10 }] };

function panel(over: Partial<ComponentProps<typeof ComponentDetailsPanel>> = {}, given: Partial<ComponentPanelFacts> = {}) {
  return render(
    <ComponentDetailsPanel
      repoId="r1" row={row} linked usedIn={null} mark={undefined} showChange={false}
      facts={{ state: "ready", facts: { ...loaded, ...given } }} previousUsesStory={false} entry={null} olderScanAt={null} otherRepos={0} source={null} mode="column" onClose={() => {}}
      {...over}
    />,
  );
}
/** `n` declared prop names, `prop01` on, in name order. */
const names = (n: number) => Array.from({ length: n }, (_, i) => `prop${String(i + 1).padStart(2, "0")}`);
const counts = (occurrenceCount: number) => ({ occurrenceCount, fileCount: 1 });
/** Verdict lists naming `unused` and `possibly` props, with what can make a prop possibly unused (`why`). */
const verdicts = (unused: string[], possibly: string[] = [], why: Partial<DeclaredVerdictLists["why"]> = {}): DeclaredVerdictLists => ({
  unused, possiblyUnused: possibly, why: { unseenUses: 0, packageComponentId: null, unreadDefaults: false, ...why },
});

const used = (packageName: string, exportName: string, occurrenceCount: number) =>
  component(packageExport(packageName, exportName), { stats: { occurrenceCount, fileCount: 1 }, usage: "direct" });
// 16 weekly scans to 13 Nov 2026: Button falls by 2 a week and its replacement, from the fifth scan, rises by 3.
const scans: DigestScan[] = Array.from({ length: 16 }, (_, i) => {
  const t = new Date(Date.UTC(2026, 10, 13) - (15 - i) * 7 * 86_400_000).toISOString();
  return { meta: { scanId: `s${i}`, committedAt: t, arrivedAt: t, repo: { id: "r1" } }, components: [
    used("@acme/old", "Button", 400 - 2 * i), used("@acme/old", "Card", 50), ...(i >= 4 ? [used("@acme/new", "Button", 3 * i)] : []),
  ] };
});
const record = (id: string, over: Partial<GovernanceRecord>): GovernanceRecord => ({
  id, grain: "component", targetPackage: "@acme/old", targetExport: "Button",
  disposition: { kind: "superseded", by: { packageName: "@acme/new", exportName: "Button" } }, createdAt: "2026-01-01T00:00:00Z", updatedAt: "2026-01-01T00:00:00Z", ...over,
});
const tracking = deriveGovernanceTracking(
  [record("g-button", {}), record("g-old", { grain: "package", targetExport: null, disposition: { kind: "retired", reason: "Use @acme/new" } })],
  scans, { kind: "repo", repoId: "r1" },
);
const entry = (recordId: string) => tracking.find((e) => e.recordIds.includes(recordId)) ?? null;
/** The label and value of each fact under the component's name. */
const facts = () => screen.queryAllByRole("term").map((term) => [term.textContent, term.nextElementSibling?.textContent]);
/** The line under the component's name. */
const origin = () => [...(screen.getByRole("heading", { level: 2 }).closest(".sticky")?.nextElementSibling?.firstElementChild?.firstElementChild?.children ?? [])].map((part) => part.textContent);
const paragraph = (...facts: string[]) => screen.getByText((_, el) => el?.tagName === "P" && el.textContent === facts.join(""));
/** Tab as a browser does: the key goes to the focused element, then, unless a handler takes it, focus moves to the next element in tab order. */
function tab() {
  const from = document.activeElement ?? document.body;
  if (!fireEvent.keyDown(from, { key: "Tab" })) return;
  const order = [...document.querySelectorAll<HTMLElement>("a[href], button:not([disabled]), input:not([disabled]), [tabindex]")].filter((el) => el.tabIndex >= 0 && !el.closest("[hidden], [inert]"));
  const next = order.find((el) => from.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING);
  act(() => next?.focus());
}
/** The story's chart draws no line, only one dot at its end on the chart's frame, with `day` under it. */
function expectOneDotAtTheEnd(name: string, day: string) {
  const chart = screen.getByRole("img");
  expect(chart).toHaveAccessibleName(name);
  expect(chart.querySelector("polyline")).toBeNull();
  expect([...chart.querySelectorAll("circle")].map((dot) => dot.getAttribute("cx"))).toEqual(["396"]);
  expect(chart.getAttribute("viewBox")).toBe("0 0 400 56");
  expect(screen.getByText(day)).toBeInTheDocument();
}

describe("ComponentDetailsPanel", () => {
  it.each<[string, Partial<ComponentProps<typeof ComponentDetailsPanel>>, Partial<ComponentPanelFacts>, () => void]>([
    ["a deprecated component with a long replacement", {
      row: { ...row, deprecated: true, migration: { status: { status: "superseded", by: { packageName: "@some-enterprise-organisation/next-generation-design-system", exportName: "Button" } }, recordId: "r" } },
    }, {}, () => {
      expect(screen.getByText("Deprecated")).toBeInTheDocument();
      const replacement = screen.getByTitle("@some-enterprise-organisation/next-generation-design-system/Button");
      expect(facts()).toEqual([["Replaced by", "@some-enterprise-organisation/next-generation-design-system/Button"]]);
      expect(replacement).toHaveClass("text-foreground");
      expect(replacement?.querySelector(".font-mono")).toBeNull();
      expect(document.querySelector("a[href^='/migrations']")).toBeNull();
    }],
    ["a retired component with a three-sentence reason", {
      row: { ...row, deprecated: true, migration: { status: { status: "retired", reason: "Use Tag instead. Badge duplicated Tag. Migrate before Q3." }, recordId: null } },
    }, {}, () => expect(facts()).toEqual([["Retired", "Use Tag instead. Badge duplicated Tag. Migrate before Q3."]])],
    ["a component from outside the repo", {}, { props: { kept: true, uses: 40, top: [variant], declared: null } }, () => {
      expect(screen.queryByRole("link", { name: /source/ })).toBeNull();
      expect(screen.queryByText(/never set/)).toBeNull();
    }],
    ["a component defined in the repo", { source: { remote: { host: "github.com", href: "https://github.com/example/app" } as never, commit: "abc123" } }, { source: { filePath: "src/Button.tsx", line: 12 } }, () => {
      expect(screen.getByRole("link", { name: "View Button source" })).toHaveAttribute("href", "https://github.com/example/app/blob/abc123/src/Button.tsx#L12");
    }],
    ["a component new in this scan, on the sheet", { mode: "sheet", mark: { kind: "added" }, showChange: true, row: { ...row, usedIn: { "@example/web": counts(30), "@example/admin": counts(10) } } }, { props: { kept: true, uses: 40, top: [variant], declared: null }, history: [{ t: "2026-11-13T00:00:00.000Z", value: 40 }] }, () => {
      expect(screen.getByRole("heading", { name: "Uses" })).toBeInTheDocument();
      expect(paragraph("40 uses in this scan")).toBeInTheDocument();
      expectOneDotAtTheEnd("Uses of Button: 40 on 13 Nov.", "13 Nov");
      expect(paragraph("First seen in this scan.")).toBeInTheDocument();
      expect(screen.queryByRole("link", { name: "Fill in past scans" })).toBeNull();
      expect(screen.getByRole("heading", { name: "Top props" })).toBeInTheDocument();
      expect(screen.getByRole("heading", { name: "Top packages" })).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: "Next component" })).toBeNull();
    }],
    ["a component in a one-package scan", {}, {}, () => expect(screen.queryByText("Top packages")).toBeNull()],
    ["a component used in four packages", { row: { ...row, usedIn: { "@example/web": counts(30), "@example/admin": counts(8), "@example/docs": counts(1), "@example/lab": counts(1) } } }, {}, () => {
      expect(screen.getByRole("heading", { name: "Top packages · 3 of 4" })).toBeInTheDocument();
      expect(screen.getByRole("link", { name: "@example/web" })).toHaveAttribute("href", "/repos/r1/components/c1?area=@example/web");
      expect(screen.queryByRole("link", { name: "@example/lab" })).toBeNull();
    }],
    ["a component with twelve unused props, four named and a button for the rest", {}, { props: { kept: true, uses: 40, top: [variant], declared: verdicts(names(12)) } }, () => {
      const section = screen.getByRole("region", { name: "Unused props" });
      expect(within(section).getAllByRole("listitem").map(li => li.textContent)).toEqual(["prop01", "prop02", "prop03", "prop04", "Show 8 more"]);
      expect(within(section).queryByRole("link")).toBeNull();
      expect(screen.queryByRole("region", { name: /^Possibly unused props/ })).toBeNull();
      expect(screen.getByRole("heading", { name: "Top props" })).toBeInTheDocument();
    }],
    ["a component with five unused props, all named rather than hide one", {}, { props: { kept: true, uses: 40, top: [], declared: verdicts(names(5)) } }, () => {
      expect(within(screen.getByRole("region", { name: "Unused props" })).getAllByRole("listitem")).toHaveLength(5);
      expect(screen.queryByRole("heading", { name: "Top props" })).toBeNull();
    }],
    ["a component with unused and possibly unused props, in a section each, their names plain rather than chips", {}, { props: { kept: true, uses: 40, top: [variant], declared: verdicts(["iconOnly", "loading"], ["label", "width", "tone"]) } }, () => {
      expect(within(screen.getByRole("region", { name: "Unused props" })).getAllByRole("listitem").map(li => li.textContent)).toEqual(["iconOnly", "loading"]);
      expect(screen.getByRole("region", { name: "Unused props" }).querySelector(".border")).toBeNull();
      expect(within(screen.getByRole("region", { name: "Possibly unused props" })).getAllByRole("listitem").map(li => li.textContent)).toEqual(["label", "width", "tone"]);
    }],
    ["a component with only possibly unused props, without an empty Unused props section", {}, { props: { kept: true, uses: 40, top: [], declared: verdicts([], ["label"]) } }, () => {
      expect(screen.getByRole("region", { name: "Possibly unused props" })).toBeInTheDocument();
      expect(screen.queryByRole("region", { name: /^Unused props/ })).toBeNull();
    }],
    ["a component whose declared props are all passed or defaulted", {}, { props: { kept: true, uses: 40, top: [variant], declared: verdicts([]) } }, () => {
      expect(screen.queryByRole("heading", { name: /unused props/i })).toBeNull();
    }],
    ["an older scan, whose prop values aren't kept, with a note in place of the props", {}, { props: { kept: false } }, () => {
      expect(screen.queryByRole("heading", { name: "Top props" })).toBeNull();
      expect(screen.getByText("Top props are kept for the latest scan only.")).toBeInTheDocument();
    }],
    ["a component the latest scan doesn't have", { linked: false }, {}, () => {
      expect(screen.queryByRole("link", { name: /Open usage/ })).toBeNull();
      expect(screen.getByText("Not in the latest scan, so it has no usage page.")).toBeInTheDocument();
    }],
  ])("shows %s", (_title, over, given, check) => {
    panel(over, given);
    check();
  });

  it.each<[ComponentProps<typeof ComponentDetailsPanel>["mode"], boolean]>([["sheet", true], ["column", false]])(
    "in the %s, says the row's change after its uses story's summary and repeats its uses and files: %s",
    (mode, repeated) => {
      panel({ mode, mark: { kind: "changed", delta: -3 }, showChange: true }, { history: [{ t: "2026-10-30T00:00:00.000Z", value: 43 }, { t: "2026-11-13T00:00:00.000Z", value: 40 }] });
      expect(paragraph("43 to 40 uses since 30 Oct · −3 since previous scan")).toBeInTheDocument();
      expect(screen.queryByText((_, el) => el?.tagName === "SPAN" && el.textContent === "40 uses") !== null).toBe(repeated);
    },
  );

  it("names the heading in plain text, not a link, breaking it only between words, and the package and path only after slashes", () => {
    panel({ row: { ...row, displayName: "HTMLDataTable", packageName: "@example/ui", disambiguator: "src/components/data-table.tsx" } });
    const breaks = (el: Node): string =>
      [...el.childNodes].map((n) => (n.nodeName === "WBR" ? "|" : n.nodeType === Node.TEXT_NODE ? (n.textContent ?? "") : breaks(n))).join("");
    expect(breaks(screen.getByRole("heading", { level: 2, name: "HTMLDataTable" }))).toBe("HTML|Data|Table");
    expect(screen.queryByRole("link", { name: "HTMLDataTable" })).toBeNull();
    expect(breaks(screen.getByText((_, el) => el?.textContent === "@example/ui"))).toBe("@example/|ui");
    expect(breaks(screen.getByText((_, el) => el?.textContent === "src/components/data-table.tsx"))).toBe("src/|components/|data-table.tsx");
  });

  it("shows a verdict list's hidden props on request, and hides them again", () => {
    panel({}, { props: { kept: true, uses: 40, top: [], declared: verdicts(names(12)) } });
    const more = screen.getByRole("button", { name: "Show 8 more" });
    expect(more).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(more);
    expect(within(screen.getByRole("region", { name: "Unused props" })).getAllByRole("listitem").map(li => li.textContent)).toEqual([...names(12), "Show fewer"]);
    fireEvent.click(screen.getByRole("button", { name: "Show fewer" }));
    expect(within(screen.getByRole("region", { name: "Unused props" })).getAllByRole("listitem")).toHaveLength(5);
  });

  it("closes a verdict list's hidden props when the panel moves to another component", () => {
    const declared = verdicts(names(12));
    const { rerender } = panel({}, { props: { kept: true, uses: 40, top: [], declared } });
    fireEvent.click(screen.getByRole("button", { name: "Show 8 more" }));
    rerender(
      <ComponentDetailsPanel
        repoId="r1" row={{ ...row, componentId: "c2" }} linked usedIn={null} mark={undefined} showChange={false}
        facts={{ state: "ready", facts: { ...loaded, props: { kept: true, uses: 40, top: [], declared } } }} previousUsesStory={false}
        entry={null} olderScanAt={null} otherRepos={null} source={null} mode="column" onClose={() => {}}
      />,
    );
    expect(screen.getByRole("button", { name: "Show 8 more" })).toBeInTheDocument();
  });

  it("lists each Top prop as its name and its values, with no bar or uses count", () => {
    panel({}, { props: { kept: true, uses: 40, top: [variant], declared: null } });
    const section = screen.getByRole("region", { name: "Top props" });
    expect(within(section).getAllByRole("listitem").map(li => li.textContent)).toEqual(["variantprimary20Expression10"]);
    expect(section.querySelector("[aria-hidden]")).toBeNull();
    expect(within(section).queryByText("uses")).toBeNull();
  });

  it("marks a default (default) and links it to its row in usage", () => {
    const size = { name: "size", set: 12, values: [{ kind: "default" as const, label: "md", count: 28, literal: true as const }, { kind: "value" as const, label: "sm", count: 7 }] };
    const icon = { name: "icon", set: 2, values: [{ kind: "default" as const, label: "defaultIcon", count: 6 }] };
    panel({}, { props: { kept: true, uses: 40, top: [size, icon], declared: null } });
    const links = within(screen.getByRole("region", { name: "Top props" })).getAllByRole("link");
    expect(links.map(link => [link.textContent, link.getAttribute("aria-label"), link.getAttribute("href")])).toEqual([
      ["md(default)28", "md (default), 28 uses, size", "/repos/r1/components/c1?sel=size~default~"],
      ["sm7", "sm, 7 uses, size", "/repos/r1/components/c1?sel=size~value~sm"],
      ["{defaultIcon}(default)6", "defaultIcon (default), 6 uses, icon", "/repos/r1/components/c1?sel=icon~default~"],
    ]);
  });

  it("names an unlinked value by what it shows, with no label on the chip", () => {
    panel({ linked: false }, { props: { kept: true, uses: 40, top: [variant], declared: null } });
    const chips = within(screen.getByRole("region", { name: "Top props" })).getAllByText((_, el) => el?.tagName === "SPAN" && el.className.includes("rounded-md"));
    expect(chips.map(chip => [chip.textContent, chip.getAttribute("aria-label")])).toEqual([["primary20 uses", null], ["Expression10 uses", null]]);
  });

  it.each<[string, Partial<DeclaredVerdictLists["why"]>, string | null]>([
    ["to its Unknown uses when the component has uses Scout can't fully see", { unseenUses: 3 }, "/repos/r1/components/c1?sel=label~unseen~"],
    ["to nothing when Scout sees every use in full", { packageComponentId: "pkg" }, null],
  ])("links a possibly unused prop %s, and leaves an unused one plain", (_title, why, href) => {
    panel({}, { props: { kept: true, uses: 40, top: [], declared: verdicts(["tone"], ["label"], why) } });
    expect([screen.queryByRole("link", { name: /^label/ })?.getAttribute("href") ?? null, screen.queryByRole("link", { name: /^tone/ })]).toEqual([href, null]);
  });

  it.each<[string, Partial<DeclaredVerdictLists["why"]>, string[]]>([
    ["uses Scout can't fully see", { unseenUses: 3 }, ["3 uses spread props or come through a call or wrapper that can add props."]],
    ["a package component whose uses might set them", { packageComponentId: "pkg" }, ["Uses of @example/ui's Button might set them."]],
    ["defaults Scout couldn't read", { unreadDefaults: true }, ["Scout couldn't read their defaults."]],
    ["every reason that applies", { unseenUses: 1, unreadDefaults: true }, ["1 use spreads props or comes through a call or wrapper that can add props.", "Scout couldn't read their defaults."]],
  ])("says why props might be unused: %s", (_title, why, lines) => {
    panel({}, { props: { kept: true, uses: 40, top: [], declared: verdicts([], ["label"], why) } });
    fireEvent.click(screen.getByRole("button", { name: "Why these props might be unused" }));
    expect([...(document.querySelector('[data-slot="popover-content"]')?.querySelectorAll("p") ?? [])].map(p => p.textContent)).toEqual(lines);
  });

  it("links the package component from the note on why props might be unused", () => {
    panel({}, { props: { kept: true, uses: 40, top: [], declared: verdicts([], ["label"], { packageComponentId: "pkg" }) } });
    fireEvent.click(screen.getByRole("button", { name: "Why these props might be unused" }));
    expect(screen.getByRole("link", { name: "@example/ui's Button" })).toHaveAttribute("href", "/repos/r1/components/pkg");
  });

  it("reaches the package component's link in the note with Tab, before the links after the note's button, and Escape closes the note back onto its button", async () => {
    panel({}, { props: { kept: true, uses: 40, top: [], declared: verdicts([], ["label"], { packageComponentId: "pkg", unseenUses: 2 }) } });
    const info = screen.getByRole("button", { name: "Why these props might be unused" });
    for (let i = 0; i < 40 && document.activeElement !== info; i++) tab();
    expect(document.activeElement).toBe(info);
    const link = await screen.findByRole("link", { name: "@example/ui's Button" });
    tab();
    expect(document.activeElement).toBe(link);
    fireEvent.keyDown(link, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("link", { name: "@example/ui's Button" })).toBeNull());
    await waitFor(() => expect(document.activeElement).toBe(info));
  });

  it("shows a linked possibly unused prop as its name alone, naming the link by its Unknown uses", () => {
    panel({}, { props: { kept: true, uses: 40, top: [], declared: verdicts([], ["label"], { unseenUses: 3 }) } });
    expect(screen.getByRole("link", { name: "label Unknown, 3 uses" }).textContent).toBe("label");
  });

  it("links each prop value to usage filtered to it, Expression included, and leaves the prop name plain", () => {
    panel({}, { props: { kept: true, uses: 40, top: [variant], declared: null } });
    expect(screen.getByRole("link", { name: "primary, 20 uses, variant" })).toHaveAttribute("href", "/repos/r1/components/c1?sel=variant~value~primary");
    expect(screen.getByRole("link", { name: "Expression, 10 uses, variant" })).toHaveAttribute("href", "/repos/r1/components/c1?sel=variant~dynamic~");
    expect(screen.queryByRole("link", { name: "variant" })).toBeNull();
  });

  it.each<[string, Partial<ComponentRow>, string[]]>([
    ["an installed component's package and version", {}, ["@example/ui", "1.0.0"]],
    ["a repo component's package and, when rows share its name, its path", { scope: "local", version: null, disambiguator: "src/button.tsx" }, ["@example/ui", "src/button.tsx"]],
    ["the type of a component with no package", { kind: "tag", packageName: null, version: null }, ["Undefined element"]],
  ])("says under the name %s", (_title, over, parts) => {
    panel({ row: { ...row, ...over } });
    expect(origin()).toEqual(parts);
  });

  it("says where else the component is used only when other repos have it", () => {
    const { unmount } = panel({ otherRepos: 2 });
    expect(facts()).toEqual([["Also used in", "2 other repos"]]);
    expect(screen.getByRole("link", { name: "2 other repos" })).toHaveAttribute("href", "/packages/%40example%2Fui?open=c1");
    unmount();
    const older = panel({ otherRepos: 2, olderScanAt: "2026-05-01T00:00:00Z" });
    expect(screen.getByRole("link", { name: "2 other repos" })).toHaveAttribute("href", "/components/c1");
    older.unmount();
    panel();
    expect(facts()).toEqual([]);
  });

  it("steps to the next component, and can't step before the first", () => {
    const onNext = vi.fn();
    panel({ onNext });
    expect(screen.getByRole("button", { name: "Previous component" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Next component" }));
    expect(onNext).toHaveBeenCalledTimes(1);
  });

  it("tells a replaced component's migration as its chart reads it, with the change since the chart's first day, opens that chart, and says the row's change on its own line", () => {
    panel({ entry: entry("g-button"), mark: { kind: "changed", delta: -3 }, showChange: true });
    expect(screen.getByText("−3 since previous scan")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Migration" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Open chart" })).toBeInTheDocument();
    expect(paragraph("10.8% migrated", "370 left", "28 fewer since 13 Aug")).toBeInTheDocument();
    expect(screen.getAllByRole("listitem").map((item) => item.textContent)).toEqual(["Button@acme/old370", "Button@acme/new45"]);
    expect(screen.getByRole("img")).toHaveAccessibleName("Button · @acme/old: 398 on 13 Aug, 370 on 13 Nov. Button · @acme/new: 0 on 13 Aug, 45 on 13 Nov.");
    expect(screen.queryByRole("button", { name: "How this is counted" })).toBeNull();
  });

  it("draws a migration's first four old parts and its replacement, and says how many more lines it leaves out", () => {
    const migration = entry("g-button");
    if (!migration) throw new Error("expected a migration");
    const [old, replacement] = migration.series;
    if (!old || !replacement) throw new Error("expected two series");
    const parts = Array.from({ length: 7 }, (_, i) => ({ ...old, cohortKey: `record:p${i}`, label: `Part${i} · @acme/old` }));
    panel({ entry: { ...migration, series: [...parts, replacement] } });
    expect(screen.getAllByRole("listitem").map((item) => item.textContent)).toEqual(["Part0@acme/old370", "Part1@acme/old370", "Part2@acme/old370", "Part3@acme/old370", "Button@acme/new45", "3 more lines"]);
    expect(screen.getByRole("img").getAttribute("aria-label")?.split(". ")).toHaveLength(5);
  });

  it("names a record that covers a whole package behind an info button, which a press opens, a second press keeps open and Esc closes", async () => {
    panel({ row: { ...row, displayName: "Card" }, entry: entry("g-old") });
    expect(screen.getByRole("heading", { name: "Retirement" })).toBeInTheDocument();
    expect(paragraph("420 left", "28 fewer since 13 Aug")).toBeInTheDocument();
    const info = screen.getByRole("button", { name: "How this is counted" });
    expect(screen.queryByText("Counts the whole", { exact: false })).toBeNull();
    fireEvent.click(info);
    expect(await screen.findByRole("tooltip")).toHaveTextContent("Counts the whole @acme/old package.");
    fireEvent.click(info);
    expect(info).toHaveAttribute("aria-expanded", "true");
    fireEvent.keyDown(info, { key: "Escape" });
    await act(async () => {});
    expect(info).toHaveAttribute("aria-expanded", "false");
  });

  it("draws a migration on the repo's first scan as its two first points, with the same note and link as a uses story", () => {
    panel({ entry: entry("g-button"), olderScanAt: scans[0]?.meta.committedAt ?? null });
    expect(screen.getByRole("heading", { name: "Migration" })).toBeInTheDocument();
    expect(screen.getByRole("img").getAttribute("aria-label")).toMatch(/^Button · @acme\/old: \d+, Button · @acme\/new: \d+ on /);
    expect(paragraph("This is the repo's first scan. Fill in past scans to see a trend.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Fill in past scans" })).toHaveAttribute("href", "https://scoutui.dev/docs/guides/fill-in-a-repos-history");
    expect(screen.queryByText(/no history yet/)).toBeNull();
  });

  it("ends a migration at an older scan, with that scan's counts and without the latest scan's summary", () => {
    panel({ entry: entry("g-button"), olderScanAt: scans[11]?.meta.committedAt ?? null });
    expect(screen.getAllByRole("listitem").map((item) => item.textContent)).toEqual(["Button@acme/old378", "Button@acme/new33"]);
    expect(screen.queryByText(/migrated/)).toBeNull();
  });

  it("tells an ungoverned component's uses in this repo, with no chart to open, and no change since the previous scan anywhere", () => {
    panel({ showChange: true }, { history: [["2026-07-01", 30], ["2026-08-01", 32], ["2026-09-01", 35], ["2026-11-13", 40]].map(([d, value]) => ({ t: `${d}T00:00:00.000Z`, value: Number(value) })) });
    expect(screen.getByRole("heading", { name: "Uses" })).toBeInTheDocument();
    expect(paragraph("32 to 40 uses since 13 Aug")).toBeInTheDocument();
    expect(screen.queryByText(/since previous scan/)).toBeNull();
    expect(screen.getByRole("img")).toHaveAccessibleName("Uses of Button: 32 on 13 Aug, 40 on 13 Nov.");
    expect(screen.queryByRole("link", { name: "Open chart" })).toBeNull();
    expect(screen.queryByRole("button", { name: "How this is counted" })).toBeNull();
  });

  it("starts a repo's first scan's story at its one point, saying one use, with a link to fill in past scans", () => {
    panel({ row: { ...row, occurrenceCount: 1 } }, { history: [{ t: "2026-11-13T00:00:00.000Z", value: 1 }] });
    expect(screen.getByRole("heading", { name: "Uses" })).toBeInTheDocument();
    expect(paragraph("1 use in this scan")).toBeInTheDocument();
    expectOneDotAtTheEnd("Uses of Button: 1 on 13 Nov.", "13 Nov");
    expect(paragraph("This is the repo's first scan. Fill in past scans to see a trend.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Fill in past scans" })).toHaveAttribute("href", "https://scoutui.dev/docs/guides/fill-in-a-repos-history");
  });

  it("says the change since the chart's first day when the history is shorter than 3 months, not \"in 3 months\"", () => {
    panel({}, { history: [{ t: "2026-11-03T00:00:00.000Z", value: 38 }, { t: "2026-11-13T00:00:00.000Z", value: 40 }] });
    expect(screen.getByRole("heading", { name: "Uses" })).toBeInTheDocument();
    expect(paragraph("38 to 40 uses since 3 Nov")).toBeInTheDocument();
    expect(screen.getByRole("img")).toHaveAccessibleName("Uses of Button: 38 on 3 Nov, 40 on 13 Nov.");
    expect(screen.queryByText(/3 months/)).toBeNull();
  });

  it("puts the year on the chart's days when they fall in different years", () => {
    panel({}, { history: [{ t: "2025-11-13T00:00:00.000Z", value: 30 }, { t: "2026-11-13T00:00:00.000Z", value: 40 }] });
    expect(paragraph("30 to 40 uses since 13 Nov 2025")).toBeInTheDocument();
    expect(screen.getByRole("img")).toHaveAccessibleName("Uses of Button: 30 on 13 Nov 2025, 40 on 13 Nov 2026.");
    expect(screen.getByText("13 Nov 2026")).toBeInTheDocument();
  });

  it("says the story counts the whole repo while a Used in package is picked, when its info button gets keyboard focus", async () => {
    panel({ usedIn: "@example/web" }, { history: [{ t: "2026-10-01T00:00:00.000Z", value: 3 }, { t: "2026-11-01T00:00:00.000Z", value: 4 }] });
    act(() => screen.getByRole("button", { name: "How this is counted" }).focus());
    expect(await screen.findByRole("tooltip")).toHaveTextContent("Counts the whole repo, not just @example/web.");
  });

  it("fades the last one-point story without its note while the next component's facts load", () => {
    panel({ facts: { state: "loading", previous: { state: "ready", facts: { ...loaded, history: [{ t: "2026-11-13T00:00:00.000Z", value: 9 }] } }, previousId: "c0", slow: false }, previousUsesStory: true });
    expect(paragraph("9 uses in this scan").closest('[aria-busy="true"]')).toHaveClass("opacity-60");
    expect(screen.queryByText(/first scan/)).toBeNull();
  });

  it("holds the props' place while they load, and says when they couldn't", () => {
    const { unmount } = panel({ facts: { state: "loading", previous: null, previousId: null, slow: false } });
    expect(screen.queryByText("Top props")).toBeNull();
    expect(screen.getByRole("link", { name: /Open usage/ })).toBeInTheDocument();
    unmount();
    panel({ facts: { state: "error" } });
    expect(screen.getByText("Couldn't load some details.")).toBeInTheDocument();
  });
});
