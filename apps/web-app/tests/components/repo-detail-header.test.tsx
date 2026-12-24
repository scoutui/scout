// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import type { RepoDetail, ScanFinding, ScanSummary } from "@scoutui/web-shared";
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

const scan = (scanId: string, commit: string, ready = true): ScanSummary => ({
  scanId, committedAt: "2026-05-15T12:00:00Z", arrivedAt: "2026-05-15T12:05:00Z", commit, branch: "main", uploadedBy: null, ready,
});
const scans: ScanSummary[] = [scan("S1", "abcdef1234"), scan("S0", "0123456789")];

async function openScanMenu() {
  fireEvent.click(screen.getByRole("button", { name: /^Committed/ }));
  return screen.findByRole("dialog");
}

describe("RepoDetailHeader forge links", () => {
  it("links the remote and the commit on a github remote, each saying it leaves the dashboard", async () => {
    render(<RepoDetailHeader detail={makeDetail({ gitRemote: "git@github.com:elk-zone/elk.git" })} recentScans={[]} />);
    const remote = screen.getByRole("link", { name: "github.com/elk-zone/elk (external link)" });
    const commit = within(await openScanMenu()).getByRole("link", { name: "abcdef1 (external link)" });
    expect(remote).toHaveAttribute("href", "https://github.com/elk-zone/elk");
    expect(commit).toHaveAttribute("href", "https://github.com/elk-zone/elk/commit/abcdef1234");
    for (const link of [remote, commit]) expect(link).not.toHaveAttribute("target");
  });

  it("links the remote from the scan menu too, for the widths where the bar has no room for it", async () => {
    render(<RepoDetailHeader detail={makeDetail({ gitRemote: "git@github.com:elk-zone/elk.git" })} recentScans={[]} />);
    expect(within(await openScanMenu()).getByRole("link", { name: "github.com/elk-zone/elk (external link)" })).toHaveAttribute("href", "https://github.com/elk-zone/elk");
  });

  it("links the remote but leaves the commit as plain mono text on an unknown host", async () => {
    render(<RepoDetailHeader detail={makeDetail({ gitRemote: "https://code.example.com/elk-zone/elk.git" })} recentScans={[]} />);
    expect(screen.getByRole("link", { name: "code.example.com/elk-zone/elk (external link)" })).toHaveAttribute("href", "https://code.example.com/elk-zone/elk");
    await openScanMenu();
    expect(screen.queryByRole("link", { name: /abcdef1/ })).toBeNull();
    expect(screen.getByText("abcdef1")).toBeInTheDocument();
  });

  it("shows no remote and keeps the commit plain when there is no remote", async () => {
    render(<RepoDetailHeader detail={makeDetail({ gitRemote: null })} recentScans={[]} />);
    expect(screen.queryByRole("link", { name: /external link/ })).toBeNull();
    const menu = await openScanMenu();
    expect(within(menu).getByText("abcdef1")).toBeInTheDocument();
    expect(within(menu).queryByRole("link", { name: /abcdef1/ })).toBeNull();
  });

  it("links each scan's commit in the scan menu the same way", async () => {
    render(<RepoDetailHeader detail={makeDetail({ gitRemote: "git@github.com:elk-zone/elk.git", scanCount: 2 })} recentScans={scans} />);
    const menu = await openScanMenu();
    expect(within(menu).getByRole("link", { name: "0123456 (external link)" })).toHaveAttribute("href", "https://github.com/elk-zone/elk/commit/0123456789");
  });
});

