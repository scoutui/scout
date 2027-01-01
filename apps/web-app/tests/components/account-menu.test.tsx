// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { readdirSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import type { Identity, Person } from "@/lib/access";

const nav = vi.hoisted(() => ({ pathname: "/repos" }));
vi.mock("next-auth/react", () => ({ signOut: vi.fn() }));
vi.mock("next/navigation", () => ({ usePathname: () => nav.pathname }));

import { signOut } from "next-auth/react";
import { AccountButtons, AccountItems, avatarColor } from "@/components/auth/account-menu";
import { TopTabs } from "@/components/nav/top-tabs";
import { PageHeader } from "@/components/ui/page-header";
import { ThemeButton } from "@/components/theme/theme-button";
import { ThemeProvider } from "@/components/theme/theme-provider";

const admin: Person = { kind: "person", userId: "ana", email: "ana@example.com", name: "Ana Ruiz", role: "admin", roleSource: "people" };

const touchScreen = (on: boolean) =>
  vi.spyOn(window, "matchMedia").mockImplementation(query => ({ matches: on && query === "(hover: none)", media: query, addEventListener: vi.fn(), removeEventListener: vi.fn() }) as unknown as MediaQueryList);

describe("AccountButtons", () => {
  beforeEach(() => {
    nav.pathname = "/repos";
    vi.mocked(signOut).mockClear();
  });
  afterEach(() => vi.restoreAllMocks());

  it("gives an Admin a Settings link, and signs them out from the avatar", () => {
    touchScreen(false);
    render(<AccountButtons identity={admin} />);
    expect(screen.getByRole("link", { name: "Settings" })).toHaveAttribute("href", "/settings");
    fireEvent.click(screen.getByRole("button", { name: "Sign out Ana Ruiz" }));
    expect(signOut).toHaveBeenCalledExactlyOnceWith({ callbackUrl: "/login" });
  });

  it("needs a second tap to sign out on a touch screen, and forgets the first when you tap elsewhere", () => {
    touchScreen(true);
    render(<AccountButtons identity={admin} />);
    const avatar = screen.getByRole("button", { name: "Sign out Ana Ruiz" });
    fireEvent.click(avatar);
    expect(avatar).toHaveAttribute("data-armed");
    fireEvent.pointerDown(document.body);
    expect(avatar).not.toHaveAttribute("data-armed");
    fireEvent.click(avatar);
    expect(signOut).not.toHaveBeenCalled();
    fireEvent.pointerDown(avatar);
    fireEvent.click(avatar);
    expect(signOut).toHaveBeenCalledExactlyOnceWith({ callbackUrl: "/login" });
  });

  it.each([
    { pathname: "/settings", current: "page" },
    { pathname: "/repos", current: null },
  ])("marks Settings as the current page on $pathname: $current", ({ pathname, current }) => {
    nav.pathname = pathname;
    render(<AccountButtons identity={admin} />);
    expect(screen.getByRole("link", { name: "Settings" }).getAttribute("aria-current")).toBe(current);
  });

  it("offers an Editor no Settings link", () => {
    render(<AccountButtons identity={{ ...admin, role: "editor" }} />);
    expect(screen.getByRole("button", { name: "Sign out Ana Ruiz" })).toBeInTheDocument();
    expect(screen.queryByRole("link")).toBeNull();
  });

  it("shows a guest nothing", () => {
    const { container } = render(<AccountButtons identity={{ kind: "guest" }} />);
    expect(container).toBeEmptyDOMElement();
  });

  it.each([
    { name: "Ana Ruiz", email: "ana@example.com", initials: "AR" },
    { name: null, email: "sam@example.com", initials: "S" },
  ])("shows $initials for $email, and names who it signs out", ({ name, email, initials }) => {
    render(<AccountButtons identity={{ ...admin, name, email }} />);
    expect(screen.getByRole("button", { name: `Sign out ${name ?? email}` })).toHaveTextContent(`${initials}Sign out ${name ?? email}`);
  });
});

describe("AccountItems", () => {
  const openMenu = async (identity: Identity) => {
    render(<TopTabs showMigrations menuSlot={<AccountItems identity={identity} />} />);
    fireEvent.click(screen.getByRole("button", { name: "Pages" }));
    return within(await screen.findByRole("menu"));
  };
  const names = (menu: Awaited<ReturnType<typeof openMenu>>) => menu.getAllByRole("menuitem").map(item => item.textContent);

  beforeEach(() => {
    nav.pathname = "/repos";
    vi.mocked(signOut).mockClear();
  });

  it("adds an Admin's email, Settings and Sign out to the phone menu", async () => {
    const menu = await openMenu(admin);
    expect(menu.getByText("ana@example.com")).toBeInTheDocument();
    expect(names(menu)).toEqual(["Repos", "Packages", "Migrations", "Charts", "Settings", "Sign out"]);
    expect(menu.getByRole("menuitem", { name: "Settings" })).toHaveAttribute("href", "/settings");
    fireEvent.click(menu.getByRole("menuitem", { name: "Sign out" }));
    expect(signOut).toHaveBeenCalledExactlyOnceWith({ callbackUrl: "/login" });
  });

  it("leaves Settings out for an Editor", async () => {
    expect(names(await openMenu({ ...admin, role: "editor" }))).toEqual(["Repos", "Packages", "Migrations", "Charts", "Sign out"]);
  });

  it("adds nothing for a guest", async () => {
    expect(names(await openMenu({ kind: "guest" }))).toEqual(["Repos", "Packages", "Migrations", "Charts"]);
  });

  it("closes the menu when Settings is clicked", async () => {
    const menu = await openMenu(admin);
    document.addEventListener("click", event => event.preventDefault(), { once: true });
    fireEvent.click(menu.getByRole("menuitem", { name: "Settings" }));
    await waitFor(() => expect(screen.queryByRole("menu")).toBeNull());
  });
});

