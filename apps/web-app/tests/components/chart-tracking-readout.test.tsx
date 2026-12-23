// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render } from "@testing-library/react";
import type { GovernanceTracking } from "@scoutui/web-shared";
import { ChartTrackingReadout } from "@/components/dashboards/chart-tracking-readout";

const search = vi.hoisted(() => ({ params: new URLSearchParams() }));
vi.mock("next/navigation", () => ({ useSearchParams: () => search.params }));
afterEach(cleanup);

const year = new Date().getUTCFullYear();
const entry = {
  id: "retirement:r1",
  kind: "retirement",
  record: {} as never,
  recordIds: ["r1"],
  name: "Retirement: OldButton",
  from: [{ grain: "component", targetPackage: "old-ds", targetExport: "OldButton" }],
  fromLabel: "OldButton · old-ds",
  fromCount: null,
  toLabel: null,
  config: { scope: { kind: "all" }, cohorts: [], chartType: "trend", metric: "count" },
  series: [],
  lines: null,
  coverage: { total: 1, repoIds: ["checkout"], points: [] },
  active: true,
  remaining: 5,
  progress: null,
  change: {
    "3m": { since: `${year}-09-14T00:00:00.000Z`, delta: -6, reposAdded: 0 },
    all: { since: `${year - 1}-07-31T00:00:00.000Z`, delta: -20, reposAdded: 2 },
  },
} satisfies GovernanceTracking;

describe("ChartTrackingReadout", () => {
  it.each([
    ["", "3m", "5 left · 6 fewer since 14 Sep"],
    ["", "all", `5 left · 20 fewer since 31 Jul ${year - 1} · 2 repos added`],
    ["?range=3m", "all", "5 left · 6 fewer since 14 Sep"],
    ["?range=all", "3m", `5 left · 20 fewer since 31 Jul ${year - 1} · 2 repos added`],
    ["?range=6m", "3m", "5 left"],
  ])("with the link's search %j and the page's range %s, reads %s", (query, range, text) => {
    search.params = new URLSearchParams(query);
    const { container } = render(<ChartTrackingReadout entry={entry} range={range as "3m" | "all"} />);
    expect([...(container.firstElementChild?.children ?? [])].map((fact) => fact.textContent)).toEqual(text.split(" · "));
  });
});
