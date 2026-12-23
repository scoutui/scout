// @vitest-environment jsdom
import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import SettingsPage from "@/app/settings/page";

const listDestinations = vi.hoisted(() => vi.fn(async (): Promise<{ failedAt: string | null }[]> => []));
vi.mock("next/navigation", async () => ({
  ...(await import("../helpers/search-params-mock")).searchParamsNavigationMock(),
  redirect: vi.fn(),
}));
vi.mock("@/lib/identity", () => ({
  identify: async () => ({ kind: "person", userId: "u1", email: "ana@example.com", name: null, role: "admin", roleSource: "people" }),
}));
vi.mock("@/db/client", () => ({ getPool: () => ({}) }));
vi.mock("@/components/settings/people-table", () => ({ PeopleTable: () => null }));
vi.mock("@/components/settings/notifications", () => ({ Notifications: () => null }));
vi.mock("@/lib/notification-destinations", () => ({ listDestinations }));
vi.mock("@/lib/storage", () => ({ getStorage: () => ({ listRepoIds: async () => [] }) }));
vi.mock("@/lib/people", () => ({
  listPeople: async () => [],
  listRoleChanges: async () => [
    { id: "r1", changedAt: "2026-10-02T00:00:00.000Z", actorEmail: "ana@example.com", subjectEmail: "bo@example.com", fromRole: "viewer", toRole: "editor" },
    { id: "r0", changedAt: "2025-09-30T09:05:00.000Z", actorEmail: "ana@example.com", subjectEmail: "sam@example.com", fromRole: "viewer", toRole: null },
  ],
}));
vi.mock("@/lib/scan-removal", () => ({
  listRemovals: async () => [
    { id: "d1", removedAt: "2026-10-03T00:00:00.000Z", actorEmail: "ana@example.com", repoId: "web-app", commitSha: null, scanCount: 4 },
    { id: "d0", removedAt: "2026-10-01T00:00:00.000Z", actorEmail: "ana@example.com", repoId: "web-app", commitSha: "1a2b3c4d5e6f", scanCount: null },
  ],
}));

beforeEach(() => window.history.replaceState(null, "", "/settings"));

describe("SettingsPage", () => {
  it.each([["", "People"], ["?tab=notifications", "Notifications"], ["?tab=audit-log", "Audit log"]])("with %j opens %s", async (query, name) => {
    window.history.replaceState(null, "", `/settings${query}`);
    render(await SettingsPage());
    expect(screen.getByRole("tabpanel", { name })).toBeInTheDocument();
  });

  it.each([[null, "Notifications"], ["2026-10-03T00:00:00.000Z", "Notifications Couldn't send a message"]])(
    "with a last failure of %j names the tab %j", async (failedAt, name) => {
      listDestinations.mockResolvedValueOnce([{ failedAt: null }, { failedAt }]);
      render(await SettingsPage());
      expect(screen.getByRole("tab", { name: /^Notifications/ })).toHaveAccessibleName(name);
    });

  it("lists role changes, people removed, scans removed and repos deleted in the audit log, newest first", async () => {
    render(await SettingsPage());
    fireEvent.click(screen.getByRole("tab", { name: "Audit log" }));

    const auditLog = screen.getByRole("tabpanel", { name: "Audit log" });
    const rows = within(auditLog).getAllByRole("row").slice(1);
    expect(rows.map((row) => within(row).getAllByRole("cell").map((cell) => cell.textContent))).toEqual([
      ["3 Oct 2026, 00:00 UTC", "ana@example.com", "Deleted web-app"],
      ["2 Oct 2026, 00:00 UTC", "ana@example.com", "Made bo@example.com an Editor"],
      ["1 Oct 2026, 00:00 UTC", "ana@example.com", "Removed a scan of web-app (1a2b3c4)"],
      ["30 Sep 2025, 09:05 UTC", "ana@example.com", "Removed sam@example.com"],
    ]);
  });
});