describe("ThemeButton", () => {
  it("flips the theme, and goes back to following the system on its own theme", () => {
    window.localStorage.clear();
    render(
      <ThemeProvider>
        <ThemeButton />
      </ThemeProvider>,
    );
    const flip = screen.getByRole("button", { name: "Switch between light and dark" });
    fireEvent.click(flip);
    expect(document.documentElement).toHaveClass("dark");
    expect(window.localStorage.getItem("theme")).toBe("dark");
    fireEvent.click(flip);
    expect(document.documentElement).not.toHaveClass("dark");
    expect(window.localStorage.getItem("theme")).toBe("system");
  });
});

describe("avatarColor", () => {
  it("gives a person the same colour every time, whatever the case of their email", () => {
    expect(avatarColor("Ana@Example.com")).toBe(avatarColor("ana@example.com"));
  });

  it("spreads people evenly over the four colours", () => {
    const counts = new Map<string, number>();
    for (let i = 0; i < 400; i++) {
      const color = avatarColor(`person${i}@example.com`);
      counts.set(color, (counts.get(color) ?? 0) + 1);
    }
    expect([...counts.keys()].sort()).toEqual(["avatar-berry", "avatar-blue", "avatar-orchid", "avatar-violet"]);
    expect(Math.min(...counts.values())).toBeGreaterThan(70);
  });
});

describe("TopTabs", () => {
  beforeEach(() => {
    nav.pathname = "/repos";
  });

  it.each([
    { role: "a Viewer", showMigrations: false, pages: ["Repos", "Packages", "Charts"] },
    { role: "an Admin", showMigrations: true, pages: ["Repos", "Packages", "Migrations", "Charts"] },
  ])("lists every page $role can see in the bar and in the phone menu, marking the current one", async ({ showMigrations, pages }) => {
    nav.pathname = "/packages";
    render(<TopTabs showMigrations={showMigrations} />);
    const expected = pages.map(page => [page, `/${page.toLowerCase()}`, page === "Packages" ? "page" : null]);
    const shown = (links: HTMLElement[]) => links.map(link => [link.textContent, link.getAttribute("href"), link.getAttribute("aria-current")]);
    expect(shown(within(pageNav()).getAllByRole("link"))).toEqual(expected);
    fireEvent.click(screen.getByRole("button", { name: "Pages" }));
    expect(shown(within(await screen.findByRole("menu")).getAllByRole("menuitem"))).toEqual(expected);
  });

  it("has a place for every page that shows the header", () => {
    const routes = readdirSync(APP_DIR, { recursive: true, encoding: "utf8" })
      .filter(file => basename(file) === "page.tsx")
      .map(file => `/${dirname(file)}`)
      .filter(route => route !== "/login");
    expect(PLACES.map(place => place.route).sort()).toEqual(routes.sort());
  });

  it.each([...PLACES, { route: "/no-such-page", tab: null }].map(place => ({ ...place, marked: place.tab ?? "no page" })))("marks $marked as the current page on $route", ({ route, tab }) => {
    nav.pathname = route.replace(/\[\w+\]/g, "example");
    render(<TopTabs showMigrations />);
    expect(currentLinks(pageNav())).toEqual(tab ? [tab] : []);
  });

  it.each([
    { pathname: "/charts/migration%3Aexample", tab: "Migrations" },
    { pathname: "/charts/retirement%3Aexample", tab: "Migrations" },
    { pathname: "/charts/example", tab: "Charts" },
  ])("marks $tab as the current page on $pathname", ({ pathname, tab }) => {
    nav.pathname = pathname;
    render(<TopTabs showMigrations />);
    expect(currentLinks(pageNav())).toEqual([tab]);
  });

  it("puts Skip to content first in the tab order, pointing at the page's heading", () => {
    const { container } = render(
      <>
        <TopTabs showMigrations />
        <PageHeader title="Packages" />
      </>,
    );
    const first = [...container.querySelectorAll<HTMLElement>("a[href], button")].find(element => element.tabIndex >= 0);
    expect(first).toHaveTextContent("Skip to content");
    const target = container.querySelector(first?.getAttribute("href") ?? "");
    expect(target).toBe(screen.getByRole("heading", { level: 1, name: "Packages" }));
    expect(target).toHaveAttribute("tabindex", "-1");
  });
});

const APP_DIR = join(__dirname, "../../src/app");

const PLACES = [
  { route: "/charts", tab: "Charts" },
  { route: "/charts/[dashboardId]", tab: "Charts" },
  { route: "/charts/[dashboardId]/edit", tab: "Charts" },
  { route: "/charts/new", tab: "Charts" },
  { route: "/components/[componentId]", tab: "Packages" },
  { route: "/migrations", tab: "Migrations" },
  { route: "/login/device", tab: null },
  { route: "/packages", tab: "Packages" },
  { route: "/packages/[packageName]", tab: "Packages" },
  { route: "/repos", tab: "Repos" },
  { route: "/repos/[repoId]", tab: "Repos" },
  { route: "/repos/[repoId]/components/[componentId]", tab: "Repos" },
  { route: "/repos/[repoId]/scans", tab: "Repos" },
  { route: "/repos/[repoId]/settings", tab: "Repos" },
  { route: "/search", tab: null },
  { route: "/settings", tab: null },
];

const pageNav = () => screen.getByRole("navigation", { name: "Pages" });
const currentLinks = (container: HTMLElement) =>
  within(container)
    .queryAllByRole("link")
    .filter(link => link.getAttribute("aria-current") === "page")
    .map(link => link.textContent);
