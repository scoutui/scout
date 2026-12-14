// @vitest-environment jsdom
import { beforeEach, describe, it, expect, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { RepoTabs } from "@/components/repos/repo-tabs";

const replace = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", async () => ({
  ...(await import("../helpers/search-params-mock")).searchParamsNavigationMock(),
  useRouter: () => ({ replace, push: replace }),
  usePathname: () => window.location.pathname,
}));

const tabs = () => <RepoTabs components={<p>Component rows</p>} migrations={<p>Migration rows</p>} />;

beforeEach(() => {
  replace.mockClear();
  window.history.replaceState(null, "", "/repos/r?scan=s1");
});

describe("RepoTabs", () => {
  it("opens the tab ?tab= names", () => {
    window.history.replaceState(null, "", "/repos/r?tab=migrations");
    render(tabs());
    expect(screen.getByRole("tab", { name: "Migrations" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByText("Migration rows")).toBeInTheDocument();
  });

  it("opens the Migrations tab from a link that uses its earlier name, adoption", () => {
    window.history.replaceState(null, "", "/repos/r?tab=adoption");
    render(tabs());
    expect(screen.getByRole("tab", { name: "Migrations" })).toHaveAttribute("aria-selected", "true");
  });

  it("shows each tab's count beside its name, and no count where there is none", () => {
    const { rerender } = render(<RepoTabs components={null} migrations={null} componentCount={1234} migrationCount={3} />);
    expect(screen.getByRole("tab", { name: /Components/ })).toHaveTextContent("Components1,234");
    expect(screen.getByRole("tab", { name: /Migrations/ })).toHaveTextContent("Migrations3");
    rerender(<RepoTabs components={null} migrations={null} componentCount={0} migrationCount={null} />);
    expect(screen.getByRole("tab", { name: /Components/ })).toHaveTextContent("Components0");
    expect(screen.getByRole("tab", { name: /Migrations/ }).textContent).toBe("Migrations");
  });

  it("writes a tab switch into ?tab= without asking the server for the page, so Back reopens that tab", () => {
    const { unmount } = render(tabs());
    fireEvent.click(screen.getByRole("tab", { name: "Migrations" }));
    expect(screen.getByText("Migration rows")).toBeInTheDocument();
    expect(window.location.search).toBe("?scan=s1&tab=migrations");
    expect(replace).not.toHaveBeenCalled();
    // Back restores this URL and mounts the page again.
    unmount();
    render(tabs());
    expect(screen.getByRole("tab", { name: "Migrations" })).toHaveAttribute("aria-selected", "true");
  });
});
