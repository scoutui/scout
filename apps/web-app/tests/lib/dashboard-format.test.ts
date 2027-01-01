import { describe, it, expect } from "vitest";
import {
  dayTickFormatter,
  deltaDirection,
  distinctPaths,
  changeInWords,
  fitEndLabel,
  formatChange,
  formatDayTick,
  formatPct,
  formatMetric,
  formatReposAdded,
  formatScanStamp,
} from "@/lib/dashboard-format";

describe("formatPct", () => {
  it("formats fractions as one-decimal percentages", () => {
    expect(formatPct(0.5)).toBe("50%");
    expect(formatPct(0.123)).toBe("12.3%");
  });
  it("reads 0% for zero", () => {
    expect(formatPct(0)).toBe("0%");
  });
  it("never reads 0% for a tiny non-zero share", () => {
    expect(formatPct(0.0004)).toBe("<0.1%");
  });
  it("drops a redundant trailing .0", () => {
    expect(formatPct(1)).toBe("100%");
    expect(formatPct(0.5)).toBe("50%");
  });
  it("keeps a meaningful decimal", () => {
    expect(formatPct(0.465)).toBe("46.5%");
  });
});

describe("formatMetric", () => {
  it("uses thousands separators for counts", () => {
    expect(formatMetric(1234, "count")).toBe("1,234");
  });
  it("uses percentages for share", () => {
    expect(formatMetric(0.25, "share")).toBe("25%");
  });
});

describe("formatChange", () => {
  it.each([
    [-6, "6 fewer"],
    [2, "2 more"],
    [1234, "1,234 more"],
    [0, "no change"],
    [null, "—"],
  ] as const)("reads %s as %s", (delta, text) => {
    expect(formatChange(delta)).toBe(text);
  });
});

describe("changeInWords", () => {
  it.each([
    [9, "9 more uses left"],
    [1, "1 more use left"],
    [-3, "3 fewer uses left"],
    [-1, "1 fewer use left"],
    [0, "No change in uses left"],
  ] as const)("reads %s as %s", (delta, text) => {
    expect(changeInWords(delta)).toBe(text);
  });
});

describe("formatReposAdded", () => {
  it.each([
    [1, "1 repo added"],
    [3, "3 repos added"],
    [0, null],
  ] as const)("reads %s as %s", (count, text) => {
    expect(formatReposAdded(count)).toBe(text);
  });
});

describe("deltaDirection", () => {
  it.each([
    [-37, "forward"],
    [37, "backward"],
    [1, "backward"],
    [0, "none"],
    [null, "none"],
  ] as const)("reads a change of %s in what is left as %s", (delta, direction) => {
    expect(deltaDirection(delta)).toBe(direction);
  });
});

describe("distinctPaths", () => {
  it("gives no part to a component whose path ends another's, and the folder above it to the other", () => {
    const series = [
      { cohortKey: "component:short", label: "Button · @acme/ui" },
      { cohortKey: "component:long", label: "Button · @acme/ui" },
    ];
    const paths = { "component:short": "ui/Button.tsx", "component:long": "src/ui/Button.tsx" };
    expect([...distinctPaths(series, paths)]).toEqual([["component:long", "src"]]);
  });
});

describe("time-axis labels", () => {
  it("formatDayTick renders the day grammar from epoch ms", () => {
    expect(formatDayTick(Date.parse("2026-07-13T09:00:00.000Z"))).toBe("13 Jul");
  });

  it.each([
    ["no year on ticks in one year", ["2026-02-01", "2026-06-04", "2026-11-13"], ["1 Feb", "4 Jun", "13 Nov"]],
    ["the year on the first tick and the first of each later year", ["2024-11-09", "2024-12-09", "2025-02-01", "2025-11-09", "2026-11-13"], ["9 Nov 2024", "9 Dec", "1 Feb 2025", "9 Nov", "13 Nov 2026"]],
  ])("dayTickFormatter puts %s", (_, days, labels) => {
    const ticks = days.map((day) => Date.parse(`${day}T09:00:00.000Z`));
    expect(ticks.map(dayTickFormatter(ticks))).toEqual(labels);
  });

  it("formatScanStamp renders a deterministic UTC stamp", () => {
    expect(formatScanStamp(Date.parse("2026-07-13T09:05:00.000Z"))).toBe("2026-07-13 · 09:05");
  });
});

describe("fitEndLabel", () => {
  const width = (parts: string[]) => parts.join(" ").length;

  it("leaves lines that fit as they are", () => {
    expect(fitEndLabel([["Button"], ["@example/ui"]], 20, width)).toEqual([["Button"], ["@example/ui"]]);
  });

  it("cuts the middle out of a long name, keeping both ends", () => {
    expect(fitEndLabel([["SkeletonContainerHeader"]], 11, width)).toEqual([["Skele…eader"]]);
  });

  it("shortens the longest part of a line first, and never the deprecated only mark", () => {
    expect(fitEndLabel([["Card", "@example/a-long-package", "deprecated only"]], 36, width)).toEqual([["Card", "@exampl…package", "deprecated only"]]);
  });

  it("stops at the shortest it can cut a name to", () => {
    expect(fitEndLabel([["SkeletonContainerHeader"]], 0, width)).toEqual([["Ske…der"]]);
  });
});
