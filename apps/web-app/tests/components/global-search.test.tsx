// @vitest-environment jsdom
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ComponentSummary, PackageSummary, RepoSummary } from "@scoutui/web-shared";

const push = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }), usePathname: () => window.location.pathname }));

import { GlobalSearch } from "@/components/nav/global-search";
import { RememberPage } from "@/components/nav/remember-page";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Drawer, DrawerContent } from "@/components/ui/drawer";
import { Popover, PopoverContent } from "@/components/ui/popover";
import type { SavedLists } from "@/lib/identity-search";
import type { RecentPage } from "@/lib/recent-pages";
import { useSlashKey } from "@/lib/slash-key";

const component = (displayName: string, totalOccurrences: number, over: Partial<ComponentSummary> = {}): ComponentSummary => ({
  componentId: `@example/ui:${displayName}`, kind: "react", displayName, packageName: "@example/ui", scope: "external", disambiguator: null,
  totalOccurrences, repoCount: 2, repoId: null, deprecated: false, usage: "direct", ...over,
});
const packages: PackageSummary[] = [
  { packageName: "@example/buttons", consumerCount: 1, componentCount: 6, totalOccurrences: 9, deprecatedCount: 0, distinctVersionCount: 1, versionRange: null },
  { packageName: "@example/button-legacy", consumerCount: 2, componentCount: 3, totalOccurrences: 4, deprecatedCount: 2, distinctVersionCount: 1, versionRange: null },
];
const repos: RepoSummary[] = [
  {
    repoId: "acme/button-playground", gitRemote: null, branch: null, commit: "c", committedAt: "2026-12-01T00:00:00.000Z",
    arrivedAt: new Date(Date.now() - 2 * 86_400_000).toISOString(), scanCount: 1, componentCount: 0, externalComponentCount: 0,
    localComponentCount: 0, packageCount: 0, deprecatedCount: 0, totalOccurrences: 0, frameworkCounts: [], delta: null,
  },
];
const components = [
  component("Button", 1204),
  component("ButtonOld", 318, { deprecated: true }),
  component("ButtonLocal", 14, { componentId: "acme/admin:src/ButtonLocal.tsx", packageName: "acme/admin", scope: "local", repoId: "acme/admin", repoCount: 1 }),
  component("ButtonGroup", 12), component("ButtonBar", 11), component("ButtonRow", 10),
];

const saved: SavedLists = {
  records: [
    { id: "r1", name: "ButtonOld", packageName: "@example/ui", replacement: { name: "Button", packageName: "@example/next" }, trackingId: "migration:r1" },
    { id: "r2", name: "ButtonLegacy", packageName: "@example/ui", replacement: { name: "Button", packageName: "@example/next" }, trackingId: "migration:r1" },
    { id: "r3", name: "@example/button-legacy", packageName: null, replacement: null, trackingId: null },
  ],
  charts: [{ id: "c1", name: "Button uptake", chartType: "stacked-share" }, { id: "c2", name: "Icons", chartType: "trend" }],
};

/** What each list answers, or a promise of it. */
let answers: Record<string, unknown>;
const unready = () => Response.json({ state: "preparing", scans: [], retryable: true }, { status: 503 });
const fetchMock = vi.fn(async (url: string) => {
  const answer = await answers[url];
  return answer instanceof Response ? answer : Response.json(answer);
});
/** How many times each list was fetched. */
const fetches = () => Object.keys(answers).map((url) => fetchMock.mock.calls.filter(([fetched]) => fetched === url).length);
const openTab = vi.fn();

const button = () => screen.getByRole("button", { name: "Search" });
const searchWindow = () => screen.queryByRole("dialog", { name: "Search" });
const field = () => screen.findByRole("combobox", { name: "Search" });

/** Opens search with its button, waits for focus to reach the field and types `query`. */
async function search(query: string) {
  fireEvent.click(button());
  const input = await field();
  await waitFor(() => expect(input).toHaveFocus());
  fireEvent.change(input, { target: { value: query } });
}

