// @vitest-environment jsdom
import { describe, it, expect, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { type CohortSeries, deriveGovernanceTracking, type DigestScan, type GovernanceRecord } from "@scoutui/web-shared";
import { component, packageExport } from "../../../../packages/web-shared/tests/helpers/builders.js";

// The sparkline would pull recharts into jsdom, so it records what it would draw.
const sparklines = vi.hoisted(() => [] as { uid: string; view: { series: CohortSeries[] } }[]);
vi.mock("@/components/dashboards/dashboard-sparkline", () => ({
  DashboardSparkline: (props: (typeof sparklines)[number]) => {
    sparklines.push(props);
    return null;
  },
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

const live = (occurrenceCount: number) =>
  component(packageExport("legacy-ds", "Button"), { stats: { occurrenceCount, fileCount: 1 }, usage: "direct" });

const digests: DigestScan[] = [
  {
    meta: { scanId: "s1", committedAt: "2026-01-01T00:00:00Z", arrivedAt: "2026-01-01T00:00:00Z", repo: { id: "r1" } },
    components: [
      // Still in use at the latest scan -> its migration stays active.
      live(10),
      // Present here, gone by s2 -> its migration reads complete.
      component(packageExport("legacy-ds", "OldThing"), { stats: { occurrenceCount: 5, fileCount: 1 }, usage: "direct" }),
    ],
  },
  {
    meta: { scanId: "s2", committedAt: "2026-01-02T00:00:00Z", arrivedAt: "2026-01-02T00:00:00Z", repo: { id: "r1" } },
    components: [live(4)],
  },
];

const record = (id: string, targetExport: string): GovernanceRecord => ({
  id,
  grain: "component",
  targetPackage: "legacy-ds",
  targetExport,
  disposition: { kind: "superseded", by: { packageName: "@x/new-ds" } },
  createdAt: "2026-01-01T00:00:00Z",
  updatedAt: "2026-01-01T00:00:00Z",
});

const { RepoMigrationsPanel } = await import("@/components/repos/repo-migrations-panel");

describe("RepoMigrationsPanel governance tracking", () => {
  it("shows the empty state when no tracking applies to this repo", () => {
    render(
      <RepoMigrationsPanel
        repoId="r1"
        records={[]}
        tracking={[]}
        notice={null}
        canEdit
      />,
    );

    expect(screen.getByText("No migrations or retirements tracked yet.")).toBeDefined();
    expect(screen.getByText("Mark a component as replaced or retired on the Migrations page to track its progress here.")).toBeDefined();
    expect(screen.getByRole("link", { name: "Open Migrations" }).getAttribute("href")).toBe("/migrations");
    expect(screen.queryByText("Library mix, latest scan")).toBeNull();
    expect(screen.queryByText("Library usage over time")).toBeNull();
    expect(screen.queryByText("No library tags configured.")).toBeNull();
  });

  it("shows someone who can't edit only the empty state's title, with no Open Migrations link", () => {
    render(<RepoMigrationsPanel repoId="r1" records={[]} tracking={[]} notice={null} canEdit={false} />);

    expect(screen.getByText("No migrations or retirements tracked yet.")).toBeDefined();
    expect(screen.queryByText(/Mark a component as replaced/)).toBeNull();
    expect(screen.queryByRole("link", { name: "Open Migrations" })).toBeNull();
  });

  it("shows the empty state when tracking is absent without a preparation notice", () => {
    render(<RepoMigrationsPanel repoId="r1" records={[]} tracking={null} notice={null} canEdit />);

    expect(screen.getByText("No migrations or retirements tracked yet.")).toBeDefined();
    expect(screen.getByRole("link", { name: "Open Migrations" }).getAttribute("href")).toBe("/migrations");
  });

  it("lists the repo's migrations under their package, each with its uses left here and opening its chart for this repo, with no Used in or Edit", () => {
    const done = { ...record("g-done", "OldThing"), disposition: { kind: "superseded" as const, by: { packageName: "@x/other-ds" } } };
    const elsewhere = record("g-elsewhere", "Card");
    const records = [record("g-live", "Button"), done, elsewhere];
    const tracking = deriveGovernanceTracking(records, digests, { kind: "repo", repoId: "r1" });
    render(<RepoMigrationsPanel repoId="r1" records={records} tracking={tracking} notice={null} canEdit />);

    expect(screen.getAllByRole("columnheader").map((h) => h.textContent)).toEqual(["Name", "Replacement", "Migrated", "Uses left", expect.stringMatching(/^Since 1 Jan/)]);
    fireEvent.click(screen.getByRole("button", { name: "Records in legacy-ds" }));
    expect(screen.getByRole("link", { name: /^Button ?, trend$/ })).toHaveAttribute("href", "/charts/migration%3Ag-live?repo=r1");
    const rows = screen.getAllByRole("row").slice(2);
    expect(rows.map((row) => [row.querySelector("th")?.textContent?.trim(), row.children[3]?.textContent])).toEqual([
      ["Button, trend", "4 left"],
      ["OldThing, trend", "None left"],
    ]);
    expect(screen.queryByRole("button", { name: /^Edit / })).toBeNull();
  });

  it("reads a record's share migrated in ink, and draws only its uses left as its trend", () => {
    const moving: DigestScan[] = digests.map((scan) => ({
      ...scan,
      components: [...scan.components, component(packageExport("@x/new-ds", "Button"), { stats: { occurrenceCount: 4, fileCount: 1 }, usage: "direct" })],
    }));
    const records = [record("g-live", "Button")];
    const tracking = deriveGovernanceTracking(records, moving, { kind: "repo", repoId: "r1" });
    sparklines.length = 0;
    render(<RepoMigrationsPanel repoId="r1" records={records} tracking={tracking} notice={null} canEdit />);

    const migrated = screen.getAllByRole("row")[1]?.children[2] as HTMLElement;
    expect(migrated).toHaveTextContent("50% migrated");
    expect(within(migrated).queryAllByText(/./).concat(migrated).some((el) => el.className.includes("text-status-ok"))).toBe(false);
    expect(sparklines.map(({ view }) => view.series.map((series) => [series.role, series.points.map((p) => p.value)]))).toEqual([[["deprecated", [10, 4]]]]);
  });

  it.each([
    { replaced: ["Badge"], message: "No scan of this repo has found a use of Badge · legacy-ds, so there's nothing to migrate." },
    { replaced: ["Badge", "Chip"], message: "No scan of this repo has found a use of a replaced component, so there's nothing to migrate." },
  ])("says there's nothing to migrate when no scan of the repo uses $replaced", ({ replaced, message }) => {
    const unused: DigestScan = {
      meta: { scanId: "s3", committedAt: "2026-01-03T00:00:00Z", arrivedAt: "2026-01-03T00:00:00Z", repo: { id: "r2" } },
      components: replaced.map((name) => component(packageExport("legacy-ds", name), { stats: { occurrenceCount: 0, fileCount: 0 }, usage: "direct" })),
    };
    const records = replaced.map((name) => ({ ...record(`g-${name}`, name), disposition: { kind: "superseded" as const, by: { packageName: `@x/${name}` } } }));
    const tracking = deriveGovernanceTracking(records, [unused], { kind: "repo", repoId: "r2" });
    expect(tracking).toHaveLength(replaced.length);
    render(<RepoMigrationsPanel repoId="r2" records={records} tracking={tracking} notice={null} canEdit />);

    expect(screen.getByText(message)).toBeInTheDocument();
    expect(screen.queryByText("Uses left")).toBeNull();
  });

  it("renders the preparing state in place of the tracking sections when no stored tracking exists", () => {
    render(<RepoMigrationsPanel repoId="r1" records={[]} tracking={null} notice={{ state: "preparing", scans: [], retryable: true }} canEdit />);
    expect(screen.getByRole("status").textContent).toContain("This loads on its own when it's ready.");
    expect(screen.queryByText("Uses left")).toBeNull();
  });

  it("renders the failed state above the stored tracking sections", () => {
    const governance = [record("g-live", "Button")];
    const tracking = deriveGovernanceTracking(governance, digests, { kind: "repo", repoId: "r1" });
    render(<RepoMigrationsPanel repoId="r1" records={governance} tracking={tracking} notice={{ state: "failed", scans: [{ scanId: "s2", repoId: "r1", commit: "0123456789" }], retryable: false }} canEdit />);
    expect(screen.getByText("Numbers may be out of date")).toBeDefined();
    expect(screen.getByText("Uses left")).toBeInTheDocument();
  });
});
