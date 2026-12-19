// @vitest-environment jsdom
import { describe, it, expect } from "vitest";
import { render } from "@testing-library/react";
import type { GovernanceTracking } from "@scoutui/web-shared";
import { TrackingReadout } from "@/components/dashboards/tracking-rows";

function entry(over: Partial<GovernanceTracking>): GovernanceTracking {
  return {
    id: "migration:r1",
    kind: "migration",
    record: {} as never,
    recordIds: ["r1"],
    name: "Migration: OldButton → new-ds",
    from: [{ grain: "component", targetPackage: "old-ds", targetExport: "OldButton" }],
    fromLabel: "OldButton · old-ds",
    fromCount: null,
    toLabel: "new-ds/Button",
    config: { scope: { kind: "all" }, cohorts: [], chartType: "trend", metric: "count" },
    series: [],
    lines: null,
    coverage: { total: 1, repoIds: ["checkout"], points: [] },
    active: true,
    remaining: 5,
    progress: 0.5,
    change: {},
    ...over,
  };
}

describe("TrackingReadout", () => {
  it.each([
    [{}, { delta: 2 }, "50% migrated · 5 left · 2 more since 14 Sep"],
    [{}, { delta: -14, reposAdded: 1 }, "50% migrated · 5 left · 14 fewer since 14 Sep · 1 repo added"],
    [{}, { delta: null }, "50% migrated · 5 left"],
    [{}, null, "50% migrated · 5 left"],
    [{ progress: null, remaining: 0 }, null, "— migrated · 0 left"],
    [{ kind: "retirement" as const, progress: null }, { delta: 0 }, "5 left · no change since 14 Sep"],
  ])("reads %o with the change %o as %s", (over, change, text) => {
    const { container } = render(<TrackingReadout entry={entry(over)} change={change} since="14 Sep" />);
    expect([...(container.firstElementChild?.children ?? [])].map((fact) => fact.textContent)).toEqual(text.split(" · "));
  });
});
