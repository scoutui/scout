// @vitest-environment jsdom
import { beforeEach, describe, it, expect, vi } from "vitest";
import { createEvent, fireEvent, render, screen } from "@testing-library/react";
import { ContextBar } from "@/components/nav/context-bar";
import { ComponentsExplorer } from "@/components/repos/components-explorer";
import { RepoSectionPanel, RepoSections } from "@/components/repos/repo-tabs";

const replace = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", async () => ({
  ...(await import("../helpers/search-params-mock")).searchParamsNavigationMock(),
  useRouter: () => ({ replace, push: replace }),
  usePathname: () => window.location.pathname,
}));

const tabs = () => (
  <>
    <RepoSections repoId="r" />
    <RepoSectionPanel components={<p>Component rows</p>} migrations={<p>Migration rows</p>} />
  </>
);

beforeEach(() => {
  replace.mockClear();
  window.history.replaceState(null, "", "/repos/r?scan=s1");
});

describe("RepoSections", () => {
  it("opens the tab ?tab= names", () => {
    window.history.replaceState(null, "", "/repos/r?tab=migrations");
    render(tabs());
    expect(screen.getByRole("link", { name: "Migrations" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByText("Migration rows")).toBeInTheDocument();
  });

  it("opens the Migrations tab from a link that uses its earlier name, adoption", () => {
    window.history.replaceState(null, "", "/repos/r?tab=adoption");
    render(tabs());
    expect(screen.getByRole("link", { name: "Migrations" })).toHaveAttribute("aria-current", "page");
  });

  it("shows each tab's count beside its name, and no count where there is none", () => {
    const { rerender } = render(<RepoSections repoId="r" counts={{ components: 1234, migrations: 3 }} />);
    expect(screen.getByRole("link", { name: /Components/ })).toHaveTextContent("Components1,234");
    expect(screen.getByRole("link", { name: /Migrations/ })).toHaveTextContent("Migrations3");
    rerender(<RepoSections repoId="r" counts={{ components: 0, migrations: null }} />);
    expect(screen.getByRole("link", { name: /Components/ })).toHaveTextContent("Components0");
    expect(screen.getByRole("link", { name: /Migrations/ }).textContent).toBe("Migrations");
  });

  it("writes a tab switch into ?tab= without asking the server for the page, so Back reopens that tab", () => {
    const { unmount } = render(tabs());
    fireEvent.click(screen.getByRole("link", { name: "Migrations" }));
    expect(screen.getByText("Migration rows")).toBeInTheDocument();
    expect(window.location.search).toBe("?scan=s1&tab=migrations");
    expect(replace).not.toHaveBeenCalled();
    // Back restores this URL and mounts the page again.
    unmount();
    render(tabs());
    expect(screen.getByRole("link", { name: "Migrations" })).toHaveAttribute("aria-current", "page");
  });

  it("leaves a click that opens a new browser tab to the browser", () => {
    render(tabs());
    const click = createEvent.click(screen.getByRole("link", { name: "Migrations" }), { metaKey: true });
    // jsdom can't follow links, so the test stops the click after React has seen it.
    window.addEventListener("click", (e) => { expect(e.defaultPrevented).toBe(false); e.preventDefault(); }, { once: true });
    fireEvent(screen.getByRole("link", { name: "Migrations" }), click);
    expect(screen.getByText("Component rows")).toBeInTheDocument();
    expect.assertions(2);
  });

  it("links to each section from the pages that aren't the repo's own, marking the one it's in", () => {
    render(<RepoSections repoId="acme/web" within="scans" canOpenSettings />);
    expect(screen.getAllByRole("link").map(a => [a.textContent, a.getAttribute("href"), a.getAttribute("aria-current")])).toEqual([
      ["Components", "/repos/acme%2Fweb", null],
      ["Migrations", "/repos/acme%2Fweb?tab=migrations", null],
      ["Scans", "/repos/acme%2Fweb/scans", "page"],
      ["Settings", "/repos/acme%2Fweb/settings", null],
    ]);
  });

  it("keeps the older scan in the links a new browser tab would open", () => {
    render(<RepoSections repoId="r" olderScanId="s1" />);
    expect(screen.getByRole("link", { name: "Components" })).toHaveAttribute("href", "/repos/r?scan=s1");
    expect(screen.getByRole("link", { name: "Migrations" })).toHaveAttribute("href", "/repos/r?scan=s1&tab=migrations");
    expect(screen.getByRole("link", { name: "Scans" })).toHaveAttribute("href", "/repos/r/scans");
  });

  it("marks the section of a page about one thing inside it as current, but not as the page", () => {
    render(<RepoSections repoId="r" within="components" isInside />);
    expect(screen.getByRole("link", { name: "Components" })).toHaveAttribute("aria-current", "true");
  });
});

describe("the repo page's bar", () => {
  it("holds the components' filter, drops it on Migrations, and keeps focus on the section pressed", () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("{}")));
    window.history.replaceState(null, "", "/repos/r");
    render(
      <ComponentsExplorer repoId="r" scanId="S1" source={null} rows={[]} deprecatedTotal={0} diff={null} packages={[]} canEdit migrations={<p>Migration rows</p>}>
        <ContextBar kind="repo" name="r"><RepoSections repoId="r" /></ContextBar>
      </ComponentsExplorer>,
    );
    expect(screen.getByRole("banner")).toContainElement(screen.getByRole("textbox", { name: "Filter components by name" }));
    const migrations = screen.getByRole("link", { name: "Migrations" });
    migrations.focus();
    fireEvent.click(migrations);
    expect(screen.getByText("Migration rows")).toBeInTheDocument();
    expect(screen.queryByRole("textbox", { name: "Filter components by name" })).toBeNull();
    expect(migrations).toHaveFocus();
    vi.unstubAllGlobals();
  });
});
