// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import type { RepoDetail } from "@scoutui/web-shared";
import { RepoDetailHeader } from "@/components/repos/repo-detail-header";

const nav = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock("next/navigation", async () => ({
  ...(await import("../helpers/search-params-mock")).searchParamsNavigationMock(),
  useRouter: () => nav,
  usePathname: () => window.location.pathname,
}));

function makeDetail(overrides?: Partial<RepoDetail>): RepoDetail {
  return {
    repoId: "elk-zone/elk", gitRemote: null, branch: "main", commit: "abcdef1234",
    committedAt: "2026-05-15T12:00:00Z", scanCount: 1, componentCount: 5,
    externalComponentCount: 3, localComponentCount: 2, packageCount: 2,
    deprecatedCount: 0, totalOccurrences: 9, frameworkCounts: [],
    initialCommit: null, scanId: "S1", arrivedAt: "2026-05-15T12:05:00Z", scannerVersion: "v0",
    delta: null, diff: null, scope: null, findings: [],
    ...overrides,
  };
}

const moved = (deprecated: number) => ({ added: 0, removed: 0, changed: 4, deprecated });

async function facts(overrides: Partial<RepoDetail>) {
  render(<RepoDetailHeader detail={makeDetail(overrides)} recentScans={[]} />);
  fireEvent.click(screen.getByRole("button", { name: /^Committed/ }));
  const menu = await screen.findByRole("dialog");
  return new Map(within(menu).getAllByRole("term").map(dt => [dt.textContent, dt.nextElementSibling as HTMLElement]));
}

describe("RepoDetailHeader scan facts", () => {
  it("reads commit and branch, what changed, then the deprecated count", async () => {
    const shown = await facts({ scanCount: 2, deprecatedCount: 1, delta: moved(0) });
    expect([...shown.keys()].slice(0, 3)).toEqual(["Commit", "Changes", "Deprecated"]);
    expect(shown.get("Commit")).toHaveTextContent("abcdef1 on main");
    expect(shown.get("Changes")).toHaveTextContent("4 changed since previous scan");
    expect(shown.get("Deprecated")).toHaveTextContent("1 in use");
  });

  it("puts the gaps on their own line under the bar, in view without opening the menu", () => {
    const findings = [{ kind: "not-imported" as const, count: 2, examples: [{ text: "AppMenu", count: 2 }], more: 0 }];
    render(<RepoDetailHeader detail={makeDetail({ findings })} recentScans={[]} />);
    const gaps = screen.getByRole("button", { name: "See 1 gap" });
    expect(screen.getByRole("banner")).not.toContainElement(gaps);
    expect(screen.getByRole("banner").parentElement).toContainElement(gaps);
  });

  it("reads a first scan from a null delta, even with no deprecated count", async () => {
    expect((await facts({})).get("Changes")).toHaveTextContent("First scan, nothing to compare");
  });
});

describe("RepoDetailHeader deprecated count", () => {
  // Nested spans can share a text; the innermost (last) match is the one that styles it.
  const exact = (t: string) => screen.getAllByText((_, el) => el?.tagName === "SPAN" && el.textContent === t).at(-1) as HTMLElement;

  it("in warning colour, with fewer than the previous scan in plain ink", async () => {
    await facts({ scanCount: 2, deprecatedCount: 14, delta: moved(-2) });
    expect(exact("14 in use").className).toMatch(/text-status-warn-text/);
    expect(exact("14 in use (−2 since previous scan)")).toBeInTheDocument();
    expect(screen.getByText("−2").className).toBe("font-medium tabular-nums text-foreground");
  });

  it("more than the previous scan in the retirement polarity's red", async () => {
    await facts({ scanCount: 2, deprecatedCount: 14, delta: moved(3) });
    expect(screen.getByText("+3").className).toBe("font-medium tabular-nums text-status-err");
  });

  it("no movement when the count did not move", async () => {
    await facts({ scanCount: 2, deprecatedCount: 14, delta: moved(0) });
    expect(exact("14 in use")).toBeInTheDocument();
    expect(screen.queryByText(/\(/)).toBeNull();
  });

  it("a finished retirement keeps the movement without the warning", async () => {
    const shown = await facts({ scanCount: 2, deprecatedCount: 0, delta: moved(-2) });
    expect(exact("None in use (−2 since previous scan)")).toBeInTheDocument();
    expect(shown.get("Deprecated")?.querySelector(".text-status-warn-text, .text-status-warn, .text-status-err")).toBeNull();
  });

  it("nothing deprecated now or before: no deprecated item at all", async () => {
    await facts({ scanCount: 2, deprecatedCount: 0, delta: moved(0) });
    expect(screen.getByText(/since previous scan/)).toBeInTheDocument();
    expect(screen.queryByText("Deprecated")).toBeNull();
  });
});
