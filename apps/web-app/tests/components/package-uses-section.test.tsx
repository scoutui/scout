// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { deriveFactScan, type DigestScan } from "@scoutui/web-shared";
import { PackageUsesSection } from "@/components/packages/package-uses-section";
import { packageUses } from "@/lib/package-uses";
import { artifact, component, packageExport, resolvedAt } from "../../../../packages/web-shared/tests/helpers/builders.ts";

const ui = component(packageExport("@example/ui", "Button"));
const icon = component(packageExport("@example/icons", "Icon"));
function scan(repoId: string, day: string, uses: number): DigestScan {
  const at = `2026-06-${day}T00:00:00.000Z`;
  const built = artifact({
    repoId, scanId: `${repoId}-${day}`, scannedAt: at, components: [ui, icon],
    occurrences: [...Array.from({ length: uses }, (_, i) => resolvedAt(ui, "src/App.tsx", i + 1)), resolvedAt(icon, "src/App.tsx", 99)],
  });
  return { ...deriveFactScan(built), meta: { scanId: built.meta.scanId, committedAt: at, arrivedAt: at, repo: { id: repoId } } };
}

describe("a package's uses over time", () => {
  it("counts the change only in repos with an earlier scan, and says how many joined since the start", () => {
    const uses = packageUses("@example/ui", [scan("shop", "01", 10), scan("shop", "05", 14), scan("docs", "08", 30)], []);
    expect(uses).toMatchObject({ now: 44, change: 4, reposAdded: 1, since: "2026-06-01T00:00:00.000Z", changeById: { [ui.id]: 4 } });
    if (!uses) throw new Error("Expected uses");
    render(<PackageUsesSection packageName="@example/ui" uses={uses} canChart />);
    expect(screen.getByRole("region", { name: "Uses" })).toHaveTextContent(/^UsesOpen as chart1 repo added/);
    expect(screen.getByRole("link", { name: "Open as chart" })).toHaveAttribute("href", "/charts/new?package=@example/ui");
  });

  it("offers no chart to someone who can't make one", () => {
    const uses = packageUses("@example/ui", [scan("shop", "01", 10), scan("shop", "05", 10)], []);
    if (!uses) throw new Error("Expected uses");
    render(<PackageUsesSection packageName="@example/ui" uses={uses} canChart={false} />);
    expect(uses).toMatchObject({ now: 10, change: 0 });
    expect(screen.queryByRole("link")).toBeNull();
  });

  it("gives a component never used no change, and one only in a repo with one scan an unknown one", () => {
    const unused = component(packageExport("@example/ui", "Card"));
    const fresh = component(packageExport("@example/ui", "Dialog"));
    const [first, second, docs] = [scan("shop", "01", 10), scan("shop", "05", 14), scan("docs", "08", 0)];
    const idle = { ...unused, stats: { occurrenceCount: 0 } };
    const uses = packageUses("@example/ui", [first, { ...second, components: [...second.components, idle] }, { ...docs, components: [{ ...fresh, stats: { occurrenceCount: 3 } }] }], []);
    expect(uses?.changeById).toEqual({ [ui.id]: 4, [unused.id]: 0, [fresh.id]: null });
  });

  it("gives each repo's change, adding up to the total, with an unknown one for a single scan", () => {
    const uses = packageUses("@example/ui", [scan("shop", "01", 10), scan("shop", "05", 14), scan("web", "02", 7), scan("web", "06", 4), scan("docs", "08", 30), scan("gone", "01", 5), scan("gone", "07", 0), scan("never", "01", 0)], []);
    expect(uses?.changeByRepo).toEqual({ shop: 4, web: -3, docs: null, gone: -5 });
    expect(uses?.change).toBe(-4);
  });

  it("has none until a repo that uses the package has two scans", () => {
    expect(packageUses("@example/ui", [scan("shop", "01", 10), scan("docs", "08", 30)], [])).toBeNull();
  });
});
