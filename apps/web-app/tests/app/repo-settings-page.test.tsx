// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { notFound, redirect } from "next/navigation";
import { afterEach, describe, expect, it, vi } from "vitest";
import RepoSettingsPage from "@/app/repos/[repoId]/settings/page";

const identity = vi.hoisted(() => ({
  kind: "person", userId: "u1", email: "ana@example.com", name: null, role: "admin" as "viewer" | "editor" | "admin", roleSource: "people",
}));
const repoSettings = vi.hoisted(() => vi.fn(async () => ({ scanCount: 5, token: null }) as { scanCount: number; token: null } | null));

const storage = vi.hoisted(() => ({
  listPackageSources: vi.fn(async () => [
    { packageName: "@example/forms", repoId: "example/forms" },
    { packageName: "@example/ui", repoId: "payloadcms/payload" },
  ]),
  listDeclaredPackages: vi.fn(async () => [
    { packageName: "@example/forms", repoCount: 1 },
    { packageName: "@example/icons", repoCount: 2 },
    { packageName: "@example/tools", repoCount: 0 },
    { packageName: "@example/ui", repoCount: 4 },
  ]),
}));

vi.mock("@/lib/identity", () => ({ identify: async () => identity }));
vi.mock("@/lib/storage", () => ({ getStorage: () => storage }));
vi.mock("@/db/client", () => ({ getPool: () => ({}) }));
vi.mock("@/lib/repo-upload-tokens", () => ({ repoSettings }));
vi.mock("next/navigation", () => ({
  notFound: vi.fn(() => {
    throw new Error("NEXT_NOT_FOUND");
  }),
  redirect: vi.fn((url: string) => {
    throw new Error(`NEXT_REDIRECT ${url}`);
  }),
}));
vi.mock("@/app/repos/repo-actions", () => ({
  createToken: vi.fn(), regenerateToken: vi.fn(), revokeToken: vi.fn(), deleteRepo: vi.fn(), markPackageSource: vi.fn(), unmarkPackageSource: vi.fn(),
}));

const page = () => RepoSettingsPage({ params: Promise.resolve({ repoId: "payloadcms%2Fpayload" }) });

afterEach(() => {
  vi.clearAllMocks();
});

describe("RepoSettingsPage", () => {
  it("sends a Viewer to the repo page without reading the repo's settings", async () => {
    identity.role = "viewer";

    await expect(page()).rejects.toThrow("NEXT_REDIRECT /repos/payloadcms%2Fpayload");
    expect(redirect).toHaveBeenCalledExactlyOnceWith("/repos/payloadcms%2Fpayload");
    expect(repoSettings).not.toHaveBeenCalled();
  });

  it("shows an Editor the CI upload token but not Delete repo", async () => {
    identity.role = "editor";
    render(await page());

    expect(screen.getByRole("heading", { level: 2, name: "CI upload token" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Delete repo" })).toBeNull();
  });

  it("shows an Admin the CI upload token and Delete repo, under a link back to the repo", async () => {
    identity.role = "admin";
    render(await page());

    expect(screen.getByRole("heading", { level: 2, name: "CI upload token" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 2, name: "Delete repo" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "payloadcms/payload" })).toHaveAttribute("href", "/repos/payloadcms%2Fpayload");
    expect(repoSettings).toHaveBeenCalledExactlyOnceWith({}, "payloadcms/payload");
  });

  it("lists the packages the repo is the source of, and suggests the ones it declares that other repos use and no repo is the source of", async () => {
    identity.role = "editor";
    render(await page());

    expect(screen.getByRole("heading", { level: 2, name: "Package source" })).toBeInTheDocument();
    expect(storage.listDeclaredPackages).toHaveBeenCalledExactlyOnceWith("payloadcms/payload");
    expect(screen.getAllByRole("button", { name: /source of/ }).map(button => button.getAttribute("aria-label"))).toEqual([
      "Unmark as the source of @example/ui",
      "Mark as the source of @example/icons",
    ]);
  });

  it("is not found when the dashboard doesn't have the repo", async () => {
    identity.role = "admin";
    repoSettings.mockResolvedValueOnce(null);

    await expect(page()).rejects.toThrow("NEXT_NOT_FOUND");
    expect(notFound).toHaveBeenCalledOnce();
  });
});
