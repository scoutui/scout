import { describe, expect, it } from "vitest";
import type { DeprecatedRise } from "@/lib/new-deprecated-uses";
import { webhookPayload } from "@/lib/webhook-payload";

function payload(over: Partial<DeprecatedRise> = {}, { files = [] as [string, string[]][], gitRemote = null as string | null, dashboardUrl = null as string | null } = {}) {
  const uses = {
    repoId: "acme/web", gitRemote, scanId: "after", commit: "b", baselineScanId: "before", baselineCommit: "a",
    migrations: [{
      recordId: "legacy", displayName: "LegacyButton", packageName: "@acme/legacy", uses: 2, rise: 2, topComponentId: "legacy",
      status: { status: "retired" as const, reason: "Unused" }, ...over,
    }],
  };
  return webhookPayload({ message: "new-deprecated-uses", uses, files: new Map(files) }, { at: new Date("2026-12-14T09:12:00Z"), test: false, dashboardUrl });
}

describe("webhookPayload", () => {
  it("names only the package for a record on a whole package, and for a replacement that's a whole package", () => {
    const status = { status: "superseded" as const, by: { packageName: "@acme/ui" } };
    expect(payload({ displayName: "@acme/legacy", status }).data.migrations).toEqual([
      expect.objectContaining({ package: "@acme/legacy", name: null, status: "superseded", replacement: { package: "@acme/ui", name: null } }),
    ]);
  });

  it("lists at most 100 of a migration's files and counts them all, and gives null for files that couldn't be read", () => {
    const paths = Array.from({ length: 101 }, (_, index) => `src/${index}.tsx`);
    expect(payload({}, { files: [["legacy", paths]] }).data.migrations).toEqual([expect.objectContaining({ files: paths.slice(0, 100), fileCount: 101 })]);
    expect(payload().data.migrations).toEqual([expect.objectContaining({ files: null, fileCount: null })]);
  });

  it("gives null for the links without a dashboard URL or a remote", () => {
    expect(payload().data).toMatchObject({ changesUrl: null, commitsUrl: null });
    expect(payload({}, { gitRemote: "git@github.com:acme/web.git", dashboardUrl: "https://scout.acme.example/" }).data).toMatchObject({
      changesUrl: "https://scout.acme.example/repos/acme%2Fweb?scan=after&changed=true&deprecated=true",
      commitsUrl: "https://github.com/acme/web/compare/a...b",
    });
  });
});
