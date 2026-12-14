// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { StorageDriver } from "@scoutui/web-shared";
import PackagesPage from "@/app/packages/page";
import type { Role } from "@/lib/access";

const packageRow = (packageName: string) => ({
  packageName,
  consumerCount: 1,
  componentCount: 1,
  totalOccurrences: 1,
  deprecatedCount: 0,
  distinctVersionCount: 1,
  versionRange: { oldest: "1.0.0", newest: "1.0.0" },
});

let packageNames: string[] = [];
const storage = {
  async withReadSnapshot<T>(read: (snapshot: StorageDriver) => Promise<T>) { return read(this as unknown as StorageDriver); },
  skippedScans: () => ({ fallbacks: [], gaps: [] }),
  listPackages: async () => packageNames.map(packageRow),
  listTags: async () => [],
  getStoredRegistry: async () => null,
};
vi.mock("@/lib/storage", () => ({ getStorage: () => storage }));
let role: Role = "editor";
vi.mock("@/lib/identity", () => ({
  identify: async () => ({ kind: "person", userId: "u1", email: "ana@example.com", name: null, role, roleSource: "people" }),
}));
let explorerCanEdit: boolean | undefined;
vi.mock("@/components/packages/packages-explorer", () => ({
  PackagesExplorer: ({ canEdit }: { canEdit: boolean }) => {
    explorerCanEdit = canEdit;
    return null;
  },
}));
vi.mock("@/app/packages/tag-actions", () => ({ saveTag: vi.fn(), deleteTag: vi.fn() }));
vi.mock("next/navigation", async () => ({
  ...(await import("../helpers/search-params-mock")).searchParamsNavigationMock(),
  useRouter: () => ({ refresh: vi.fn() }),
}));
vi.stubEnv("DATABASE_URL", "");

describe("PackagesPage", () => {
  afterEach(() => {
    role = "editor";
    window.history.replaceState(null, "", "/packages");
  });

  it.each([
    [["@example/button"], "1 package"],
    [["@example/button", "@example/card"], "2 packages"],
  ])("counts %j as %s", async (names, count) => {
    packageNames = names;
    render(await PackagesPage());
    expect(screen.getByText(count, { exact: true })).toBeInTheDocument();
  });

  it("tells the package list that an Editor can edit and a Viewer can't", async () => {
    packageNames = ["@example/button"];
    explorerCanEdit = undefined;
    render(await PackagesPage());
    expect(explorerCanEdit).toBe(true);
    role = "viewer";
    render(await PackagesPage());
    expect(explorerCanEdit).toBe(false);
  });

  it("opens the tag editor at ?tab=tags, even with no packages yet", async () => {
    packageNames = [];
    const { unmount } = render(await PackagesPage());
    expect(screen.getByRole("tab", { name: "Packages" })).toHaveAttribute("aria-selected", "true");
    expect(screen.queryByRole("button", { name: "Add tag" })).toBeNull();
    unmount();
    window.history.replaceState(null, "", "/packages?tab=tags");
    render(await PackagesPage());
    expect(screen.getByRole("tab", { name: "Tags" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("button", { name: "Add tag" })).toBeInTheDocument();
  });
});
