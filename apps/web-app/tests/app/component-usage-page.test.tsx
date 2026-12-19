// @vitest-environment jsdom
import { fireEvent, render, screen, within } from "@testing-library/react";
import type { Pool } from "pg";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { Component, PropValueState } from "@scoutui/scan-format";
import { PostgresDriver } from "@scoutui/web-shared";
import { artifact, component, packageExport, repoDeclaration, resolvedAt } from "../../../../packages/web-shared/tests/helpers/builders.ts";
import { GlobalSearch } from "@/components/nav/global-search";
import { publishScan } from "../../src/lib/scan-projection.ts";
import { openReadModelDatabase } from "../helpers/read-model-db.ts";

const { DATABASE_URL: databaseUrl } = process.env;
let pool: Pool;
let driver: PostgresDriver;
vi.mock("@/lib/storage", () => ({ getStorage: () => driver }));
vi.mock("@/db/client", () => ({ getPool: () => pool }));
vi.mock("next/navigation", async () => ({
  ...(await vi.importActual<typeof import("next/navigation")>("next/navigation")),
  ...(await import("../helpers/search-params-mock")).searchParamsNavigationMock(),
  usePathname: () => window.location.pathname,
  useRouter: () => ({ push: vi.fn() }),
}));

const written = (value: string): PropValueState => ({ tier: "written", value });
const declaredOnly = () => ({ values: [], dynamic: 0, omitted: 0 });
const button = component(packageExport("@example/ui", "Button"), {
  props: { size: declaredOnly(), onClick: declaredOnly(), className: declaredOnly(), "data-testid": declaredOnly(), variant: declaredOnly() },
  events: { onClick: { boundCount: 2 } },
});
const tag = component(packageExport("@example/ui", "Tag"));
const rendersButton = (count: number): Partial<Component> =>
  ({ composition: { rendersByCount: { [button.id]: count }, renderedByCount: {}, isRootCount: 0, isLeafCount: 0 } });
