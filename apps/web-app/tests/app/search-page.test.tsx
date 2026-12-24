// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ReadModelUnavailableError, type StorageDriver } from "@scoutui/web-shared";
import SearchPage from "@/app/search/page";

let unavailable = false;
const storage = {
  async withReadSnapshot<T>(read: (snapshot: StorageDriver) => Promise<T>) {
    if (unavailable) throw new ReadModelUnavailableError([], "preparing", true);
    return read(this as unknown as StorageDriver);
  },
  skippedScans: () => ({ fallbacks: [], gaps: [] }),
  listComponents: async () => [],
  listPackages: async () => [],
};
vi.mock("@/lib/storage", () => ({ getStorage: () => storage }));
vi.mock("@/db/client", () => ({ getPool: () => ({}) }));
vi.mock("@/lib/read-model-progress", () => ({ getReadModelProgress: async () => [], unavailableScans: () => null, skippedNotices: async () => null }));
vi.mock("next/navigation", async () => ({
  ...(await import("../helpers/search-params-mock")).searchParamsNavigationMock(),
  useRouter: () => ({ refresh: vi.fn() }),
}));
vi.stubEnv("DATABASE_URL", "");

const page = () => SearchPage({ searchParams: Promise.resolve({ q: "button" }) });

describe("SearchPage", () => {
  it("says there is nothing to search before the first scan", async () => {
    render(await page());
    expect(screen.getByRole("heading", { name: "Nothing to search yet." })).toBeTruthy();
  });

  it("keeps its heading while scan data is being prepared", async () => {
    unavailable = true;
    render(await page());
    expect(screen.getByRole("heading", { name: 'Results for "button"' })).toBeTruthy();
  });
});
