// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import type { ComponentRow } from "@scoutui/web-shared";
import { ComponentsExplorer } from "@/components/repos/components-explorer";

vi.mock("next/navigation", async () =>
  (await import("../helpers/search-params-mock")).searchParamsNavigationMock(),
);

const base: ComponentRow = {
  componentId: "", kind: "react-component", scope: "external", packageName: "@x/lib",
  displayName: "", disambiguator: null, version: "1.0.0", occurrenceCount: 1, fileCount: 1,
  deprecated: false, tags: [],
};
// Most used first: Grew, Same, Fresh.
const rows: ComponentRow[] = [
  { ...base, componentId: "same", displayName: "Same", occurrenceCount: 4 },
  { ...base, componentId: "grew", displayName: "Grew", occurrenceCount: 9 },
  { ...base, componentId: "fresh", displayName: "Fresh", occurrenceCount: 2, packageName: "@y/lib" },
];

const explorer = () => render(<ComponentsExplorer repoId="r1" scanId="S2" source={null} rows={rows} deprecatedTotal={0} diff={null} packages={[]} canEdit />);
const details = () => screen.getByRole("complementary", { name: /^Details for/ });
const rowButton = (name: string) => screen.getByRole("button", { name: `Details for ${name}` });
const selectedParam = () => new URLSearchParams(window.location.search).get("selected");
const at = (search: string) => window.history.replaceState(null, "", `http://localhost:3000/repos/r1${search}`);

describe("ComponentsExplorer ?selected=", () => {
  beforeEach(() => {
    at("");
    vi.spyOn(window, "matchMedia").mockImplementation((query: string) => ({
      matches: true, media: query, onchange: null,
      addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => false,
    }) as MediaQueryList);
    vi.stubGlobal("fetch", vi.fn(async () => new Response("{}")));
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("opens on the row the URL names, keeping the filters beside it", () => {
    at("?q=e&selected=same");
    explorer();
    expect(details()).toHaveAccessibleName("Details for Same");
    expect(rowButton("Same")).toHaveAttribute("aria-current", "true");
  });

  it("falls back to the first row when the URL names a row the filters remove or the scan lacks", () => {
    at("?package=%40x%2Flib&selected=fresh");
    explorer();
    expect(details()).toHaveAccessibleName("Details for Grew");
  });

  it("falls back to the first row for an id the scan doesn't have", () => {
    at("?selected=gone");
    explorer();
    expect(details()).toHaveAccessibleName("Details for Grew");
  });

  it("writes a clicked row to the URL with replaceState, keeping the other params and adding no history entry", () => {
    at("?q=e");
    explorer();
    const entries = window.history.length;
    fireEvent.click(rowButton("Same"));
    act(() => vi.runOnlyPendingTimers());
    expect(window.location.search).toBe("?q=e&selected=same");
    expect(window.history.length).toBe(entries);
  });

  it("writes a quick run of selections at most once per rest, ending on the last", () => {
    explorer();
    const writes = vi.spyOn(window.history, "replaceState");
    fireEvent.click(rowButton("Same"));
    act(() => vi.advanceTimersByTime(0));
    expect(selectedParam()).toBe("same");
    fireEvent.click(rowButton("Fresh"));
    act(() => vi.advanceTimersByTime(50));
    fireEvent.click(rowButton("Grew"));
    act(() => vi.advanceTimersByTime(50));
    expect(selectedParam()).toBe("same");
    act(() => vi.advanceTimersByTime(100));
    expect(selectedParam()).toBe("grew");
    expect(writes).toHaveBeenCalledTimes(2);
  });

  it("follows a different id the URL brings in later, as Back does", () => {
    at("?selected=same");
    explorer();
    act(() => at("?selected=fresh"));
    expect(details()).toHaveAccessibleName("Details for Fresh");
  });

  it("writes a row whose name is clicked to the URL at once, before its link leaves", () => {
    at("?selected=same");
    explorer();
    act(() => vi.advanceTimersByTime(1000));
    fireEvent.click(rowButton("Same"));
    fireEvent.click(screen.getByRole("link", { name: "Fresh" }));
    expect(selectedParam()).toBe("fresh");
  });

  it("leaves the selection alone when a row's name opens in a new tab", () => {
    at("?selected=same");
    explorer();
    for (const modifier of [{ metaKey: true }, { ctrlKey: true }, { shiftKey: true }]) {
      fireEvent.click(screen.getByRole("link", { name: "Fresh" }), modifier);
    }
    act(() => vi.runOnlyPendingTimers());
    expect(selectedParam()).toBe("same");
    expect(details()).toHaveAccessibleName("Details for Same");
  });
});
