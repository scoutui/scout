// @vitest-environment jsdom
import { act, fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

const showMoreAuditLog = vi.hoisted(() => vi.fn());
vi.mock("@/app/settings/audit-log-actions", () => ({ showMoreAuditLog }));

import { AuditLog } from "@/components/settings/audit-log";

const at = "2026-10-01T00:00:00.000Z";
const entry = (id: number) => ({ id: `e${id}`, at, removedAt: at, actorEmail: "ana@example.com", repoId: `repo-${id}`, commitSha: null, scanCount: 1 });
const repos = () => screen.getAllByText(/^repo-\d$/).map((repo) => repo.textContent);

describe("AuditLog", () => {
  it("shows more until there are no older entries, then moves focus to the list, and says when it can't", async () => {
    showMoreAuditLog
      .mockResolvedValueOnce({ ok: false, error: "not_authenticated" })
      .mockResolvedValueOnce({ ok: true, entries: [entry(3), entry(2), entry(1)], more: true })
      .mockResolvedValueOnce({ ok: true, entries: [entry(3), entry(2), entry(1), entry(0)], more: false });
    render(<AuditLog latest={{ entries: [entry(3), entry(2)], more: true }} />);
    const showMore = screen.getByRole("button", { name: "Show more" });
    showMore.focus();
    await act(async () => fireEvent.click(showMore));
    expect(screen.getByRole("alert")).toHaveTextContent("Your session has ended. Sign in again to see the audit log.");
    expect(repos()).toEqual(["repo-3", "repo-2"]);

    await act(async () => fireEvent.click(showMore));
    expect(repos()).toEqual(["repo-3", "repo-2", "repo-1"]);
    expect(screen.queryByRole("alert")).toBeNull();
    expect(document.activeElement).toBe(showMore);

    await act(async () => fireEvent.click(showMore));
    expect(repos()).toEqual(["repo-3", "repo-2", "repo-1", "repo-0"]);
    expect(screen.queryByRole("button", { name: "Show more" })).toBeNull();
    expect(document.activeElement).toContainElement(screen.getByRole("table"));
    expect(document.activeElement).not.toBe(document.body);
    expect(showMoreAuditLog.mock.calls).toEqual([[2], [2], [3]]);
  });

  it("says when there are no entries", () => {
    render(<AuditLog latest={{ entries: [], more: false }} />);
    expect(screen.getByText("No changes")).toBeInTheDocument();
  });
});