/** Presses Esc in the field and waits for search to close. */
async function pressEsc() {
  fireEvent.keyDown(await field(), { key: "Escape" });
  await waitFor(() => expect(searchWindow()).toBeNull());
}
/** A promise, and what settles it. */
function later<T>() {
  let arrive = (_: T) => {};
  const promise = new Promise<T>((resolve) => { arrive = resolve; });
  return { promise, arrive };
}
/** Waits until every list that has arrived has been read. */
const settled = () => act(() => new Promise((resolve) => setTimeout(resolve, 20)));
/** Every row's text. */
const rowTexts = () => screen.queryAllByRole("option").map((row) => row.textContent);
/** Each group's heading, then each of its rows' text and the page it opens. */
const shown = () => screen.getAllByRole("group").map((group) => [
  document.getElementById(group.getAttribute("aria-labelledby") ?? "")?.textContent,
  ...within(group).getAllByRole("option").map((row) => `${row.textContent} > ${row.getAttribute("href")}`),
]);
/** The page the highlighted row opens. */
const highlighted = async () => document.getElementById((await field()).getAttribute("aria-activedescendant") ?? "")?.getAttribute("href");

function Page({ onSlash }: { onSlash: () => void }) {
  useSlashKey(onSlash);
  return null;
}

/** A record on the Migrations page, which takes focus once the page has rendered for a new hash. */
function RecordRow({ onArrive }: { onArrive: () => void }) {
  const [arrivals, setArrivals] = useState(0);
  const row = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const arrive = () => {
      onArrive();
      setArrivals((n) => n + 1);
    };
    window.addEventListener("hashchange", arrive);
    return () => window.removeEventListener("hashchange", arrive);
  }, [onArrive]);
  useEffect(() => {
    if (arrivals > 0) row.current?.focus();
  }, [arrivals]);
  return <button ref={row} type="button">Record</button>;
}

beforeEach(() => {
  answers = { "/api/components": components, "/api/packages": packages, "/api/repos": repos, "/api/search": saved };
  vi.stubGlobal("fetch", fetchMock);
  vi.stubGlobal("open", openTab);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.clearAllMocks();
  window.localStorage.clear();
  window.history.replaceState(null, "", "/");
});