const payForm = component(repoDeclaration("shop", "src/checkout/Pay.tsx", "PayForm"), rendersButton(2));
const payDialog = component(repoDeclaration("shop", "src/checkout/Pay.tsx", "PayDialog"), rendersButton(1));
const panel = component(repoDeclaration("shop", "src/settings/Panel.tsx", "Panel"), rendersButton(2));
function at(file: string, line: number, column: number, owner: Component | null, props: Record<string, PropValueState>) {
  return resolvedAt(button, file, line, { occurrenceId: `${file}:${line}:${owner?.id ?? "-"}`, column, props, ...(owner ? { ownerComponentId: owner.id } : {}) });
}
const buttonCalls = [
  at("src/checkout/Pay.tsx", 6, 3, payForm, { size: written("large"), onClick: { tier: "dynamic" } }),
  at("src/checkout/Pay.tsx", 6, 3, payDialog, { size: written("large"), onClick: { tier: "dynamic" } }),
  at("src/checkout/Pay.tsx", 12, 3, payForm, { size: written("small"), className: written("wide"), "data-testid": written("pay") }),
  at("src/settings/Panel.tsx", 5, 3, panel, { size: written("large"), variant: { tier: "reference", ref: "tone" } }),
  at("src/settings/Panel.tsx", 9, 3, panel, { size: written("large") }),
  at("src/settings/config.tsx", 2, 1, null, { size: written("small") }),
  at("src/home/Hero.tsx", 3, 3, null, { variant: written("ghost") }),
];
const tagCalls = Array.from({ length: 250 }, (_, n) => resolvedAt(tag, `src/tags/t${n}/Tag${n}.tsx`, 1));
const card = component(packageExport("@example/ui", "Card"));
const cardCalls = Array.from({ length: 26 }, (_, n) => resolvedAt(card, `src/cards/${n % 2 ? "odd" : "even"}/Card${n}.tsx`, 1));
const unused = component(repoDeclaration("shop", "src/Unused.tsx", "Unused"), {
  definition: { line: 3, column: 1 },
  declared: { props: { size: { type: "'sm' | 'lg'", default: "sm" } }, hasRest: false },
});
const badge = component(packageExport("@example/ui", "Badge"));
const badgeCalls = [resolvedAt(badge, "src/home/Hero.tsx", 4), resolvedAt(badge, "src/home/Hero.tsx", 8), resolvedAt(badge, "src/settings/Panel.tsx", 2)];
const oldButton = component(packageExport("@example/ui", "OldButton"));
const oldCalls = Array.from({ length: 6 }, (_, n) => resolvedAt(oldButton, `src/legacy/Old${n}.tsx`, 1));
const link = component(packageExport("@example/ui", "Link"));
const linkCalls = [
  ...Array.from({ length: 4 }, (_, n) => resolvedAt(link, `apps/web/src/Page${n}.tsx`, 1, { usedIn: "@example/web" })),
  ...Array.from({ length: 2 }, (_, n) => resolvedAt(link, `apps/admin/src/Page${n}.tsx`, 1, { usedIn: "@example/admin" })),
];
const chip = component(packageExport("@example/ui", "Chip"));
const chipCalls = [
  ...Array.from({ length: 2 }, (_, n) => resolvedAt(chip, `apps/web/src/home/Hero${n}.tsx`, 1, { usedIn: "@example/web" })),
  resolvedAt(chip, "apps/web/src/cart/Cart.tsx", 1, { usedIn: "@example/web" }),
];
const field = component(repoDeclaration("shop", "src/Field.tsx", "Field"), {
  declared: { props: { label: { default: "Name" }, tone: { hasDefault: false } }, hasRest: false },
  props: { label: { values: [{ provenance: "written", value: "Email", count: 1 }, { provenance: "written", value: "Name", count: 1 }], dynamic: 0, omitted: 2 }, "...rest": { values: [], dynamic: 1, omitted: 2 } },
});
const fieldCalls = [
  resolvedAt(field, "src/forms/Signup.tsx", 4, { props: { label: written("Email") } }),
  resolvedAt(field, "src/forms/Signup.tsx", 8),
  resolvedAt(field, "src/forms/Wrapped.tsx", 3, { props: { "...rest": { tier: "dynamic" } } }),
  resolvedAt(field, "src/forms/Signup.tsx", 12, { props: { label: written("Name") } }),
];
const tagline = component(repoDeclaration("shop", "src/Tagline.tsx", "Tagline"), {
  declared: { props: { text: { hasDefault: false }, size: { hasDefault: false }, align: {} }, hasRest: false },
  props: { text: { values: [{ provenance: "written", value: "Hi", count: 1 }], dynamic: 0, omitted: 0 }, grid: { values: [{ provenance: "written", value: true, count: 1 }], dynamic: 0, omitted: 0 } },
});
const taglineCalls = [resolvedAt(tagline, "src/home/Hero.tsx", 6, { props: { text: written("Hi"), grid: { tier: "written", value: true } } })];
const icon = component(packageExport("@example/ui", "Icon"), { props: { name: declaredOnly() } });
const iconCalls = ["add", "add", "add", "edit", "edit", "edit", "copy", "copy", "move", "undo"].map((name, n) => resolvedAt(icon, `src/icons/Use${n}.tsx`, 1, { props: { name: written(name) } }));
/** Every component the page tests open. */
const components: Component[] = [button, tag, card, payForm, payDialog, panel, unused, badge, oldButton, link, chip, field, tagline, icon];
const occurrences = [...buttonCalls, ...tagCalls, ...cardCalls, ...badgeCalls, ...oldCalls, ...linkCalls, ...chipCalls, ...fieldCalls, ...taglineCalls, ...iconCalls];

async function show(componentId: string, search = "", state: unknown = null) {
  window.history.replaceState(state, "", `/repos/shop/components/${encodeURIComponent(componentId)}${search}`);
  const { default: page } = await import("@/app/repos/[repoId]/components/[componentId]/page");
  return render(await page({ params: Promise.resolve({ repoId: "shop", componentId: encodeURIComponent(componentId) }) }));
}
const query = () => new URLSearchParams(window.location.search);
const fileButtons = () => screen.getAllByRole("button", { name: /^Uses in / }).map(button => button.getAttribute("aria-label"));

