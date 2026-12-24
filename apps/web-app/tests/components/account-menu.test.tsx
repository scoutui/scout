// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { readdirSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import type { Identity, Person } from "@/lib/access";

const nav = vi.hoisted(() => ({ pathname: "/repos" }));
vi.mock("next-auth/react", () => ({ signOut: vi.fn() }));
vi.mock("next/navigation", () => ({ usePathname: () => nav.pathname }));

import { signOut } from "next-auth/react";
import { AccountMenu } from "@/components/auth/account-menu";
import { TopTabs } from "@/components/nav/top-tabs";
import { PageHeader } from "@/components/ui/page-header";
import { ThemeProvider } from "@/components/theme/theme-provider";

const admin: Person = { kind: "person", userId: "ana", email: "ana@example.com", name: "Ana Ruiz", role: "admin", roleSource: "people" };

const renderAccount = (identity: Identity) =>
  render(
    <ThemeProvider>
      <AccountMenu identity={identity} />
    </ThemeProvider>,
  );

describe("AccountMenu", () => {
  beforeEach(() => {
    nav.pathname = "/repos";
    window.localStorage.clear();
  });

  it("shows an Admin their name, email and role, a Settings link, and signs them out", async () => {
    renderAccount(admin);
    fireEvent.click(screen.getByRole("button", { name: "Account" }));
    expect(await screen.findByText("Ana Ruiz")).toBeInTheDocument();
    expect(screen.getByText("ana@example.com")).toBeInTheDocument();
    expect(screen.getByRole("menuitem", { name: "Settings" })).toHaveAttribute("href", "/settings");
    fireEvent.click(screen.getByRole("menuitem", { name: "Sign out" }));
    expect(signOut).toHaveBeenCalledExactlyOnceWith({ callbackUrl: "/login" });
  });

  it("shows the role under the email, with the name, not as a group of its own", async () => {
    renderAccount(admin);
    fireEvent.click(screen.getByRole("button", { name: "Account" }));
    const role = await screen.findByText("Admin");
    expect(role.parentElement).toHaveTextContent("Ana Ruizana@example.comAdmin");
    expect(screen.queryByRole("group", { name: "Admin" })).toBeNull();
  });

  it("closes the menu when Settings is clicked", async () => {
    renderAccount(admin);
    fireEvent.click(screen.getByRole("button", { name: "Account" }));
    const settings = await screen.findByRole("menuitem", { name: "Settings" });
    document.addEventListener("click", event => event.preventDefault(), { once: true });
    fireEvent.click(settings);
    await waitFor(() => expect(screen.queryByRole("menu")).toBeNull());
  });

  it.each([
    { pathname: "/settings", current: "page" },
    { pathname: "/repos", current: null },
  ])("marks Settings as the current page on $pathname: $current", async ({ pathname, current }) => {
    nav.pathname = pathname;
    renderAccount(admin);
    fireEvent.click(screen.getByRole("button", { name: "Account" }));
    expect((await screen.findByRole("menuitem", { name: "Settings" })).getAttribute("aria-current")).toBe(current);
  });

  it("offers an Editor no Settings link", async () => {
    renderAccount({ ...admin, role: "editor" });
    fireEvent.click(screen.getByRole("button", { name: "Account" }));
    expect(await screen.findByText("Editor")).toBeInTheDocument();
    expect(screen.getByRole("menuitem", { name: "Sign out" })).toBeInTheDocument();
    expect(screen.queryByRole("menuitem", { name: "Settings" })).toBeNull();
  });

  it("gives a guest a button that flips the theme, and goes back to following the system on its own theme", () => {
    renderAccount({ kind: "guest" });
    const flip = screen.getByRole("button", { name: "Switch between light and dark" });
    fireEvent.click(flip);
    expect(document.documentElement).toHaveClass("dark");
    expect(window.localStorage.getItem("theme")).toBe("dark");
    fireEvent.click(flip);
    expect(document.documentElement).not.toHaveClass("dark");
    expect(window.localStorage.getItem("theme")).toBe("system");
    expect(screen.queryByRole("button", { name: "Account" })).toBeNull();
  });

  it("ticks only the theme you picked, and picks another", async () => {
    renderAccount(admin);
    fireEvent.click(screen.getByRole("button", { name: "Account" }));
    const themes = await screen.findAllByRole("menuitemradio");
    expect(themes.map(t => [t.textContent, t.getAttribute("aria-checked")])).toEqual([
      ["System", "true"],
      ["Light", "false"],
      ["Dark", "false"],
    ]);
    fireEvent.click(screen.getByRole("menuitemradio", { name: "Dark" }));
    await waitFor(() => expect(screen.getByRole("menuitemradio", { name: "Dark" })).toHaveAttribute("aria-checked", "true"));
    expect(screen.getByRole("menuitemradio", { name: "System" })).toHaveAttribute("aria-checked", "false");
    expect(window.localStorage.getItem("theme")).toBe("dark");
  });

  it.each([
    { name: "Ana Ruiz", email: "ana@example.com", initials: "AR" },
    { name: null, email: "sam@example.com", initials: "S" },
  ])("shows $initials on the button for $email", ({ name, email, initials }) => {
    renderAccount({ ...admin, name, email });
    expect(screen.getByRole("button", { name: "Account" }).textContent).toBe(initials);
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