describe("GlobalSearch", () => {
  it.each([["⌘K", { metaKey: true }], ["Ctrl+K", { ctrlKey: true }]])("opens with focus in its field on %s from a text field, stays open on a second press, and gives focus back on one Esc", async (_, modifier) => {
    render(<><GlobalSearch person="ana" canEdit /><input aria-label="Name" /></>);
    const name = screen.getByRole("textbox", { name: "Name" });
    name.focus();
    expect(fireEvent.keyDown(name, { key: "k", ...modifier })).toBe(false);
    const input = await field();
    await waitFor(() => expect(input).toHaveFocus());
    expect(fireEvent.keyDown(input, { key: "k", ...modifier })).toBe(false);
    expect(searchWindow()).toBeInTheDocument();
    await pressEsc();
    await waitFor(() => expect(name).toHaveFocus());
  });

  it.each([["butt", "1,204 uses · 2 repos"], ["zzz", "No matches for “zzz”"]])("closes on one Esc with %s typed, gives focus back to its button and starts empty the next time", async (query, shown) => {
    render(<GlobalSearch person="ana" canEdit />);
    await search(query);
    await screen.findByText(shown, { selector: "span, p" });
    await pressEsc();
    await waitFor(() => expect(button()).toHaveFocus());
    fireEvent.click(button());
    expect(await field()).toHaveValue("");
  });

  it("opens on / outside a text field, unless the page claims the key", () => {
    const onSlash = vi.fn();
    const { rerender } = render(<><GlobalSearch person="ana" canEdit /><input aria-label="Name" /><Page onSlash={onSlash} /></>);
    fireEvent.keyDown(document.body, { key: "/" });
    expect([onSlash.mock.calls.length, searchWindow()]).toEqual([1, null]);

    rerender(<><GlobalSearch person="ana" canEdit /><input aria-label="Name" /></>);
    fireEvent.keyDown(screen.getByRole("textbox", { name: "Name" }), { key: "/" });
    expect(searchWindow()).toBeNull();
    fireEvent.keyDown(document.body, { key: "/" });
    expect(searchWindow()).toBeInTheDocument();
    expect(onSlash).toHaveBeenCalledOnce();
  });

  it.each<[string, ReactNode]>([
    ["dialog", <Dialog key="dialog" open><DialogContent aria-label="New record" /></Dialog>],
    ["drawer", <Drawer key="drawer" open><DrawerContent aria-label="Details" /></Drawer>],
  ])("leaves its keys alone while a %s is open, but not while a popover is", async (_, modal) => {
    const { rerender } = render(<><GlobalSearch person="ana" canEdit />{modal}</>);
    expect([fireEvent.keyDown(document.body, { key: "k", ctrlKey: true }), fireEvent.keyDown(document.body, { key: "/" })]).toEqual([true, true]);
    expect(searchWindow()).toBeNull();

    rerender(<><GlobalSearch person="ana" canEdit /><Popover open><PopoverContent aria-label="Filters" /></Popover></>);
    await screen.findByRole("dialog", { name: "Filters" });
    fireEvent.keyDown(document.body, { key: "k", ctrlKey: true });
    expect(searchWindow()).toBeInTheDocument();
  });

  it("lists up to 5 rows of each kind that matches, with how many match, and reads the count out", async () => {
    render(<GlobalSearch person="ana" canEdit />);
    await search("butt");
    await screen.findByRole("group", { name: "Charts 1" });
    expect(shown()).toEqual([
      [
        "Components 6",
        "Button@example/ui1,204 uses · 2 repos > /packages/%40example%2Fui?open=@example/ui:Button",
        "ButtonOldDeprecated@example/ui318 uses · 2 repos > /packages/%40example%2Fui?open=@example/ui:ButtonOld",
        "ButtonLocalLocal · acme/admin14 uses · 1 repo > /repos/acme%2Fadmin/components/acme%2Fadmin%3Asrc%2FButtonLocal.tsx",
        "ButtonGroup@example/ui12 uses · 2 repos > /packages/%40example%2Fui?open=@example/ui:ButtonGroup",
        "ButtonBar@example/ui11 uses · 2 repos > /packages/%40example%2Fui?open=@example/ui:ButtonBar",
        "See all 6 components > /search?q=butt&type=components",
      ],
      [
        "Packages 2",
        "@example/buttons6 components · 1 repo > /packages/%40example%2Fbuttons",
        "@example/button-legacy3 components · 2 deprecated · 2 repos > /packages/%40example%2Fbutton-legacy",
      ],
      ["Repos 1", "acme/button-playgroundScanned 2d ago > /repos/acme%2Fbutton-playground"],
      [
        "Migrations 3",
        "ButtonLegacy · @example/uiReplaced by Button · @example/next > /charts/migration%3Ar1",
        "ButtonOld · @example/uiReplaced by Button · @example/next > /charts/migration%3Ar1",
        "@example/button-legacyRetired > /migrations#record-r3",
      ],
      ["Charts 1", "Button uptakeStacked > /charts/c1"],
    ]);
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("13 results"));
    fireEvent.change(await field(), { target: { value: "legacy" } });
    expect(shown().at(-1)).toEqual([
      "Migrations 2",
      "@example/button-legacyRetired > /migrations#record-r3",
      "ButtonLegacy · @example/uiReplaced by Button · @example/next > /charts/migration%3Ar1",
    ]);
  });

  it("offers all of a package group's matches only when it shows fewer than it has", async () => {
    answers["/api/packages"] = Array.from({ length: 7 }, (_, i) => ({ ...packages[0], packageName: `@example/kit-${i}` }));
    render(<GlobalSearch person="ana" canEdit />);
    await search("kit");
    await screen.findByRole("group", { name: "Packages 7" });
    expect(shown()[0]?.at(-1)).toBe("See all 7 packages > /search?q=kit&type=packages");
    fireEvent.change(await field(), { target: { value: "kit-1" } });
    expect(rowTexts()).not.toContain("See all 1 packages");
    expect(rowTexts().join()).not.toMatch(/See all/);
  });

  it("says which written name it found a component by", async () => {
    answers["/api/components"] = [component("Item", 4, { writtenNames: ["Menu.Item"] }), component("MenuBar", 2)];
    render(<GlobalSearch person="ana" canEdit />);
    await search("menu");
    await screen.findByRole("group", { name: "Components 2" });
    expect(shown()[0]?.slice(1).map((row) => row?.split("@")[0])).toEqual(["MenuBar", "Itemwritten as Menu.Item"]);
  });

  it("opens the first row on Enter and closes, with the arrow keys moving to the others", async () => {
    render(<GlobalSearch person="ana" canEdit />);
    await search("butt");
    await screen.findByRole("group", { name: "Repos 1" });
    expect(await highlighted()).toBe("/packages/%40example%2Fui?open=@example/ui:Button");
    fireEvent.keyDown(await field(), { key: "ArrowDown" });
    expect(await highlighted()).toBe("/packages/%40example%2Fui?open=@example/ui:ButtonOld");
    fireEvent.keyDown(await field(), { key: "ArrowUp" });
    fireEvent.keyDown(await field(), { key: "Enter" });
    expect(push).toHaveBeenCalledExactlyOnceWith("/packages/%40example%2Fui?open=@example/ui:Button");
    await waitFor(() => expect(searchWindow()).toBeNull());
  });

  it("leaves focus where the page it opens puts it", async () => {
    render(<><GlobalSearch person="ana" canEdit /><input aria-label="Reason" /></>);
    const reason = screen.getByRole("textbox", { name: "Reason" });
    push.mockImplementationOnce(() => reason.focus());
    fireEvent.click(button());
    await screen.findByRole("group", { name: "Actions" });
    fireEvent.keyDown(await field(), { key: "Enter" });
    await waitFor(() => expect(searchWindow()).toBeNull());
    await new Promise((resolve) => setTimeout(resolve));
    expect([push.mock.calls, document.activeElement]).toEqual([[["/migrations?add=record"]], reason]);
  });

  it.each([["⌘", { metaKey: true }], ["Ctrl", { ctrlKey: true }]])("opens a row in a new tab on %s+Enter and leaves a click with it to the browser", async (_, modifier) => {
    render(<GlobalSearch person="ana" canEdit />);
    await search("butt");
    const row = within(await screen.findByRole("group", { name: "Repos 1" })).getByRole("option");
    fireEvent.keyDown(await field(), { key: "Enter", ...modifier });
    expect(openTab).toHaveBeenCalledExactlyOnceWith("/packages/%40example%2Fui?open=@example/ui:Button", "_blank", "noopener");

    let left = false;
    document.addEventListener("click", (e) => {
      left = !e.defaultPrevented;
      e.preventDefault();
    }, { once: true });
    fireEvent.click(row, modifier);
    expect([left, push.mock.calls.length]).toEqual([true, 0]);
    expect(await field()).toHaveFocus();
  });

  it("offers Add migration record and New chart before anything is typed, to people who can edit", async () => {
    const { unmount } = render(<GlobalSearch person="ana" canEdit />);
    fireEvent.click(button());
    const actions = within(await screen.findByRole("group", { name: "Actions" })).getAllByRole("option");
    expect(actions.map((row) => [row.textContent, row.getAttribute("href")])).toEqual([["Add migration record", "/migrations?add=record"], ["New chart", "/charts/new"]]);
    unmount();

    render(<GlobalSearch person="ana" canEdit={false} />);
    fireEvent.click(button());
    await field();
    expect(screen.queryByRole("listbox")).toBeNull();
  });

  it("says nothing matches, with focus still in the field", async () => {
    render(<GlobalSearch person="ana" canEdit />);
    await search("zzz");
    expect(await screen.findByText("No matches for “zzz”", { selector: "p" })).toBeInTheDocument();
    expect([screen.queryByRole("listbox"), document.activeElement]).toEqual([null, await field()]);
  });

  it("says why it can't search while scan data is prepared, fetches again on the next open, and keeps what it gets", async () => {
    answers["/api/components"] = unready();
    render(<GlobalSearch person="ana" canEdit />);
    await search("butt");
    expect(await screen.findByText("Preparing scan data", { selector: "p" })).toBeInTheDocument();
    await pressEsc();

    answers["/api/components"] = components;
    await search("butt");
    expect(await screen.findByRole("group", { name: "Components 6" })).toBeInTheDocument();
    expect(fetches()).toEqual([2, 2, 2, 2]);
    await pressEsc();
    await search("butt");
    expect(await screen.findByRole("group", { name: "Components 6" })).toBeInTheDocument();
    expect(fetches()).toEqual([2, 2, 2, 3]);
  });

  it("fetches records and charts on every open, searches the last ones until the new ones arrive, and keeps them when a fetch fails or an earlier one arrives late", async () => {
    const withCharts = (...names: string[]): SavedLists => ({ records: [], charts: names.map((name) => ({ id: name, name, chartType: "bars" })) });
    const late = later<SavedLists>();
    const next = later<SavedLists>();
    render(<GlobalSearch person="ana" canEdit />);
    for (const answer of [saved, late.promise, next.promise]) {
      answers["/api/search"] = answer;
      await search("uptake");
      await waitFor(() => expect(rowTexts()).toEqual(["Button uptakeStacked"]));
      if (answer !== next.promise) await pressEsc();
    }
    next.arrive(withCharts("Icon uptake"));
    await waitFor(() => expect(rowTexts()).toEqual(["Icon uptakeBars"]));
    late.arrive(withCharts("Old uptake"));
    await settled();
    expect(rowTexts()).toEqual(["Icon uptakeBars"]);
    await pressEsc();

    answers["/api/search"] = new Response(null, { status: 500 });
    await search("uptake");
    await settled();
    expect([rowTexts(), screen.queryByText("Couldn't load search results.")]).toEqual([["Icon uptakeBars"], null]);
  });

  it("still lists what the scans hold when records and charts can't be loaded, and says so", async () => {
    answers["/api/search"] = new Response(null, { status: 500 });
    render(<GlobalSearch person="ana" canEdit />);
    await search("butt");
    expect(await screen.findByText("Couldn't load search results.", { selector: "p" })).toBeInTheDocument();
    expect(shown().map(([heading]) => heading)).toEqual(["Components 6", "Packages 2", "Repos 1"]);
  });

  it("shows a record with no page of its own on the Migrations page it's already on, once search has closed, each time it's picked, and leaves focus on it", async () => {
    window.history.replaceState(null, "", "/migrations");
    const arrived = vi.fn(() => window.location.hash);
    render(<><GlobalSearch person="ana" canEdit /><RecordRow onArrive={arrived} /></>);
    for (const times of [1, 2]) {
      await search("button-legacy");
      const row = await screen.findByRole("option", { name: /Retired$/ });
      const closing = later<void>();
      Object.assign(searchWindow() ?? {}, { getAnimations: () => [{ finished: closing.promise }] });
      fireEvent.click(row);
      await settled();
      expect(arrived).toHaveBeenCalledTimes(times - 1);
      closing.arrive();
      await waitFor(() => expect(arrived).toHaveBeenCalledTimes(times));
      expect(arrived).toHaveLastReturnedWith("#record-r3");
      await settled();
      expect(screen.getByRole("button", { name: "Record" })).toHaveFocus();
    }
    expect(push).not.toHaveBeenCalled();
  });

  describe("Recent", () => {
    const acrossRepos = { type: "component", id: "@example/ui:Button", name: "Button" } as const;
    const repo = { type: "repo", id: "acme/button-playground", name: "acme/button-playground" } as const;
    const migration = { type: "migration", id: "migration:r1", name: "2 components · @example/ui" } as const;
    const chart = { type: "chart", id: "c1", name: "Button uptake" } as const;
    /** Opens search with the pages in `opened` opened one after another before it. */
    async function openAfter(opened: RecentPage[], { person = "ana", canEdit = false } = {}) {
      const view = render(<GlobalSearch person={person} canEdit={canEdit} />);
      for (const page of opened) render(<RememberPage {...page} />);
      fireEvent.click(button());
      await field();
      return view;
    }

    it("lists the last 5 detail pages opened above Actions, newest first and once each, without the one it's on, before any list has loaded", async () => {
      for (const url of Object.keys(answers)) answers[url] = new Promise(() => {});
      window.history.replaceState(null, "", "/charts/migration%3Ar1");
      const inRepo = { ...acrossRepos, repoId: "acme/button-playground" };
      const { unmount } = await openAfter([
        { type: "package", id: "@example/icons", name: "@example/icons" }, acrossRepos, chart,
        { type: "package", id: "@example/buttons", name: "@example/buttons" }, inRepo, repo, chart, migration,
      ], { canEdit: true });
      expect(shown()).toEqual([
        [
          "Recent",
          "Button uptakeChart > /charts/c1",
          "acme/button-playgroundRepo > /repos/acme%2Fbutton-playground",
          "ButtonComponentacme/button-playground > /repos/acme%2Fbutton-playground/components/%40example%2Fui%3AButton",
          "@example/buttonsPackage > /packages/%40example%2Fbuttons",
          "ButtonComponent > /components/%40example%2Fui%3AButton",
        ],
        ["Actions", "Add migration record > /migrations?add=record", "New chart > /charts/new"],
      ]);
      unmount();

      window.history.replaceState(null, "", "/charts");
      await openAfter([]);
      expect(rowTexts()).toEqual([
        "2 components · @example/uiMigration", "Button uptakeChart", "acme/button-playgroundRepo",
        "ButtonComponentacme/button-playground", "@example/buttonsPackage",
      ]);
    });

    it("keeps the highlighted page highlighted as the lists arrive", async () => {
      const arriving = Object.keys(answers).map((url) => {
        const { promise, arrive } = later<unknown>();
        const answer = answers[url];
        answers[url] = promise;
        return () => arrive(answer);
      });
      await openAfter([chart, acrossRepos, repo], { canEdit: true });
      fireEvent.keyDown(await field(), { key: "ArrowDown" });
      fireEvent.keyDown(await field(), { key: "ArrowDown" });
      expect(await highlighted()).toBe("/charts/c1");
      for (const arrive of arriving) {
        arrive();
        await settled();
        expect(await highlighted()).toBe("/charts/c1");
      }
      fireEvent.keyDown(await field(), { key: "Enter" });
      expect(push).toHaveBeenCalledExactlyOnceWith("/charts/c1");
    });

    it("drops the pages the lists no longer have, and stops remembering them", async () => {
      const gone: RecentPage[] = [
        { type: "repo", id: "acme/gone", name: "acme/gone" }, { ...acrossRepos, repoId: "acme/gone" },
        { type: "package", id: "@example/gone", name: "@example/gone" }, { type: "component", id: "@example/ui:Gone", name: "Gone" },
      ];
      const { unmount } = await openAfter([...gone, migration]);
      await waitFor(() => expect(rowTexts()).toEqual(["2 components · @example/uiMigration"]));
      unmount();

      const next = await openAfter([
        { type: "chart", id: "c-private", name: "Secret rollout" }, { type: "migration", id: "migration:r-gone", name: "Gone" },
        { type: "migration", id: "migration:r3", name: "Changed" }, { type: "retirement", id: "retirement:r3", name: "@example/button-legacy" }, chart,
      ]);
      await waitFor(() => expect(rowTexts()).toEqual(["Button uptakeChart", "@example/button-legacyRetirement", "2 components · @example/uiMigration"]));
      next.unmount();

      for (const url of Object.keys(answers)) answers[url] = new Promise(() => {});
      await openAfter([]);
      expect(rowTexts()).toEqual(["Button uptakeChart", "@example/button-legacyRetirement", "2 components · @example/uiMigration"]);
    });

    it("keeps a chart created since the lists were last loaded, and every page when a list can't be loaded", async () => {
      await openAfter([repo]);
      await settled();
      await pressEsc();
      const next = later<SavedLists>();
      answers["/api/search"] = next.promise;
      const created = { type: "chart", id: "c-new", name: "New uptake" } as const;
      render(<RememberPage {...created} />);
      fireEvent.click(button());
      await field();
      expect(rowTexts()).toEqual(["New uptakeChart", "acme/button-playgroundRepo"]);
      next.arrive({ records: [], charts: [...saved.charts, { id: "c-new", name: "New uptake", chartType: "trend" }] });
      await settled();
      expect(rowTexts()).toEqual(["New uptakeChart", "acme/button-playgroundRepo"]);
      await pressEsc();

      answers["/api/search"] = new Response(null, { status: 500 });
      fireEvent.click(button());
      await field();
      await settled();
      expect(rowTexts()).toEqual(["New uptakeChart", "acme/button-playgroundRepo"]);
    });

    it("never shows one person's pages to the next, and forgets them", async () => {
      const secret = { ...chart, name: "Secret rollout" };
      const mine = await openAfter([secret]);
      expect(rowTexts()).toEqual(["Secret rolloutChart"]);
      mine.unmount();

      const theirs = await openAfter([repo], { person: "guest" });
      expect(rowTexts()).toEqual(["acme/button-playgroundRepo"]);
      theirs.unmount();

      await openAfter([]);
      expect(rowTexts()).toEqual([]);
    });

    it("neither lists nor adds to the pages of someone who signed in from another tab", async () => {
      render(<GlobalSearch person="ana" canEdit={false} />);
      const theirs = JSON.stringify({ person: "bo", pages: [{ ...chart, name: "Secret rollout" }] });
      window.localStorage.setItem("scout:recent-pages", theirs);
      render(<RememberPage {...repo} />);
      fireEvent.click(button());
      await field();
      expect([rowTexts(), window.localStorage.getItem("scout:recent-pages")]).toEqual([[], theirs]);
    });

    it.each([["not JSON", "{"], ["null", "null"], ["a page with no name", JSON.stringify({ person: "ana", pages: [{ type: "chart", id: "c1" }] })], ["a kind of page there isn't", JSON.stringify({ person: "ana", pages: [{ ...chart, type: "toString" }] })]])("lists nothing when what's stored is %s, then remembers the next page", async (_, value) => {
      window.localStorage.setItem("scout:recent-pages", value);
      const { unmount } = await openAfter([]);
      expect(rowTexts()).toEqual([]);
      unmount();
      await openAfter([chart]);
      expect(rowTexts()).toEqual(["Button uptakeChart"]);
    });

    it.each(["getItem", "setItem"] as const)("lists nothing, and still opens, when the browser refuses %s", async (method) => {
      vi.spyOn(Storage.prototype, method).mockImplementation(() => { throw new DOMException("Refused", "SecurityError"); });
      await openAfter([chart], { canEdit: true });
      expect(shown().map(([heading]) => heading)).toEqual(["Actions"]);
    });
  });
});