describe.skipIf(!databaseUrl)("component page", { timeout: 60_000 }, () => {
  let close: () => Promise<void>;
  beforeAll(async () => {
    // jsdom has no scrolling; the "Rendered by" link scrolls to the top, and F scrolls the filters into view.
    vi.spyOn(window, "scrollTo").mockImplementation(() => {});
    Element.prototype.scrollIntoView = () => {};
    const database = openReadModelDatabase();
    pool = await database.pool;
    close = database.close;
    driver = new PostgresDriver(pool);
    const scan = artifact({ repoId: "shop", components, occurrences });
    scan.meta.repo.gitRemote = "https://github.com/example/shop";
    await publishScan(pool, scan, { uploadedByUserId: null });
    await pool.query(`INSERT INTO governance (id, grain, target_package, target_export, disposition) VALUES ('old-button', 'component', '@example/ui', 'OldButton', '{"kind":"superseded","by":{"packageName":"@example/ui","exportName":"Button"}}')`);
  });
  afterAll(async () => close?.());

  it.each(["", "?tab=composition&pin=up:gone", "?tab=events"])("opens on the uses, with no tabs, at %j", async (search) => {
    await show(button.id, search);
    expect(screen.queryByRole("tab")).toBeNull();
    expect(document.body).toHaveTextContent("7 uses in 4 files");
  });

  it("shows one line per call site, naming every component that renders it", async () => {
    await show(button.id);
    fireEvent.click(screen.getByRole("button", { name: "Uses in src/checkout/Pay.tsx" }));
    expect(screen.getAllByText(":6")).toHaveLength(1);
    const renderers = (line: string) => within(screen.getByText(line).closest("tr") as HTMLElement).getAllByRole("link", { name: /^Pay/ }).map(link => [link.textContent, link.getAttribute("href")]);
    const href = (c: Component) => `/repos/shop/components/${c.id}`;
    expect([renderers(":6"), renderers(":12")]).toEqual([[["PayForm", href(payForm)], ["PayDialog", href(payDialog)]], [["PayForm", href(payForm)]]]);
  });

  it("names the renderer once for a file one component renders", async () => {
    await show(button.id);
    fireEvent.click(screen.getByRole("button", { name: "Uses in src/settings/Panel.tsx" }));
    expect(screen.getAllByRole("link", { name: "Panel" })).toHaveLength(1);
  });

  it("shows no renderer for a call outside any component", async () => {
    await show(button.id);
    fireEvent.click(screen.getByRole("button", { name: "Uses in src/settings/config.tsx" }));
    expect(screen.getByText(":2")).toBeInTheDocument();
    expect(screen.queryByText(/Rendered by/)).toBeNull();
  });

  it("reopens the rows, props and filter panel the reader left open on Back from a renderer's page, and keeps rows opened later through an empty list", async () => {
    const left = await show(button.id);
    fireEvent.click(screen.getByRole("button", { name: "Used in and prop values" }));
    fireEvent.click(screen.getByRole("button", { name: "size" }));
    fireEvent.click(screen.getByRole("button", { name: "Uses in src/checkout/Pay.tsx" }));
    fireEvent.click(screen.getAllByRole("link", { name: "PayDialog" })[0] as HTMLElement);
    left.unmount();
    const state = window.history.state;
    await show(button.id, "", state);
    const expanded = (name: string | RegExp) => screen.getByRole("button", { name }).getAttribute("aria-expanded");
    expect([expanded("Used in and prop values"), expanded("size"), expanded("Uses in src/checkout/Pay.tsx"), expanded("Uses in src/settings/Panel.tsx")]).toEqual(["true", "true", "true", "false"]);
    fireEvent.click(screen.getByRole("button", { name: "Uses in src/settings/Panel.tsx" }));
    const search = screen.getByRole("textbox", { name: "Search files and props" });
    fireEvent.change(search, { target: { value: "zzz" } });
    expect(screen.queryAllByRole("button", { name: /^Uses in / })).toHaveLength(0);
    fireEvent.change(search, { target: { value: "" } });
    expect([expanded("Uses in src/checkout/Pay.tsx"), expanded("Uses in src/settings/Panel.tsx")]).toEqual(["true", "true"]);
  });

  it("writes each file's most used values as JSX under its name", async () => {
    await show(button.id);
    const jsx = (path: string) => within(screen.getByRole("button", { name: `Uses in ${path}` }).closest("tr") as HTMLElement).queryByText(/^(size|variant)=/)?.textContent;
    expect([jsx("src/checkout/Pay.tsx"), jsx("src/home/Hero.tsx")]).toEqual(['size="large"', 'variant="ghost"']);
  });

  it("lists every file of a component used in 250 files", async () => {
    await show(tag.id);
    expect(fileButtons()).toHaveLength(250);
  });

  it("reproduces a filtered view from its link", async () => {
    await show(button.id, "?sel=size~value~large");
    expect(document.body).toHaveTextContent("4 of 7 uses");
    expect(screen.getByRole("button", { name: "Remove the filter size = large" })).toBeInTheDocument();
    expect(fileButtons()).toEqual(["Uses in src/checkout/Pay.tsx", "Uses in src/settings/Panel.tsx"]);
  });

  it.each([
    ["a Not set filter's pill as prop = Not set, like any other", "?sel=size~unset~", "size = Not set", /^size= Not set$/],
    ["a class filter's pill as className has the class", "?sel=className~value~wide", "className has wide", /^classNamehas wide$/],
  ])("reads %s", async (_title, search, label, text) => {
    await show(button.id, search);
    expect(screen.getByRole("button", { name: `Remove the filter ${label}` }).parentElement).toHaveTextContent(text);
  });

  it("writes a search to the URL and narrows the files", async () => {
    await show(button.id);
    fireEvent.change(screen.getByRole("textbox", { name: "Search files and props" }), { target: { value: "config" } });
    expect([query().get("find"), fileButtons()]).toEqual(["config", ["Uses in src/settings/config.tsx"]]);
  });

  it("removes one prop's filter from its pill and keeps the search", async () => {
    await show(button.id, "?find=src&sel=size~value~large");
    fireEvent.click(screen.getByRole("button", { name: "Remove the filter size = large" }));
    expect([query().get("find"), query().get("sel")]).toEqual(["src", null]);
  });

  it("clears the props and folder filters, keeps the search and focuses it", async () => {
    await show(button.id, "?find=src&sel=size~value~large&area=src%2Fsettings");
    fireEvent.click(screen.getAllByRole("button", { name: "Clear filters" })[0] as HTMLElement);
    expect([query().get("find"), query().get("sel"), query().get("area")]).toEqual(["src", null, null]);
    expect(document.activeElement).toBe(screen.getByRole("textbox", { name: "Search files and props" }));
  });

  it("writes the sort to the URL", async () => {
    await show(button.id);
    fireEvent.click(screen.getByRole("button", { name: /^File/ }));
    expect([query().get("sort"), fileButtons()[0]]).toEqual(["file~asc", "Uses in src/settings/config.tsx"]);
  });

  it("says when a search matches nothing, clears it and focuses the search", async () => {
    await show(button.id, "?find=zzz");
    expect(screen.getByText("No uses match this search.")).toBeInTheDocument();
    fireEvent.click(screen.getAllByRole("button", { name: "Clear search" }).at(-1) as HTMLElement);
    expect(query().get("find")).toBeNull();
    const search = screen.getByRole("textbox", { name: "Search files and props" });
    expect([search, document.activeElement]).toEqual([expect.objectContaining({ value: "" }), search]);
  });

  it("copies the calls in view, each call site once", async () => {
    const writeText = vi.fn(async (_text: string) => {});
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    await show(button.id, "?sel=size~value~large");
    fireEvent.click(screen.getByRole("button", { name: "Copy the list of 2 files" }));
    const text = writeText.mock.calls[0]?.[0] as string;
    expect(text.startsWith("Button in shop: 4 uses in 2 files\nFilters: size = large\n")).toBe(true);
    expect(text).toContain("- src/checkout/Pay.tsx:6 ");
    expect(text).toContain("- src/settings/Panel.tsx:5, 9 ");
    expect(text).toContain("View in Scout: http://");
  });

  it("says so on the button and to screen readers when the browser refuses to copy", async () => {
    const writeText = vi.fn(async (_text: string) => Promise.reject(new DOMException("Denied", "NotAllowedError")));
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    await show(button.id, "?sel=size~value~large");
    const copy = screen.getByRole("button", { name: "Copy the list of 2 files" });
    fireEvent.click(copy);
    expect(await screen.findByText("Couldn't copy the list. Try again.")).toBeInTheDocument();
    expect(copy).toHaveTextContent("Couldn't copy");
    expect(screen.queryByText("Copied")).toBeNull();
  });

  it("leaves out the Copy buttons where the browser can't write to the clipboard", async () => {
    Object.defineProperty(navigator, "clipboard", { value: undefined, configurable: true });
    await show(card.id);
    expect(screen.getByRole("textbox", { name: "Search files and props" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Copy the list/ })).toBeNull();
  });

  it("copies one folder's calls from its heading, and only that button reads Copied", async () => {
    const writeText = vi.fn(async (_text: string) => {});
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    await show(card.id);
    fireEvent.click(screen.getByRole("button", { name: "Copy the list of 13 files in odd" }));
    const lines = (writeText.mock.calls[0]?.[0] as string).split("\n");
    const files = lines.filter(line => line.startsWith("- "));
    expect([lines[0], files.length, new Set(files.map(line => line.split("/").slice(0, 3).join("/")))]).toEqual(["Card in shop, folder src/cards/odd: 13 uses in 13 files", 13, new Set(["- src/cards/odd"])]);
    expect([(await screen.findAllByText("Copied")).length, within(screen.getByRole("button", { name: "Copy the list of 13 files in odd" })).queryByText("Copied")?.tagName]).toEqual([1, "SPAN"]);
  });

  it("keeps a file row the reader opened open while a search takes the calls in view to 5 or fewer and back", async () => {
    await show(button.id);
    const expanded = (path: string) => screen.getByRole("button", { name: `Uses in ${path}` }).getAttribute("aria-expanded");
    fireEvent.click(screen.getByRole("button", { name: "Uses in src/checkout/Pay.tsx" }));
    const search = screen.getByRole("textbox", { name: "Search files and props" });
    fireEvent.change(search, { target: { value: "checkout" } });
    const narrowed = expanded("src/checkout/Pay.tsx");
    fireEvent.change(search, { target: { value: "" } });
    expect([narrowed, expanded("src/checkout/Pay.tsx"), expanded("src/settings/Panel.tsx")]).toEqual(["true", "true", "false"]);
  });

  it.each<[string, Component, string[]]>([
    ["gives each folder heading of a grouped list its uses under Uses", card, ["Uses: 13", "Uses: 13"]],
    ["gives a flat list's heading no count", button, []],
  ])("%s", async (_title, shown, counts) => {
    await show(shown.id);
    const rows = [...document.querySelectorAll('th[scope="rowgroup"]')].map(th => th.closest("tr") as HTMLElement);
    expect([rows.length > 0, rows.some(row => /uses? in/.test(row.textContent ?? "")), rows.flatMap(row => within(row).queryAllByRole("cell").map(cell => cell.textContent))]).toEqual([true, false, counts]);
  });

  it("lists where it's used with each folder's calls", async () => {
    await show(button.id);
    expect(screen.getByRole("heading", { name: "Used in" })).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: /^Folder / }).map(row => row.getAttribute("aria-label"))).toEqual(["Folder checkout, 3 uses", "Folder settings, 3 uses", "Folder home, 1 use"]);
  });

  it.each<[string, Component, boolean]>([
    ["lists Prop values for a component with props", button, true],
    ["leaves Prop values out for a component that declares no props and whose uses set none", badge, false],
  ])("%s", async (_title, shown, listed) => {
    await show(shown.id);
    const fold = listed ? "Used in and prop values" : "Used in";
    expect([screen.queryByRole("heading", { name: "Prop values" }) !== null, screen.getByRole("button", { name: fold })]).toEqual([listed, expect.anything()]);
  });

  it("lists the packages it's used in when its calls span more than one, and filters by one", async () => {
    await show(link.id);
    expect(screen.getByRole("heading", { name: "Used in" })).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: /^Package / }).map(row => row.getAttribute("aria-label"))).toEqual(["Package @example/web, 4 uses", "Package @example/admin, 2 uses"]);
    expect(screen.getByRole("button", { name: "Package @example/admin, 2 uses" })).toHaveAttribute("title", "@example/admin");
    fireEvent.click(screen.getByRole("button", { name: "Package @example/admin, 2 uses" }));
    expect(query().get("area")).toBe("@example/admin");
    expect(screen.getByRole("button", { name: "Remove the filter package @example/admin" })).toBeInTheDocument();
  });

  it("keeps a package's whole name in its row, its scope cut first where the row is too narrow", async () => {
    await show(link.id);
    const name = screen.getByRole("button", { name: /^Package @example\/admin,/ }).firstElementChild?.firstElementChild as HTMLElement;
    expect([...name.children].map(part => [part.textContent, (part as HTMLElement).style.minWidth])).toEqual([
      ["@example", "calc(6ch + 0.1px)"],
      ["/admin", "min(6ch + 0.5px, 100% - 6ch)"],
    ]);
  });

  it("names the one package its calls are in above their folders", async () => {
    await show(chip.id);
    const where = document.getElementById("usage-where") as HTMLElement;
    expect(where).toHaveTextContent("Used in");
    expect(within(where.parentElement as HTMLElement).getByText("@example/web")).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: /^Folder / }).map(row => row.getAttribute("aria-label"))).toEqual(["Folder home, 2 uses", "Folder cart, 1 use"]);
  });

  it("opens every file row from Expand all rows", async () => {
    await show(button.id);
    fireEvent.click(screen.getByRole("button", { name: "Expand all rows" }));
    expect(screen.getAllByRole("button", { name: /^Uses in / }).map(row => row.getAttribute("aria-expanded"))).toEqual(["true", "true", "true", "true"]);
  });

  it("filters by a folder from the column", async () => {
    await show(button.id);
    fireEvent.click(screen.getByRole("button", { name: "Folder home, 1 use" }));
    expect([query().get("area"), fileButtons()]).toEqual(["src/home", ["Uses in src/home/Hero.tsx"]]);
    expect(screen.getByRole("button", { name: "Remove the filter folder home" })).toBeInTheDocument();
  });

  it("focuses the one-folder sentence when unpicking a folder leaves one folder in view", async () => {
    await show(button.id, "?area=src%2Fhome&find=hero");
    const folder = screen.getByRole("button", { name: "Folder home, 1 use" });
    folder.focus();
    fireEvent.click(folder);
    expect(document.activeElement).toBe(screen.getByText(/^All in/));
  });

  it("filters by two values of one prop, matching either", async () => {
    await show(button.id);
    fireEvent.click(screen.getByRole("button", { name: "size" }));
    fireEvent.click(screen.getByRole("button", { name: "size large, 4 uses" }));
    fireEvent.click(screen.getByRole("button", { name: "size small, 2 uses" }));
    expect([query().get("sel"), document.body.textContent?.includes("6 of 7 uses")]).toEqual(["size~value~large,size~value~small", true]);
  });

  it("shows a prop's first three values and any filtered one, each with its share of the uses, until Show all", async () => {
    await show(icon.id, "?sel=name~value~undo");
    const values = () => screen.getAllByRole("button", { name: /^name \w+, / }).map(b => [b.getAttribute("aria-label"), b.querySelector<HTMLElement>("[style*=scaleX]")?.style.transform]);
    const first = [["name add, 3 uses", "scaleX(0.3)"], ["name edit, 3 uses", "scaleX(0.3)"], ["name copy, 2 uses", "scaleX(0.2)"]];
    const undo = ["name undo, 1 use", "scaleX(0.1)"];
    expect(values()).toEqual([...first, undo]);
    fireEvent.click(screen.getByRole("button", { name: "Show all values of name" }));
    expect(values()).toEqual([...first, ["name move, 1 use", "scaleX(0.1)"], undo]);
    fireEvent.click(screen.getByRole("button", { name: "Show fewer values of name" }));
    expect(values()).toEqual([...first, undo]);
  });

  it("offers no Show all for a prop with three values or fewer", async () => {
    await show(button.id, "?sel=size~value~large");
    expect(screen.queryByRole("button", { name: /^Show all/ })).toBeNull();
  });

  it("lists styling, events and attributes in their own sections, each name opening to its values, with no count of uses", async () => {
    await show(button.id);
    for (const section of ["Styling", "Events", "Attributes"]) fireEvent.click(screen.getByRole("button", { name: section }));
    const rows = (section: string) => within(screen.getByRole("region", { name: section })).getAllByRole("listitem").map(li => [li.textContent, li.querySelector("button")?.getAttribute("aria-expanded") ?? "flat"]);
    expect([rows("Styling"), rows("Events"), rows("Attributes")]).toEqual([[["className", "false"]], [["onClick", "false"]], [["data-testid", "false"]]]);
  });

  it("puts each group after Prop values at the same level, its heading naming it without a count", async () => {
    await show(tagline.id);
    const column = within(screen.getByRole("complementary", { name: /prop values$/ }));
    const headings = column.getAllByRole("heading", { level: 3 }).map(h => h.textContent);
    const inPropValues = within(column.getByRole("region", { name: "Prop values" })).getAllByRole("heading").map(h => h.textContent);
    expect([headings.slice(headings.indexOf("Prop values")), inPropValues]).toEqual([["Prop values", "Possibly unused props", "Unused props", "Attributes"], ["Prop values"]]);
  });

  it("keeps a prop no use in view sets under Prop values", async () => {
    await show(button.id, "?area=src%2Fhome");
    expect(screen.getByRole("button", { name: "size" })).toBeInTheDocument();
  });

  it("lists an unused prop, and a possibly unused one with no Unknown uses, as a name with nothing to open or pick", async () => {
    await show(tagline.id);
    fireEvent.click(screen.getByRole("button", { name: /^Unused props/ }));
    fireEvent.click(screen.getByRole("button", { name: /^Possibly unused props/ }));
    expect([screen.getByRole("button", { name: "text" }), screen.getByText("size").closest("button"), screen.getByText("align").closest("button")]).toEqual([expect.anything(), null, null]);
  });

  it("lists a name a component with declared props doesn't declare under Attributes", async () => {
    await show(tagline.id);
    fireEvent.click(screen.getByRole("button", { name: "Attributes" }));
    expect(within(screen.getByRole("region", { name: "Attributes" })).getByText("grid")).toBeInTheDocument();
  });

  it("opens a link to a possibly unused prop's Unknown uses on its name in Possibly unused props, which opens to nothing", async () => {
    await show(field.id, "?sel=tone~unseen~");
    const group = screen.getByRole("button", { name: /^Possibly unused props/ }).getAttribute("aria-expanded");
    const name = screen.getByRole("button", { name: "tone Unknown, 1 use" });
    expect([group, name.getAttribute("aria-pressed"), name.textContent, screen.queryByRole("button", { name: "tone Not set, 3 uses" }), fileButtons()]).toEqual(["true", "true", "tone", null, ["Uses in src/forms/Wrapped.tsx"]]);
  });

  it("opens an old not set link on the default's row, which unpicks with one press", async () => {
    await show(field.id, "?sel=label~unset~");
    const row = () => screen.getByRole("button", { name: "label Name (default), 2 uses" });
    expect([row().getAttribute("aria-pressed"), screen.getByRole("button", { name: "Remove the filter label = Name (default)" })]).toEqual(["true", expect.anything()]);
    fireEvent.click(row());
    expect([query().get("sel"), row().getAttribute("aria-pressed")]).toEqual([null, "false"]);
  });

  it("keeps a column for a prop filtered to its default, showing a written default as a value and a use that leaves the prop out as the default", async () => {
    const media = vi.spyOn(window, "matchMedia").mockImplementation((query: string) => ({ matches: query.includes("min-width"), media: query, onchange: null, addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => false }) as unknown as MediaQueryList);
    const width = vi.spyOn(Element.prototype, "clientWidth", "get").mockReturnValue(1000);
    const box = vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue({ x: 0, y: 0, top: 0, left: 0, right: 70, bottom: 16, width: 70, height: 16, toJSON: () => ({}) });
    try {
      await show(field.id, "?sel=label~default~");
      const header = within(document.querySelector("thead") as HTMLElement).getByRole("button", { name: "label" });
      const file = within(screen.getByRole("button", { name: "Uses in src/forms/Signup.tsx" }).closest("tr") as HTMLElement).getByTitle(/^Name/);
      const line = (n: number) => screen.getByRole("link", { name: `Open src/forms/Signup.tsx at line ${n}` }).closest("tr")?.querySelectorAll("td")[2]?.textContent;
      expect([file.getAttribute("title"), file.textContent, line(8), line(12)]).toEqual(["Name (default): 1 use\nName: 1 use", "label: Name(default)Name (default)Name (default): 1 use, Name: 1 use+1", "label: Name(default)Name (default)", "label: Name"]);
      fireEvent.click(header);
      expect([query().get("sort"), header.closest("th")?.getAttribute("aria-sort")]).toEqual(["prop:label~asc", "ascending"]);
    } finally {
      media.mockRestore();
      width.mockRestore();
      box.mockRestore();
    }
  });

  it("keeps a prop the link filtered open after its last value is unpicked", async () => {
    await show(button.id, "?sel=size~value~large");
    fireEvent.click(screen.getByRole("button", { name: "size large, 4 uses" }));
    expect([query().get("sel"), screen.getByRole("button", { name: "size" }).getAttribute("aria-expanded")]).toEqual([null, "true"]);
  });

  it("focuses a filtered prop's line when its last value is unpicked and leaves no row", async () => {
    await show(button.id, "?area=src%2Fhome&sel=size~value~large");
    const pressed = screen.getByRole("button", { name: "size large, 0 uses" });
    pressed.focus();
    fireEvent.click(pressed);
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "size" }));
  });

  it("focuses its search on / rather than opening the top bar's, except where it has none", async () => {
    render(<GlobalSearch person="guest" canEdit={false} />);
    const { unmount } = await show(button.id);
    fireEvent.keyDown(document.body, { key: "/" });
    expect(document.activeElement).toBe(screen.getByRole("textbox", { name: "Search files and props" }));
    expect(screen.queryByRole("dialog", { name: "Search" })).toBeNull();
    unmount();

    await show(badge.id);
    fireEvent.keyDown(document.body, { key: "/" });
    expect(screen.getByRole("dialog", { name: "Search" })).toBeInTheDocument();
  });

  it("opens the filter panel and moves focus into it on F, but not while typing in the search", async () => {
    await show(button.id);
    const search = screen.getByRole("textbox", { name: "Search files and props" });
    search.focus();
    fireEvent.keyDown(search, { key: "f" });
    expect([document.activeElement, screen.getByRole("button", { name: "Used in and prop values" }).getAttribute("aria-expanded")]).toEqual([search, "false"]);
    fireEvent.keyDown(document.body, { key: "f" });
    expect(screen.getByRole("button", { name: "Used in and prop values" })).toHaveAttribute("aria-expanded", "true");
    expect(document.getElementById("usage-column-body")?.contains(document.activeElement)).toBe(true);
  });

  it("says a component with no calls has none, and lists its declared props", async () => {
    await show(unused.id);
    expect(document.body).toHaveTextContent("This scan found no uses of Unused in shop.");
    expect(screen.getByRole("link", { name: "Open the definition" }).getAttribute("href")).toContain("src/Unused.tsx");
    expect(document.body).toHaveTextContent("Default sm");
  });

  it("opens every file of a component with 5 uses or fewer, without a search or Filter button", async () => {
    await show(badge.id);
    expect([screen.queryByRole("textbox", { name: "Search files and props" }), screen.queryByRole("button", { name: /^Filter/ })]).toEqual([null, null]);
    expect(screen.getByText(":8")).toBeInTheDocument();
  });

  it.each<[string, Component, boolean]>([
    ["with 5 uses or fewer", badge, false],
    ["with more than 5 uses", button, true],
  ])("pins the file list's header and folder heading only %s", async (_title, shown, pinned) => {
    await show(shown.id);
    const heads = [screen.getByRole("columnheader", { name: /^File/ }), document.querySelector('th[scope="rowgroup"]')];
    expect(heads.map(th => th?.classList.contains("sticky"))).toEqual([pinned, pinned]);
  });

  it("counts a deprecated component's calls as still to migrate", async () => {
    await show(oldButton.id);
    expect(document.body).toHaveTextContent("6 uses still to migrate in 6 files");
    expect(screen.getByRole("heading", { name: "Still used in" })).toBeInTheDocument();
  });

  it("moves focus to the next filter after removing one", async () => {
    await show(button.id, "?sel=size~value~large,variant~value~ghost");
    fireEvent.click(screen.getByRole("button", { name: "Remove the filter size = large" }));
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Remove the filter variant = ghost" }));
  });
});