describe("RepoDetailHeader scan control", () => {
  it("steps back to the previous ready scan, with the step past the latest off", () => {
    render(<RepoDetailHeader detail={makeDetail({ scanCount: 3 })} recentScans={[scans[0] as ScanSummary, scan("S9", "999", false), scans[1] as ScanSummary]} />);
    expect(screen.getByRole("link", { name: "Previous scan" })).toHaveAttribute("href", "/repos/elk-zone%2Felk?scan=S0");
    expect(screen.queryByRole("link", { name: "Next scan" })).toBeNull();
    expect(screen.getByRole("button", { name: /^Committed/ }).nextElementSibling).toBe(screen.getByRole("button", { name: "Next scan" }));
    expect(screen.getByRole("button", { name: "Next scan" })).toBeDisabled();
  });

  it("steps forward from an older scan to the latest's own address, with the step before the first off", () => {
    render(<RepoDetailHeader detail={makeDetail({ scanId: "S0", scanCount: 2 })} recentScans={scans} olderScan />);
    expect(screen.getByRole("link", { name: "Next scan" })).toHaveAttribute("href", "/repos/elk-zone%2Felk");
    expect(screen.queryByRole("link", { name: "Previous scan" })).toBeNull();
    expect(screen.getByRole("button", { name: "Previous scan" })).toBeDisabled();
  });

  it("shows the trigger alone, with no steps, when there's no other ready scan", () => {
    render(<RepoDetailHeader detail={makeDetail()} recentScans={[scans[0] as ScanSummary, scan("S9", "999", false)]} />);
    const group = screen.getByRole("button", { name: /^Committed/ }).closest("[role=group]") as Element;
    expect(group.children).toHaveLength(1);
    expect(screen.queryByRole("link", { name: /scan/i })).toHaveAttribute("href", "/repos/elk-zone%2Felk/scans");
  });

  it("lists the scans, marks the latest and the shown one, then the shown scan's details", async () => {
    render(
      <RepoDetailHeader
        detail={makeDetail({
          scanId: "S0", scanCount: 2, packageCount: 70, scannerVersion: "0.14.2",
          frameworkCounts: [{ kind: "react-component", count: 5 }, { kind: "svelte-component", count: 3 }],
        })}
        recentScans={scans}
        olderScan
      />,
    );
    const menu = await openScanMenu();
    const [latest, shown] = within(menu).getAllByRole("listitem");
    expect(latest).toHaveTextContent("· latest");
    expect(within(shown as HTMLElement).getByRole("link", { current: "page" })).toHaveAttribute("href", "/repos/elk-zone%2Felk?scan=S0");
    expect(within(menu).getByRole("link", { name: /All 2 scans/ })).toHaveAttribute("href", "/repos/elk-zone%2Felk/scans");
    const facts = Object.fromEntries(within(menu).getAllByRole("term").map(dt => [dt.textContent, dt.nextElementSibling?.textContent]));
    expect(facts).toEqual({ Commit: "abcdef1 on main", Changes: "First scan, nothing to compare", Scan: "S0", Packages: "70", Frameworks: "React 5Svelte 3", Scanner: "0.14.2" });
  });

  it("names each scan by the day its commit was made, with both times in its tooltip and the year when it isn't the latest's", async () => {
    const backfill: ScanSummary[] = [
      { ...scan("S2", "2222222"), committedAt: "2026-01-02T09:00:00Z", arrivedAt: "2026-03-01T10:00:00Z" },
      { ...scan("S1", "1111111"), committedAt: "2025-12-14T09:05:00Z", arrivedAt: "2026-03-01T10:00:00Z" },
      { ...scan("S0", "0000000"), committedAt: "2025-12-01T16:30:00Z", arrivedAt: "2026-03-01T10:00:00Z" },
    ];
    render(
      <RepoDetailHeader detail={makeDetail({ scanId: "S1", scanCount: 3, committedAt: "2025-12-14T09:05:00Z", arrivedAt: "2026-03-01T10:00:00Z" })} recentScans={backfill} olderScan />,
    );
    const trigger = screen.getByRole("button", { name: /^Committed/ });
    expect(trigger).toHaveTextContent("Committed 14 Dec 2025");
    expect(trigger).toHaveAttribute("title", "Committed 2025-12-14 09:05 UTC\nScanned 2026-03-01 10:00 UTC");
    expect(screen.getByRole("link", { name: "Previous scan" })).toHaveAttribute("title", "Previous scan, committed 1 Dec 2025");
    expect(screen.getByRole("link", { name: "Next scan" })).toHaveAttribute("title", "Next scan, committed 2 Jan");
    const menu = await openScanMenu();
    const days = within(menu).getAllByRole("listitem").slice(0, 3).map((row) => row.querySelector("[title^=Committed]"));
    expect(days.map((day) => day?.textContent)).toEqual(["2 Jan", "14 Dec 2025", "1 Dec 2025"]);
    expect(days[2]).toHaveAttribute("title", "Committed 2025-12-01 16:30 UTC\nScanned 2026-03-01 10:00 UTC");
  });

  it("adds the time to scans of commits made the same day", async () => {
    const sameDay: ScanSummary[] = [
      { ...scan("S1", "1111111"), committedAt: "2026-05-15T16:30:00Z" },
      { ...scan("S0", "0000000"), committedAt: "2026-05-15T09:05:00Z" },
    ];
    render(<RepoDetailHeader detail={makeDetail({ scanId: "S1", scanCount: 2, committedAt: "2026-05-15T16:30:00Z" })} recentScans={sameDay} />);
    expect(screen.getByRole("button", { name: /^Committed/ })).toHaveTextContent("Committed 15 May, 16:30");
    const menu = await openScanMenu();
    expect(within(menu).getAllByRole("listitem").slice(0, 2).map((row) => row.querySelector("[title^=Committed]")?.textContent)).toEqual(["15 May, 16:30", "15 May, 09:05"]);
  });

  it("names frameworks only when the scan found more than one", async () => {
    render(<RepoDetailHeader detail={makeDetail({ frameworkCounts: [{ kind: "react-component", count: 5 }] })} recentScans={[]} />);
    const menu = await openScanMenu();
    expect(within(menu).getByText("Packages")).toBeInTheDocument();
    expect(within(menu).queryByText("Frameworks")).toBeNull();
  });
});

