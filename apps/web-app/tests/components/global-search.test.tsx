// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ComponentSummary, PackageSummary, RepoSummary } from "@scoutui/web-shared";

const push = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

import { GlobalSearch } from "@/components/nav/global-search";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Drawer, DrawerContent } from "@/components/ui/drawer";
import { Popover, PopoverContent } from "@/components/ui/popover";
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

const answer = (url: string) => Response.json(url === "/api/components" ? components : url === "/api/packages" ? packages : repos);
const fetchMock = vi.fn(async (url: string) => answer(url));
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
/** The page the highlighted row opens. */
const highlighted = async () => document.getElementById((await field()).getAttribute("aria-activedescendant") ?? "")?.getAttribute("href");

function Page({ onSlash }: { onSlash: () => void }) {
  useSlashKey(onSlash);
  return null;
}

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  vi.stubGlobal("open", openTab);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("GlobalSearch", () => {
  it.each([["⌘K", { metaKey: true }], ["Ctrl+K", { ctrlKey: true }]])("opens with focus in its field on %s from a text field, stays open on a second press, and gives focus back on one Esc", async (_, modifier) => {
    render(<><GlobalSearch canEdit /><input aria-label="Name" /></>);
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
    render(<GlobalSearch canEdit />);
    await search(query);
    await screen.findByText(shown, { selector: "span, p" });
    await pressEsc();
    await waitFor(() => expect(button()).toHaveFocus());
    fireEvent.click(button());
    expect(await field()).toHaveValue("");
  });

  it("opens on / outside a text field, unless the page claims the key", () => {
    const onSlash = vi.fn();
    const { rerender } = render(<><GlobalSearch canEdit /><input aria-label="Name" /><Page onSlash={onSlash} /></>);
    fireEvent.keyDown(document.body, { key: "/" });
    expect([onSlash.mock.calls.length, searchWindow()]).toEqual([1, null]);

    rerender(<><GlobalSearch canEdit /><input aria-label="Name" /></>);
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
    const { rerender } = render(<><GlobalSearch canEdit />{modal}</>);
    expect([fireEvent.keyDown(document.body, { key: "k", ctrlKey: true }), fireEvent.keyDown(document.body, { key: "/" })]).toEqual([true, true]);
    expect(searchWindow()).toBeNull();

    rerender(<><GlobalSearch canEdit /><Popover open><PopoverContent aria-label="Filters" /></Popover></>);
    await screen.findByRole("dialog", { name: "Filters" });
    fireEvent.keyDown(document.body, { key: "k", ctrlKey: true });
    expect(searchWindow()).toBeInTheDocument();
  });

  it("lists up to 5 rows each of the components, packages and repos that match, with how many match, and reads the count out", async () => {
    render(<GlobalSearch canEdit />);
    await search("butt");
    await screen.findByRole("group", { name: "Repos 1" });
    const groups = screen.getAllByRole("group").map((group) => [
      document.getElementById(group.getAttribute("aria-labelledby") ?? "")?.textContent,
      ...within(group).getAllByRole("option").map((row) => `${row.textContent} > ${row.getAttribute("href")}`),
    ]);
    expect(groups).toEqual([
      [
        "Components 6",
        "Button@example/ui1,204 uses · 2 repos > /components/%40example%2Fui%3AButton",
        "ButtonOldDeprecated@example/ui318 uses · 2 repos > /components/%40example%2Fui%3AButtonOld",
        "ButtonLocalLocal · acme/admin14 uses · 1 repo > /repos/acme%2Fadmin/components/acme%2Fadmin%3Asrc%2FButtonLocal.tsx",
        "ButtonGroup@example/ui12 uses · 2 repos > /components/%40example%2Fui%3AButtonGroup",
        "ButtonBar@example/ui11 uses · 2 repos > /components/%40example%2Fui%3AButtonBar",
      ],
      [
        "Packages 2",
        "@example/buttons6 components · 1 repo > /packages/%40example%2Fbuttons",
        "@example/button-legacy3 components · 2 deprecated · 2 repos > /packages/%40example%2Fbutton-legacy",
      ],
      ["Repos 1", "acme/button-playgroundScanned 2d ago > /repos/acme%2Fbutton-playground"],
    ]);
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("9 results"));
  });

  it("opens the first row on Enter and closes, with the arrow keys moving to the others", async () => {
    render(<GlobalSearch canEdit />);
    await search("butt");
    await screen.findByRole("group", { name: "Repos 1" });
    expect(await highlighted()).toBe("/components/%40example%2Fui%3AButton");
    fireEvent.keyDown(await field(), { key: "ArrowDown" });
    expect(await highlighted()).toBe("/components/%40example%2Fui%3AButtonOld");
    fireEvent.keyDown(await field(), { key: "ArrowUp" });
    fireEvent.keyDown(await field(), { key: "Enter" });
    expect(push).toHaveBeenCalledExactlyOnceWith("/components/%40example%2Fui%3AButton");
    await waitFor(() => expect(searchWindow()).toBeNull());
  });

  it("leaves focus where the page it opens puts it", async () => {
    render(<><GlobalSearch canEdit /><input aria-label="Reason" /></>);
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
    render(<GlobalSearch canEdit />);
    await search("butt");
    const row = within(await screen.findByRole("group", { name: "Repos 1" })).getByRole("option");
    fireEvent.keyDown(await field(), { key: "Enter", ...modifier });
    expect(openTab).toHaveBeenCalledExactlyOnceWith("/components/%40example%2Fui%3AButton", "_blank", "noopener");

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
    const { unmount } = render(<GlobalSearch canEdit />);
    fireEvent.click(button());
    const actions = within(await screen.findByRole("group", { name: "Actions" })).getAllByRole("option");
    expect(actions.map((row) => [row.textContent, row.getAttribute("href")])).toEqual([["Add migration record", "/migrations?add=record"], ["New chart", "/charts/new"]]);
    unmount();

    render(<GlobalSearch canEdit={false} />);
    fireEvent.click(button());
    await field();
    expect(screen.queryByRole("listbox")).toBeNull();
  });

  it("says nothing matches, with focus still in the field", async () => {
    render(<GlobalSearch canEdit />);
    await search("zzz");
    expect(await screen.findByText("No matches for “zzz”", { selector: "p" })).toBeInTheDocument();
    expect([screen.queryByRole("listbox"), document.activeElement]).toEqual([null, await field()]);
  });

  it("says why it can't search while scan data is prepared, fetches again on the next open, and keeps what it gets", async () => {
    fetchMock.mockImplementationOnce(async () => Response.json({ state: "preparing", scans: [], retryable: true }, { status: 503 }));
    render(<GlobalSearch canEdit />);
    await search("butt");
    expect(await screen.findByText("Preparing scan data", { selector: "p" })).toBeInTheDocument();
    await pressEsc();

    await search("butt");
    expect(await screen.findByRole("group", { name: "Components 6" })).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(6);
    await pressEsc();
    await search("butt");
    expect(await screen.findByRole("group", { name: "Components 6" })).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(6);
  });
});
