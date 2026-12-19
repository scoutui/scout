// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import type { CrossRepoComponentDetail } from "@scoutui/web-shared";
import { CrossRepoHeader } from "@/components/components-tab/cross-repo-header";

const detail: CrossRepoComponentDetail = {
  componentId: "c", packageName: "@example/ui", displayName: "Button", kind: "react-component", scope: "external",
  repoCount: 1, totalOccurrences: 1, distinctVersionCount: 1, versionRange: { oldest: "1.0.0", newest: "1.0.0" }, deprecatedAnywhere: false,
  migrationStatus: { status: "active" }, governedByRecordId: null,
  usages: [{ repoId: "shop", version: "1.0.0", occurrenceCount: 1, deprecated: false, committedAt: "2026-05-15T10:00:00Z" }],
};

describe("CrossRepoHeader", () => {
  it("counts a single use as `1 use`", () => {
    render(<CrossRepoHeader detail={detail} />);
    expect(screen.getByText("1 use")).toBeInTheDocument();
  });

  it("shows the oldest to the newest version in the meta line", () => {
    render(<CrossRepoHeader detail={{ ...detail, distinctVersionCount: 3, versionRange: { oldest: "1.0.0", newest: "2.4.1" } }} />);
    expect(screen.getByTitle("3 versions")).toHaveTextContent("1.0.0 – 2.4.1");
  });

  it("leads back to the component's package, and to no page for a component with none", () => {
    const { unmount } = render(<CrossRepoHeader detail={detail} />);
    expect(screen.getAllByRole("link").map((a) => a.getAttribute("href"))).toEqual(["/packages", "/packages/%40example%2Fui"]);
    unmount();
    render(<CrossRepoHeader detail={{ ...detail, packageName: null, scope: "local" }} />);
    expect(screen.queryByRole("link")).toBeNull();
  });

  it("badges a component deprecated in any repo as Deprecated beside its name, with no count of the repos", () => {
    const deprecated: CrossRepoComponentDetail = { ...detail, deprecatedAnywhere: true, usages: detail.usages.map((u) => ({ ...u, deprecated: true })) };
    const { unmount } = render(<CrossRepoHeader detail={deprecated} />);
    const badge = screen.getByText("Deprecated");
    expect(badge).toHaveAttribute("data-slot", "badge");
    expect(badge.parentElement).toContainElement(screen.getByRole("heading", { level: 1, name: "Button" }));
    expect(screen.queryByText(/deprecated in/)).toBeNull();
    unmount();
    render(<CrossRepoHeader detail={detail} />);
    expect(screen.getByRole("heading", { level: 1, name: "Button" })).toBeInTheDocument();
    expect(screen.queryByText("Deprecated")).toBeNull();
  });
});