describe("RepoDetailHeader older scan", () => {
  it("tells screen readers which scan is shown, without a visible notice, only on an older scan", () => {
    const { rerender } = render(<RepoDetailHeader detail={makeDetail({ scanId: "S0" })} recentScans={scans} olderScan />);
    const notice = screen.getByRole("complementary", { name: "Older scan notice" });
    expect(notice).toHaveTextContent(/^Viewing an older scan, committed 15 May, 12:00\. Counts are from that scan\.$/);
    expect(notice).toHaveClass("sr-only");
    rerender(<RepoDetailHeader detail={makeDetail()} recentScans={scans} />);
    expect(screen.queryByRole("complementary", { name: "Older scan notice" })).toBeNull();
  });

  it("puts Back to latest before the scan control from sm up, and on its own line under the bar below sm, only on an older scan", () => {
    const { rerender } = render(<RepoDetailHeader detail={makeDetail({ scanId: "S0", scanCount: 2 })} recentScans={scans} olderScan />);
    const [wide, narrow] = screen.getAllByRole("link", { name: "Back to latest" });
    for (const back of [wide, narrow]) expect(back).toHaveAttribute("href", "/repos/elk-zone%2Felk");
    expect(wide).toHaveClass("max-sm:hidden");
    expect(wide?.nextElementSibling).toContainElement(screen.getByRole("button", { name: /^Committed/ }));
    expect(narrow).toHaveClass("sm:hidden");
    expect(narrow?.parentElement?.previousElementSibling).toContainElement(screen.getByRole("heading", { level: 1 }));
    rerender(<RepoDetailHeader detail={makeDetail({ scanCount: 2 })} recentScans={scans} />);
    expect(screen.getByRole("button", { name: /^Committed/ })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Back to latest" })).toBeNull();
  });
});

describe("RepoDetailHeader gaps", () => {
  const findings: ScanFinding[] = [
    { kind: "not-imported", count: 11, examples: [{ text: "VDropdown", count: 8 }], more: 0 },
    { kind: "passed-in", count: 7, examples: [{ text: "Icon", count: 7 }], more: 0 },
  ];

  it("says some uses may be missing, and the button shows one row per kind of gap", () => {
    render(<RepoDetailHeader detail={makeDetail({ findings })} recentScans={[]} />);
    expect(screen.getByText("Some uses may be missing")).toBeInTheDocument();
    const button = screen.getByRole("button", { name: "See 2 gaps" });
    expect(button).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("list", { name: "What this scan couldn't see" })).toBeNull();
    fireEvent.click(button);
    expect(button).toHaveAttribute("aria-expanded", "true");
    const list = screen.getByRole("list", { name: "What this scan couldn't see" });
    expect(button).toHaveAttribute("aria-controls", list.id);
    expect(within(list).getAllByRole("listitem")).toHaveLength(2);
  });

  it("says nothing about gaps when the scan reported none", () => {
    render(<RepoDetailHeader detail={makeDetail({ findings: [] })} recentScans={[]} />);
    expect(screen.getByRole("heading", { level: 1, name: "elk-zone/elk" })).toBeInTheDocument();
    expect(screen.queryByText("Some uses may be missing")).toBeNull();
    expect(screen.queryByRole("button", { name: /gap/ })).toBeNull();
  });
});

describe("RepoDetailHeader without a composition bar", () => {
  it("renders no composition bar for a repo with external and local components", () => {
    const { container } = render(
      <RepoDetailHeader detail={makeDetail({ externalComponentCount: 304, localComponentCount: 1575 })} recentScans={[]} />,
    );
    // Anchor: the header itself rendered, so the absences below can fail.
    expect(screen.getByRole("heading", { level: 1, name: "elk-zone/elk" })).toBeInTheDocument();
    expect(screen.queryByRole("img")).toBeNull();
    expect(container.querySelector(".bg-viz-primary")).toBeNull();
    expect(screen.queryByText(/from packages|tag a library/)).toBeNull();
  });
});

describe("RepoDetailHeader settings", () => {
  it("shows a Settings link to someone who can open the repo's settings and to nobody else", () => {
    const { rerender } = render(<RepoDetailHeader detail={makeDetail()} recentScans={[]} canOpenSettings />);
    expect(screen.getByRole("link", { name: "Settings" })).toHaveAttribute("href", "/repos/elk-zone%2Felk/settings");
    rerender(<RepoDetailHeader detail={makeDetail()} recentScans={[]} canOpenSettings={false} />);
    expect(screen.queryByRole("link", { name: "Settings" })).toBeNull();
  });
});
