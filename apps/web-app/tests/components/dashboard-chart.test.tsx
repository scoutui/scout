// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { CohortPoint, CohortSeries, DashboardConfig, DashboardView } from "@scoutui/web-shared";
import { DashboardChart, LinkedDashboardChart } from "@/components/dashboards/dashboard-chart";

const router = vi.hoisted(() => ({ replace: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router, usePathname: () => "/charts/c1", useSearchParams: () => new URLSearchParams("range=3m") }));

const oldButton = { cohortKey: "component:old", label: "OldButton", color: "", role: "deprecated" as const };
const newButton = { cohortKey: "component:new", label: "NewButton", color: "" };
const points: CohortPoint[] = [
  { ...oldButton, value: 30, componentCount: 1 },
  { ...newButton, value: 70, componentCount: 1 },
];
const series: CohortSeries[] = [
  { ...oldButton, points: [{ t: "2026-09-01T00:00:00Z", value: 40 }, { t: "2026-09-02T00:00:00Z", value: 30 }] },
  { ...newButton, points: [{ t: "2026-09-01T00:00:00Z", value: 60 }, { t: "2026-09-02T00:00:00Z", value: 70 }] },
];

const coverage = { total: 1, repoIds: ["checkout"], points: [{ t: "2026-09-01T00:00:00Z", repos: 1 }, { t: "2026-09-02T00:00:00Z", repos: 1 }] };

const charts: Array<[DashboardConfig["chartType"], DashboardView]> = [
  ["trend", { kind: "series", series, coverage }],
  ["stacked-share", { kind: "series", series, coverage }],
  ["table", { kind: "table", points, series, coverage, change: {} }],
  ["bars", { kind: "snapshot", points }],
];

beforeEach(() => {
  window.getSelection()?.removeAllRanges();
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 640, 320));
});

describe("DashboardChart deprecated series", () => {
  it.each(charts)("marks only the deprecated series in a %s chart", (chartType, view) => {
    const config: DashboardConfig = {
      scope: { kind: "all" },
      cohorts: [{ kind: "component", componentId: "old" }, { kind: "component", componentId: "new" }],
      chartType,
      metric: "count",
    };
    const { container } = render(<DashboardChart title="Uses over time" config={config} view={view} />);
    if (chartType === "bars" || chartType === "table") {
      expect(screen.getAllByText("Deprecated").map((word) => word.closest("tr")?.textContent)).toEqual([expect.stringContaining("OldButton")]);
      return;
    }
    const triangles = container.querySelectorAll("svg.lucide-triangle-alert");
    expect(triangles).toHaveLength(1);
    const marked = chartType === "trend" ? screen.getByRole("button", { name: "OldButton deprecated" }) : screen.getByTitle("OldButton").parentElement;
    expect(marked).toContainElement(triangles[0] as unknown as HTMLElement);
  });
});

describe("DashboardChart name", () => {
  it.each(charts.filter(([chartType]) => chartType !== "table" && chartType !== "bars"))("names the %s chart's plot with its title", (chartType, view) => {
    const config: DashboardConfig = { scope: { kind: "all" }, cohorts: [{ kind: "component", componentId: "old" }], chartType, metric: "count" };
    const { container } = render(<DashboardChart title="Migration: OldButton → NewButton" config={config} view={view} />);
    expect(container.querySelector(".recharts-surface > title")?.textContent).toBe("Migration: OldButton → NewButton");
  });
});

const kits = { cohortKey: "tag:t-vue", label: "vue-ui-kits", color: "", role: "deprecated" as const };
const plus = { cohortKey: "package:element-plus", label: "element-plus", color: "" };
const kitPoints: CohortPoint[] = [{ ...kits, value: 51, componentCount: 11 }, { ...plus, value: 32, componentCount: 20 }];
const kitSeries: CohortSeries[] = [
  { ...kits, points: [{ t: "2026-09-01T00:00:00Z", value: 47 }, { t: "2026-09-02T00:00:00Z", value: 51 }] },
  { ...plus, points: [{ t: "2026-09-01T00:00:00Z", value: 32 }, { t: "2026-09-02T00:00:00Z", value: 32 }] },
];
const kitCharts: Array<[DashboardConfig["chartType"], DashboardView]> = [
  ["trend", { kind: "series", series: kitSeries, coverage }],
  ["stacked-share", { kind: "series", series: kitSeries, coverage }],
  ["table", { kind: "table", points: kitPoints, series: kitSeries, coverage, change: {} }],
  ["bars", { kind: "snapshot", points: kitPoints }],
];

describe("DashboardChart deprecated-only series", () => {
  it.each(kitCharts)("names a deprecated-only series as such in a %s chart", (chartType, view) => {
    const config: DashboardConfig = {
      scope: { kind: "all" },
      cohorts: [{ kind: "tag", tagId: "t-vue", deprecatedOnly: true }, { kind: "package", packageName: "element-plus" }],
      chartType,
      metric: "count",
    };
    const { container } = render(<DashboardChart title="Uses over time" config={config} view={view} />);
    const marks = screen.getAllByText("deprecated only");
    expect(marks.length).toBeGreaterThan(0);
    for (const mark of marks) {
      let row = mark.parentElement;
      while (row && !row.textContent?.includes("vue-ui-kits")) row = row.parentElement;
      expect(row?.textContent).not.toContain("element-plus");
    }
    expect(container.textContent).toContain("element-plus");
  });

  it("keeps the last line of a two-line end label above the date labels when its series ends at zero", () => {
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 1180, 320));
    const wide = { cohortKey: "component:wide", label: "Button · @example/a-package-too-long-here", color: "" };
    const config: DashboardConfig = {
      scope: { kind: "all" },
      cohorts: [{ kind: "tag", tagId: "t-vue", deprecatedOnly: true }, { kind: "component", componentId: "wide" }],
      chartType: "trend",
      metric: "count",
    };
    const series: CohortSeries[] = [
      { ...kits, points: [{ t: "2026-09-01T00:00:00Z", value: 12 }, { t: "2026-09-02T00:00:00Z", value: 0 }] },
      { ...wide, points: [{ t: "2026-09-01T00:00:00Z", value: 32 }, { t: "2026-09-02T00:00:00Z", value: 32 }] },
    ];
    const { container } = render(<DashboardChart title="Uses over time" config={config} view={{ kind: "series", series, coverage }} />);
    const mark = screen.getByText("deprecated only", { selector: "tspan" }).closest("text");
    expect(screen.getByRole("button", { name: "vue-ui-kits deprecated only" }).querySelectorAll("text")).toHaveLength(2);
    const dateTops = [...container.querySelectorAll(".recharts-xAxis-tick-labels text")].map((t) => Number(t.getAttribute("y")));
    expect(dateTops.length).toBeGreaterThan(0);
    expect(Number(mark?.getAttribute("y"))).toBeLessThan(Math.min(...dateTops));
  });
});

describe("DashboardChart bars", () => {
  const button = { cohortKey: "component:btn", label: "Button · @example/ui", color: "" };
  const legacy = { cohortKey: "component:old", label: "Button · @example/legacy", color: "", role: "deprecated" as const };
  const local = { cohortKey: "local", label: "Local", color: "" };
  const barPoints: CohortPoint[] = [
    { ...local, value: 50, componentCount: 1 },
    { ...button, value: 150, componentCount: 1 },
    { ...legacy, value: 0, componentCount: 1 },
  ];
  it("lists each bar's uses and its share of them, largest first, in teal, or orange with the word when deprecated", () => {
    const config: DashboardConfig = { scope: { kind: "all" }, cohorts: [{ kind: "local" }], chartType: "bars", metric: "count" };
    render(<DashboardChart title="Uses now" config={config} view={{ kind: "snapshot", points: barPoints }} />);
    const rows = within(screen.getByRole("table", { name: "Uses now" })).getAllByRole("row").slice(1);
    const numbers = (row: HTMLElement) => [...row.querySelectorAll(".tabular-nums")].map((cell) => cell.textContent);
    expect(rows.map((row) => row.querySelector("[title]")?.textContent)).toEqual(["Button@example/ui", "Local", "Button@example/legacyDeprecated"]);
    expect(rows.map(numbers)).toEqual([["150", "75%"], ["50", "25%"], ["0", "0%"]]);
    expect(rows.map((row) => row.querySelector("rect")?.getAttribute("fill"))).toEqual(["var(--viz-primary)", "var(--viz-primary)", "var(--viz-deprecated)"]);
    expect(rows.map((row) => row.querySelector("rect")?.getAttribute("width")?.slice(0, 5))).toEqual(["100%", "33.33", "0%"]);
  });
});

const months = Array.from({ length: 12 }, (_, i) => new Date(Date.UTC(2025, 9 + i, 1)).toISOString());
const monthly = (name: string, value: (i: number) => number): CohortSeries => ({
  cohortKey: `package:${name}`,
  label: name,
  color: "",
  points: months.map((t, i) => ({ t, value: value(i) })),
});
const yearCoverage = { total: 1, repoIds: ["checkout"], points: months.map((t) => ({ t, repos: 1 })) };
const trendOf = (series: CohortSeries[], range?: DashboardConfig["range"]): [DashboardConfig, DashboardView] => [
  {
    scope: { kind: "all" },
    cohorts: series.map((s) => ({ kind: "package" as const, packageName: s.label })),
    chartType: "trend",
    metric: "count",
    ...(range ? { range } : {}),
  },
  { kind: "series", series, coverage: yearCoverage },
];
const oldUi = monthly("old-ui", (i) => (i < 6 ? 600 : 40));
const newUi = monthly("new-ui", (i) => 5 + i);
const yTop = (container: HTMLElement) =>
  Math.max(...[...container.querySelectorAll(".recharts-yAxis-tick-labels text")].map((t) => Number(t.textContent)));
const lines = (container: HTMLElement) => container.querySelectorAll(".recharts-area-curve").length;
const curve = (container: HTMLElement, key: string) => container.querySelector(`.recharts-area-curve[name="${key}"]`);
const strokeOf = (container: HTMLElement, key: string) => curve(container, key)?.getAttribute("stroke");
const tableRow = (name: string) => within(screen.getByRole("table")).getAllByRole("row").find((r) => r.textContent?.startsWith(name)) as HTMLElement;

describe("DashboardChart date range", () => {
  it("offers 3 months, 6 months, 1 year and All once the scans span more than 3 months", () => {
    const [config, view] = trendOf([oldUi, newUi]);
    render(<DashboardChart title="Uses over time" config={config} view={view} range="all" onRangeChange={() => {}} />);
    const group = screen.getByRole("radiogroup", { name: "Date range" });
    expect(within(group).getAllByRole("radio").map((r) => r.closest("label")?.textContent)).toEqual(["3 months", "6 months", "1 year", "All"]);
  });

  it("offers no range while the scans span 3 months or less", () => {
    const [config] = trendOf([oldUi, newUi]);
    render(<DashboardChart title="Uses over time" config={config} view={{ kind: "series", series, coverage }} range="all" onRangeChange={() => {}} />);
    expect(screen.queryByRole("radiogroup", { name: "Date range" })).toBeNull();
  });

  it("rescales the y-axis to the scans inside the range", () => {
    const [config, view] = trendOf([oldUi, newUi]);
    const { container, rerender } = render(<DashboardChart title="Uses over time" config={config} view={view} range="all" onRangeChange={() => {}} />);
    expect(yTop(container)).toBeGreaterThanOrEqual(600);
    rerender(<DashboardChart title="Uses over time" config={config} view={view} range="3m" onRangeChange={() => {}} />);
    expect(yTop(container)).toBeLessThan(100);
  });

  it("reports the picked preset", () => {
    const [config, view] = trendOf([oldUi, newUi]);
    const onRangeChange = vi.fn();
    render(<DashboardChart title="Uses over time" config={config} view={view} range="all" onRangeChange={onRangeChange} />);
    fireEvent.click(screen.getByRole("radio", { name: "6 months" }));
    expect(onRangeChange).toHaveBeenCalledWith("6m");
  });

  it("opens a saved chart at its saved range and keeps a picked range in the link, beside the metric", () => {
    window.history.replaceState(null, "", "http://localhost:3000/charts/c1?metric=count");
    const [config, view] = trendOf([oldUi, newUi], "3m");
    const { container } = render(<LinkedDashboardChart title="Uses over time" pickMetric={false} config={config} view={view} range="3m" />);
    expect(screen.getByRole("radio", { name: "3 months" })).toBeChecked();
    expect(yTop(container)).toBeLessThan(100);
    fireEvent.click(screen.getByRole("radio", { name: "1 year" }));
    expect(new URLSearchParams(window.location.search).get("range")).toBe("1y");
    expect(new URLSearchParams(window.location.search).get("metric")).toBe("count");
    expect(yTop(container)).toBeGreaterThanOrEqual(600);
  });

  it("puts the metric picked in the chart's label in the link, beside the range", async () => {
    const [config, view] = trendOf([oldUi, newUi]);
    render(<LinkedDashboardChart title="Uses over time" pickMetric config={config} view={view} range="3m" />);
    fireEvent.click(screen.getByRole("button", { name: "Show: Uses" }));
    fireEvent.click(await screen.findByRole("menuitemradio", { name: "% of uses" }));
    expect(router.replace).toHaveBeenCalledExactlyOnceWith("/charts/c1?range=3m&metric=share", { scroll: false });
  });

  it.each([
    ["trend", "all", "11 May"],
    ["stacked-share", "all", "11 May"],
    ["trend", "3m", "7 Jun"],
  ] as const)("labels a %s chart's time axis over range %s with its first day, %s, and its last", (chartType, range, first) => {
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
      return this.id === "recharts_measurement_span" ? new DOMRect(0, 0, 6 * (this.textContent?.length ?? 0), 12) : new DOMRect(0, 0, 640, 320);
    });
    const days = Array.from({ length: 120 }, (_, i) => new Date(Date.UTC(2026, 4, 11 + i)).toISOString());
    const daily = (name: string, offset: number): CohortSeries => ({ cohortKey: `package:${name}`, label: name, color: "", points: days.map((t, i) => ({ t, value: i + offset })) });
    const [config] = trendOf([oldUi, newUi]);
    const view: DashboardView = { kind: "series", series: [daily("old-ui", 0), daily("new-ui", 5)], coverage: { total: 1, repoIds: ["checkout"], points: days.map((t) => ({ t, repos: 1 })) } };
    const { container } = render(<DashboardChart title="Uses over time" config={{ ...config, chartType }} view={view} range={range} />);
    const labels = [...container.querySelectorAll(".recharts-xAxis-tick-labels text")].map((t) => {
      const words = [...t.querySelectorAll("tspan")].map((s) => s.textContent);
      return words.length > 0 ? words.join(" ") : t.textContent;
    });
    expect(labels[0]).toBe(first);
    expect(labels.at(-1)).toBe("7 Sep");
  });
});

describe("DashboardChart legend", () => {
  it.each([
    ["a click", (entry: HTMLElement) => fireEvent.click(entry)],
    ["Enter", (entry: HTMLElement) => fireEvent.keyDown(entry, { key: "Enter" })],
    ["Space", (entry: HTMLElement) => fireEvent.keyDown(entry, { key: " " })],
  ])("shows only the line whose name at its end takes %s, and every line again on a second", (_, press) => {
    const [config, view] = trendOf([oldUi, newUi]);
    const { container } = render(<DashboardChart title="Uses over time" config={config} view={view} />);
    const entry = screen.getByRole("button", { name: "new-ui" });
    expect(entry.closest("svg")).not.toBeNull();
    press(entry);
    expect(entry).toHaveAttribute("aria-pressed", "true");
    expect(lines(container)).toBe(1);
    expect(yTop(container)).toBeLessThan(100);
    press(entry);
    expect(entry).toHaveAttribute("aria-pressed", "false");
    expect(lines(container)).toBe(2);
  });

  const names = ["alpha", "bravo", "charlie", "delta", "echo", "foxtrot"];
  const latest = [30, 70, 10, 50, 20, 60];
  const many = names.map((name, n) => monthly(name, (i) => (i === 11 ? (latest[n] ?? 0) : 1)));
  const rowNames = (table: HTMLElement) => within(within(table).getAllByRole("rowgroup")[1] as HTMLElement).getAllByRole("row").map((r) => within(r).getByRole("button").textContent);
  const tickedNames = (table: HTMLElement) => within(within(table).getAllByRole("rowgroup")[1] as HTMLElement).getAllByRole("row").map((r) => r.querySelector("td")?.textContent);

  it("lists five lines in a table, as one chart, and names each at its end", () => {
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 1180, 320));
    const [config, view] = trendOf(many.slice(0, 5));
    const { container } = render(<DashboardChart title="Uses over time" config={config} view={view} />);
    expect(container.querySelectorAll(".recharts-wrapper")).toHaveLength(1);
    expect(rowNames(screen.getByRole("table"))).toHaveLength(5);
    expect([...container.querySelectorAll(".recharts-surface [role=button]")].map((b) => b.getAttribute("aria-label"))).toEqual(names.slice(0, 5));
  });

  const endNames = (container: HTMLElement) => [...container.querySelectorAll(".recharts-surface text:not([text-anchor])")].map((t) => t.textContent).filter((text) => text?.match(/^[a-z]+$/));

  it("names the five ticked lines at their ends beside the tick list, and not as buttons, and follows the ticks", () => {
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 1180, 320));
    const [config, view] = trendOf(many);
    const drawing = (drawn: readonly string[]) => <DashboardChart title="Uses over time" config={config} view={view} lines={drawn.map((name) => `package:${name}`)} />;
    const { container, rerender } = render(drawing(names.slice(0, 5)));
    expect(screen.getAllByRole("checkbox")).toHaveLength(6);
    expect(endNames(container)).toEqual(names.slice(0, 5));
    expect(container.querySelector(".recharts-surface [role=button]")).toBeNull();
    rerender(drawing(names.slice(1)));
    expect(endNames(container).sort()).toEqual(names.slice(1));
  });

  it("shortens a name too long for the column beside the plot, and keeps it in full for hover and screen readers", () => {
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 1180, 320));
    const name = `${"Skeleton".repeat(11)}Fx`;
    const long = { ...monthly("long", () => 3), cohortKey: "component:long", label: name };
    const [config, view] = trendOf([long, newUi]);
    render(<DashboardChart title="Uses over time" config={config} view={view} />);
    const label = screen.getByRole("button", { name });
    expect(label.querySelector("text")?.textContent).toMatch(/^Skeleton.*….*Fx$/);
    expect(label.querySelector("title")).toHaveTextContent(name);
  });

  it.each([
    ["a name that fits", "SkeletonContainerHeader · @example/ui"],
    ["a name too long for a third of the chart's width", `${"Skeleton".repeat(11)}Fx · @example/ui`],
  ] as const)("at 1180px wide, puts %s at its line's end", (_, label) => {
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 1180, 320));
    const long = { ...monthly("long", () => 3), cohortKey: "component:long", label };
    const card = { ...monthly("card", () => 1), cohortKey: "component:card", label: "Card · @example/ui-kit" };
    const [config, view] = trendOf([long, card]);
    render(<DashboardChart title="Uses over time" config={config} view={view} />);
    expect(screen.getAllByRole("button", { name: /^Card/ }).map((b) => b.closest("svg") === null)).toEqual([false]);
  });

  it("names each of up to five lines in full at its end, with its package beside its name", () => {
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 1180, 320));
    const long = { ...monthly("long", () => 3), cohortKey: "component:long", label: "SkeletonHeader · @example/ui" };
    const card = { ...monthly("card", () => 1), cohortKey: "component:card", label: "Card · @example/ui-kit" };
    const [config, view] = trendOf([long, card]);
    const { container } = render(<DashboardChart title="Uses over time" config={config} view={view} />);
    const label = screen.getByRole("button", { name: "SkeletonHeader @example/ui" });
    expect(within(label).getByText("SkeletonHeader")).toBeInTheDocument();
    expect(label.querySelectorAll("text")).toHaveLength(1);
    expect(container.querySelector(".recharts-surface")?.textContent).not.toContain("…");
  });

  it("puts every package on the line beneath its name when one won't fit beside it", () => {
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 1180, 320));
    const wide = { ...monthly("wide", () => 3), cohortKey: "component:wide", label: "Button · @example/a-package-too-long-here" };
    const card = { ...monthly("card", () => 1), cohortKey: "component:card", label: "Card · @example/ui" };
    const [config, view] = trendOf([wide, card]);
    render(<DashboardChart title="Uses over time" config={config} view={view} />);
    const labelLines = (name: string) => [...screen.getByRole("button", { name }).querySelectorAll("text")].map((t) => t.textContent);
    expect(labelLines("Button @example/a-package-too-long-here")).toEqual(["Button", "@example/a-package-too-long-here"]);
    expect(labelLines("Card @example/ui")).toEqual(["Card", "@example/ui"]);
  });

  it("moves a name clear of the one above it, and joins only that name to its line's end, in the line's colour", () => {
    const [config, view] = trendOf([monthly("upper", () => 50), monthly("lower", () => 50)]);
    const { container } = render(<DashboardChart title="Uses over time" config={config} view={view} />);
    expect(screen.getByRole("button", { name: "upper" }).querySelector("polyline")).toBeNull();
    expect(strokeOf(container, "package:lower")).toMatch(/^var\(--viz-/);
    expect(screen.getByRole("button", { name: "lower" }).querySelector("polyline")?.getAttribute("stroke")).toBe(strokeOf(container, "package:lower"));
  });

  it("lights a line while its name at its end has keyboard focus, and opens no tooltip", async () => {
    const [config, view] = trendOf([oldUi, newUi]);
    const { container } = render(<DashboardChart title="Uses over time" config={config} view={view} />);
    fireEvent.focus(screen.getByRole("button", { name: "new-ui" }));
    await waitFor(() => expect(curve(container, "package:old-ui")?.getAttribute("stroke-opacity")).toBe("0.25"));
    expect(curve(container, "package:new-ui")?.getAttribute("stroke-opacity")).toBe("1");
    expect(container.querySelectorAll(".recharts-tooltip-cursor").length).toBe(0);
  });

  it.each([
    [640, "at their ends", false],
    [375, "under the chart", true],
  ] as const)("at %ipx wide, names two lines %s", (width, _, under) => {
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, width, 320));
    const [config, view] = trendOf([oldUi, newUi]);
    render(<DashboardChart title="Uses over time" config={config} view={view} />);
    expect(screen.getAllByRole("button", { name: "new-ui" }).map((b) => b.closest("svg") === null)).toEqual([under]);
  });

  it.each([
    ["names both lines that end level at different days", 3, "new-ui", ["old-ui", "new-ui"]],
    ["names neither of two lines that end level on the same day", 11, "new-ui", []],
    ["leaves out only a name wider than the plot", 11, "x".repeat(60), ["old-ui"]],
  ] as const)("at 375px wide, %s", (_, oldEnd, newName, expected) => {
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 375, 320));
    const ended = monthly("old-ui", () => 10);
    const [config, view] = trendOf([{ ...ended, points: ended.points.slice(0, oldEnd + 1) }, monthly(newName, () => 10)]);
    const { container } = render(<DashboardChart title="Uses over time" config={config} view={view} />);
    const inPlot = [...container.querySelectorAll(".recharts-surface text[text-anchor=end][stroke]")].map((t) => t.textContent);
    expect(inPlot).toEqual(expected);
  });

  it("at 375px wide, keeps the name of a line that ends early inside the plot", () => {
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 375, 320));
    const name = "old-ui-components";
    const ended = monthly(name, () => 10);
    const [config, view] = trendOf([{ ...ended, points: ended.points.slice(0, 2) }, newUi]);
    const { container } = render(<DashboardChart title="Uses over time" config={config} view={view} />);
    const label = [...container.querySelectorAll(".recharts-surface text[text-anchor=end][stroke]")].find((t) => t.textContent === name);
    const plotLeft = Number(container.querySelector(".recharts-cartesian-grid line")?.getAttribute("x1"));
    expect(Number(label?.getAttribute("x")) - plotLeft).toBeGreaterThan(name.length * 5);
  });

  it("at 375px wide, names no ticked line until its table row is hovered", async () => {
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 375, 320));
    const [config, view] = trendOf(many);
    const { container } = render(<DashboardChart title="Uses over time" config={config} view={view} />);
    const surface = container.querySelector(".recharts-surface") as HTMLElement;
    expect(surface.textContent).not.toMatch(new RegExp(names.join("|")));
    fireEvent.mouseEnter(tableRow("charlie"));
    await waitFor(() => expect(within(surface).getByText("charlie")).toBeInTheDocument());
  });

  it("lists six lines in a table, most uses first, as one chart", () => {
    const [config, view] = trendOf(many);
    const { container } = render(<DashboardChart title="Uses over time" config={config} view={view} />);
    expect(container.querySelectorAll(".recharts-wrapper")).toHaveLength(1);
    const table = screen.getByRole("table");
    expect(tickedNames(table)).toEqual(["bravo", "foxtrot", "delta", "alpha", "echo", "charlie"]);
    expect(within(table).getAllByRole("row")[1]).toHaveTextContent("70");
  });

  it("sorts the table by name", () => {
    const [config, view] = trendOf(many);
    render(<DashboardChart title="Uses over time" config={config} view={view} />);
    const table = screen.getByRole("table");
    fireEvent.click(within(table).getByRole("button", { name: "Name" }));
    expect(tickedNames(table)).toEqual(names);
  });

  it("lists two lines in a table with each one's change when the chart has it, in its own column", () => {
    const [config, view] = trendOf([oldUi, newUi]);
    render(<DashboardChart title="Uses over time" config={config} view={view} change={{ all: { "package:old-ui": 72, "package:new-ui": 0 } }} />);
    const rows = within(within(screen.getByRole("table")).getAllByRole("rowgroup")[1] as HTMLElement).getAllByRole("row");
    expect(rows.map((r) => [...r.querySelectorAll("td")].map((td) => [...td.childNodes].map((node) => node.textContent)))).toEqual([
      [["old-ui"], ["40"], ["+72"]],
      [["new-ui"], ["16"], ["0"]],
    ]);
  });

  it.each([
    ["a migration's old component going down green", true, "deprecated", "count", -8, "−8", "text-status-ok"],
    ["a migration's old component going up red", true, "deprecated", "count", 3, "+3", "text-status-err"],
    ["a migration's replacement going up green", true, "successor", "count", 9, "+9", "text-status-ok"],
    ["a migration's replacement going down red", true, "successor", "count", -2, "−2", "text-status-err"],
    ["no change muted", true, "deprecated", "count", 0, "0", "text-muted-foreground"],
    ["a share change too small to show muted", true, "deprecated", "share", -0.0002, "0", "text-muted-foreground"],
    ["a migration's line with no role muted", true, undefined, "count", 5, "+5", "text-muted-foreground"],
    ["a saved chart's deprecated line going down muted", false, "deprecated", "count", -8, "−8", "text-muted-foreground"],
    ["a saved chart's deprecated line going up muted", false, "deprecated", "count", 3, "+3", "text-muted-foreground"],
  ] as const)("shows %s in the Change column", (_, migration, role, metric, delta, text, tone) => {
    const line = { ...monthly("line", () => 10), ...(role ? { role } : {}) };
    const [config, view] = trendOf([line, monthly("other", () => 1)]);
    render(<DashboardChart title="Uses over time" config={{ ...config, metric }} view={view} change={{ all: { "package:line": delta } }} migration={migration} />);
    const cell = within(screen.getByRole("table")).getByRole("button", { name: /line/ }).closest("tr")?.querySelectorAll("td")[2];
    expect(cell).toHaveTextContent(text);
    expect(["text-status-ok", "text-status-err", "text-muted-foreground"].filter((c) => cell?.classList.contains(c))).toEqual([tone]);
  });

  const twoDays = (name: string): CohortSeries => ({ cohortKey: `package:${name}`, label: name, color: "", points: series[0]?.points ?? [] });
  const shortSpan: DashboardView = { kind: "series", series: [twoDays("old-ui"), twoDays("new-ui")], coverage };
  it.each([
    ["3 months", trendOf([oldUi, newUi])[1], "3m", "Change since 1 Jun", "+3"],
    ["6 months", trendOf([oldUi, newUi])[1], "6m", "Change since 1 Mar", "+6"],
    ["1 year, which reaches back past the first scan", trendOf([oldUi, newUi])[1], "1y", "Change since 1 Oct 2025", "+9"],
    ["All", trendOf([oldUi, newUi])[1], "all", "Change since 1 Oct 2025", "+11"],
    ["a saved 3 months over scans that span less, which offers no range", shortSpan, "3m", "Change since 1 Sep", "+3"],
  ] as const)("at %s, heads Change with the day the chart starts, and its year when the chart spans more than one, and shows the change since then", (_, view, range, heading, delta) => {
    const [config] = trendOf([oldUi, newUi]);
    const change = { "3m": { "package:new-ui": 3 }, "6m": { "package:new-ui": 6 }, "1y": { "package:new-ui": 9 }, all: { "package:new-ui": 11 } };
    render(<DashboardChart title="Uses over time" config={config} view={view} range={range} onRangeChange={() => {}} change={change} />);
    const table = screen.getByRole("table");
    const button = within(table).getByRole("button", { name: heading });
    expect(button).toHaveTextContent(heading);
    expect(button).toHaveAttribute("title", heading);
    const row = within(table).getAllByRole("row").find((r) => r.textContent?.startsWith("new-ui"));
    expect(row?.querySelectorAll("td")[2]).toHaveTextContent(delta);
  });

  it("sorts by change from its heading, marks it sorted, and lists lines with nothing to compare last", () => {
    const [config, view] = trendOf([oldUi, newUi, monthly("mid-ui", () => 20)]);
    render(<DashboardChart title="Uses over time" config={config} view={view} change={{ all: { "package:old-ui": 72, "package:new-ui": -5, "package:mid-ui": null } }} />);
    const table = screen.getByRole("table");
    const change = within(table).getByRole("button", { name: "Change since 1 Oct 2025" });
    fireEvent.click(change);
    expect(rowNames(table)).toEqual(["old-ui", "new-ui", "mid-ui"]);
    expect(change.closest("th")).toHaveAttribute("aria-sort", "descending");
    fireEvent.click(change);
    expect(rowNames(table)).toEqual(["new-ui", "old-ui", "mid-ui"]);
    expect(change.closest("th")).toHaveAttribute("aria-sort", "ascending");
  });

  it.each([
    ["the first folder from the end that differs", ["ui/elements/Button.tsx", "ui/fields/Button.tsx"], ["elements", "fields"]],
    ["the first folder that differs above a shared one", ["src/fixed/Toolbar/index.tsx", "src/inline/Toolbar/index.tsx"], ["fixed", "inline"]],
    ["the file names when they differ", ["src/badges/Badge.tsx", "src/badges/StatusBadge.tsx"], ["Badge.tsx", "StatusBadge.tsx"]],
    ["the file names with their folders when one is an index file", ["fields/component/index.tsx", "fields/components/RelationshipComponent.tsx"], ["component/index.tsx", "components/RelationshipComponent.tsx"]],
    ["as many folders as it takes when one alone repeats", ["a/x/Card.tsx", "b/x/Card.tsx", "a/y/Card.tsx"], ["a/x", "b/x", "a/y"]],
  ] as const)("tells same-named components apart under their table rows by %s, and shows nothing under a name no other row has", (_, paths, shown) => {
    const named = (id: string, label: string) => ({ ...monthly(id, () => 1), cohortKey: `component:${id}`, label });
    const same = paths.map((_, i) => named(`same-${i}`, "Card · @acme/ui"));
    const [config, view] = trendOf([...same, named("popup", "Popup · @acme/ui")]);
    const pathOf = Object.fromEntries([...paths.map((path, i) => [`component:same-${i}`, path]), ["component:popup", "ui/overlays/Popup.tsx"]]);
    render(<DashboardChart title="Uses over time" config={config} view={view} change={{ all: {} }} paths={pathOf} />);
    const table = screen.getByRole("table");
    expect(paths.map((path) => within(table).getByTitle(path).textContent)).toEqual(shown);
    expect(within(table).queryByTitle("ui/overlays/Popup.tsx")).toBeNull();
  });

  const twelve = ["bravo", "charlie", "delta", "echo", "foxtrot", "golf", "hotel", "india", "juliet", "kilo", "alpha"].map((name, n) =>
    monthly(`@acme/${name}`, () => 120 - n * 10),
  );
  const toolbar = { ...monthly("toolbar", () => 5), cohortKey: "component:toolbar", label: "Toolbar · @other/kit" };
  twelve.push(toolbar);

  it("lists ten lines with no search box and no Show all", () => {
    const [config, view] = trendOf(twelve.slice(0, 10));
    render(<DashboardChart title="Uses over time" config={config} view={view} />);
    expect(tickedNames(screen.getByRole("table"))).toHaveLength(10);
    expect(screen.queryByRole("searchbox")).toBeNull();
    expect(screen.queryByRole("button", { name: /Show all/ })).toBeNull();
  });

  it("lists the first 10 of 12 lines in the table's sort, every line after Show all, and 10 again after Show fewer", () => {
    const [config, view] = trendOf(twelve);
    render(<DashboardChart title="Uses over time" config={config} view={view} />);
    const table = screen.getByRole("table");
    expect(tickedNames(table)).toEqual(["bravo", "charlie", "delta", "echo", "foxtrot", "golf", "hotel", "india", "juliet", "kilo"].map((n) => `@acme/${n}`));
    fireEvent.click(screen.getByRole("button", { name: "Show all 12" }));
    expect(tickedNames(table)).toHaveLength(12);
    fireEvent.click(screen.getByRole("button", { name: "Show fewer" }));
    expect(tickedNames(table)).toHaveLength(10);
    fireEvent.click(within(table).getByRole("button", { name: "Name" }));
    expect(tickedNames(table)[0]).toBe("@acme/alpha");
  });

  it("finds every line whose component or package name matches the search, past the tenth too, and says when none does", () => {
    const [config, view] = trendOf(twelve);
    render(<DashboardChart title="Uses over time" config={config} view={view} />);
    const table = screen.getByRole("table");
    const search = screen.getByRole("searchbox", { name: "Search series by component or package name" });
    fireEvent.change(search, { target: { value: "TOOLBAR" } });
    expect(tickedNames(table)).toEqual(["Toolbar@other/kit"]);
    fireEvent.change(search, { target: { value: "other/kit" } });
    expect(tickedNames(table)).toEqual(["Toolbar@other/kit"]);
    fireEvent.change(search, { target: { value: "@acme" } });
    expect(tickedNames(table)).toHaveLength(11);
    expect(screen.queryByRole("button", { name: /Show all/ })).toBeNull();
    fireEvent.change(search, { target: { value: "zzz" } });
    expect(screen.getByText(/No series match/)).toHaveTextContent("No series match zzz.");
    fireEvent.click(screen.getByRole("button", { name: "Clear search" }));
    expect(tickedNames(table)).toHaveLength(10);
  });

  it("finds a line by the package its name leaves out", () => {
    const menu = { ...monthly("menu", () => 3), cohortKey: "record:menu", label: "Menu", packageName: "@other/kit" };
    const [config, view] = trendOf([...twelve, menu]);
    render(<DashboardChart title="Uses over time" config={config} view={view} />);
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "@other/kit" } });
    expect(tickedNames(screen.getByRole("table"))).toEqual(["Toolbar@other/kit", "Menu"]);
  });

  const search = (value: string) => fireEvent.change(screen.getByRole("searchbox"), { target: { value } });
  const tickOf = (name: string) => within(tableRow(name)).getByRole("checkbox");
  const drawnNames = (container: HTMLElement) => [...container.querySelectorAll(".recharts-area-curve")].map((c) => c.getAttribute("name"));
  const firstFive = twelve.slice(0, 5).map((s) => s.cohortKey);

  it.each(["toolbar", "zzz", "@acme"])("draws the same lines whatever the search, %s here, finds in the table", (query) => {
    const [config, view] = trendOf(twelve);
    const { container } = render(<DashboardChart title="Uses over time" config={config} view={view} />);
    search(query);
    expect(drawnNames(container)).toEqual(firstFive);
    fireEvent.click(screen.getByRole("button", { name: "Clear search" }));
    expect(drawnNames(container)).toEqual(firstFive);
  });

  it("draws a line ticked inside a search, and keeps it drawn once the search is cleared", () => {
    const [config, view] = trendOf(twelve);
    const { container } = render(<LinkedDashboardChart title="Uses over time" pickMetric={false} config={config} view={view} range="all" />);
    fireEvent.click(tickOf("@acme/charlie"));
    search("toolbar");
    fireEvent.click(tickOf("Toolbar"));
    expect(drawnNames(container)).toContain("component:toolbar");
    fireEvent.click(screen.getByRole("button", { name: "Clear search" }));
    expect(drawnNames(container)).toHaveLength(5);
    expect(drawnNames(container)).toContain("component:toolbar");
  });

  it("draws the ticked lines in series order, whatever order the ticks came in", () => {
    const [config, view] = trendOf(twelve);
    const { container } = render(<LinkedDashboardChart title="Uses over time" pickMetric={false} config={config} view={view} range="all" />);
    fireEvent.click(tickOf("@acme/charlie"));
    fireEvent.click(tickOf("@acme/hotel"));
    fireEvent.click(tickOf("@acme/delta"));
    fireEvent.click(tickOf("@acme/charlie"));
    expect(drawnNames(container)).toEqual(["bravo", "charlie", "echo", "foxtrot", "hotel"].map((name) => `package:@acme/${name}`));
  });

  const strokes = (container: HTMLElement) =>
    Object.fromEntries([...container.querySelectorAll(".recharts-area-curve")].map((c) => [c.getAttribute("name"), c.getAttribute("stroke")]));
  it("keeps each drawn line's colour while another is unticked, and gives a newly ticked line the colour that freed", () => {
    const [config, view] = trendOf(twelve);
    const { container } = render(<LinkedDashboardChart title="Uses over time" pickMetric={false} config={config} view={view} range="all" />);
    const before = strokes(container);
    fireEvent.click(tickOf("@acme/delta"));
    const after = strokes(container);
    expect(Object.keys(after)).toHaveLength(4);
    expect(after).toEqual(Object.fromEntries(Object.keys(after).map((key) => [key, before[key]])));
    fireEvent.click(tickOf("@acme/hotel"));
    expect(strokes(container)["package:@acme/hotel"]).toBe(before["package:@acme/delta"]);
  });

  it("keeps the row of a ticked line past the tenth in the first ten, and lists it in the search only when it matches", () => {
    const [config, view] = trendOf(twelve);
    render(<LinkedDashboardChart title="Uses over time" pickMetric={false} config={config} view={view} range="all" />);
    const table = screen.getByRole("table");
    fireEvent.click(tickOf("@acme/bravo"));
    search("toolbar");
    fireEvent.click(tickOf("Toolbar"));
    search("@acme/charlie");
    expect(tickedNames(table)).toEqual(["@acme/charlie"]);
    fireEvent.click(screen.getByRole("button", { name: "Clear search" }));
    expect(tickedNames(table)).toHaveLength(11);
    expect(tickOf("Toolbar")).toHaveAttribute("aria-checked", "true");
  });

  it.each([
    ["its name", (row: HTMLElement) => within(row).getByRole("button")],
    ["its Uses cell, outside the name", (row: HTMLElement) => row.querySelectorAll("td")[1] as HTMLElement],
  ])("shows only the line whose table row is clicked on %s, and every line again on a second click", (_, target) => {
    const [config, view] = trendOf(many.slice(0, 5));
    const { container } = render(<DashboardChart title="Uses over time" config={config} view={view} />);
    expect(screen.queryByRole("checkbox")).toBeNull();
    fireEvent.click(target(tableRow("delta")));
    expect(within(tableRow("delta")).getByRole("button")).toHaveAttribute("aria-pressed", "true");
    expect(lines(container)).toBe(1);
    fireEvent.click(target(tableRow("delta")));
    expect(within(tableRow("delta")).getByRole("button")).toHaveAttribute("aria-pressed", "false");
    expect(lines(container)).toBe(5);
  });

  it("leaves every line shown when a drag that selects text in a table row ends, and shows only that line on a click while the text stays selected", () => {
    const [config, view] = trendOf(many.slice(0, 5));
    const { container } = render(<DashboardChart title="Uses over time" config={config} view={view} />);
    const uses = tableRow("delta").querySelectorAll("td")[1] as HTMLElement;
    const range = document.createRange();
    range.selectNodeContents(uses);
    window.getSelection()?.addRange(range);
    fireEvent.mouseDown(uses, { clientX: 100, clientY: 10 });
    fireEvent.click(uses, { clientX: 40, clientY: 10, detail: 1 });
    expect(lines(container)).toBe(5);
    fireEvent.mouseDown(uses, { clientX: 40, clientY: 10 });
    fireEvent.click(uses, { clientX: 40, clientY: 10, detail: 1 });
    expect(lines(container)).toBe(1);
    window.getSelection()?.removeAllRanges();
  });
});

describe("DashboardChart components in use", () => {
  const usedIn = (componentId: string, displayName: string, occurrenceCount: number, fileCount: number, disambiguator: string | null = null) => ({ componentId, displayName, occurrenceCount, fileCount, disambiguator });
  const card = [usedIn("card", "Card", 30, 12), usedIn("footer", "Card.Footer", 7, 1), usedIn("body", "Card.Body", 3, 2)];
  const cells = () => within(within(screen.getByRole("table")).getAllByRole("rowgroup")[1] as HTMLElement).getAllByRole("row").map((r) => [...r.querySelectorAll("td")].map((td) => td.textContent));

  it("counts each line's files and links to its component's usage, and lists a line's several components under it in the table's sort", () => {
    const [config, view] = trendOf([oldUi, newUi, monthly("Menu", () => 20)]);
    const used = { repoId: "acme/web", byKey: { "package:old-ui": card, "package:Menu": [usedIn("menu", "Menu", 20, 9)] } };
    render(<DashboardChart title="Uses over time" config={config} view={view} used={used} />);
    expect(cells()).toEqual([["old-ui", "40", "", ""], ["Card", "30", "12", "Open usage of Card"], ["Card.Footer", "7", "1", "Open usage of Card.Footer"], ["Card.Body", "3", "2", "Open usage of Card.Body"], ["Menu", "20", "9", "Open usage of Menu"], ["new-ui", "16", "", ""]]);
    expect(screen.getByRole("link", { name: "Open usage of Menu" })).toHaveAttribute("href", "/repos/acme%2Fweb/components/menu");
    expect(screen.getByRole("link", { name: "Open usage of Card.Footer" })).toHaveAttribute("href", "/repos/acme%2Fweb/components/footer");
    fireEvent.click(screen.getByRole("button", { name: "Name" }));
    expect(cells().map(([name]) => name)).toEqual(["Menu", "new-ui", "old-ui", "Card", "Card.Body", "Card.Footer"]);
  });

  it("shows only a line whose row is clicked, and leaves every line on a click on Open usage", () => {
    const [config, view] = trendOf([monthly("Card", () => 40), newUi]);
    const used = { repoId: "acme/web", byKey: { "package:Card": [usedIn("card", "Card", 40, 12)] } };
    const { container } = render(<DashboardChart title="Uses over time" config={config} view={view} used={used} />);
    const usage = screen.getByRole("link", { name: "Open usage of Card" });
    usage.addEventListener("click", (event) => event.preventDefault());
    fireEvent.click(usage);
    expect(lines(container)).toBe(2);
    fireEvent.click(tableRow("Card"));
    expect(lines(container)).toBe(1);
  });

  it("names a line's one component in a row of its own when the line's name doesn't", () => {
    const [config, view] = trendOf([oldUi]);
    render(<DashboardChart title="Uses over time" config={config} view={view} used={{ repoId: "acme/web", byKey: { "package:old-ui": [usedIn("card", "Card", 40, 12)] } }} />);
    expect(cells()).toEqual([["old-ui", "40", "", ""], ["Card", "40", "12", "Open usage of Card"]]);
  });

  it("lists one line's component in the table, with nothing to show on its own", () => {
    const [config, view] = trendOf([monthly("Tooltip", () => 14)]);
    render(<DashboardChart title="Uses over time" config={config} view={view} used={{ repoId: "acme/web", byKey: { "package:Tooltip": [usedIn("tooltip", "Tooltip", 14, 9)] } }} />);
    expect(cells()).toEqual([["Tooltip", "14", "9", "Open usage of Tooltip"]]);
    expect(within(screen.getByRole("table")).queryByRole("button", { name: /Tooltip/ })).toBeNull();
  });

  it("tells same-named components apart by their paths", () => {
    const [config, view] = trendOf([oldUi]);
    const used = { repoId: "acme/web", byKey: { "package:old-ui": [usedIn("a", "Card", 30, 2, "src/fixed/Card.tsx"), usedIn("b", "Card", 10, 1, "src/inline/Card.tsx")] } };
    render(<DashboardChart title="Uses over time" config={config} view={view} used={used} />);
    expect(cells().map(([name]) => name)).toEqual(["old-ui", "Cardfixed", "Cardinline"]);
  });

  it("lists them before a second scan draws the chart", () => {
    const [config] = trendOf([oldUi]);
    const first = { ...oldUi, points: oldUi.points.slice(-1) };
    render(<DashboardChart title="Uses over time" config={config} view={{ kind: "series", series: [first], coverage: yearCoverage }} used={{ repoId: "acme/web", byKey: { "package:old-ui": card } }} />);
    expect(screen.getByText("Trends appear once these repos have been scanned more than once.")).toBeInTheDocument();
    expect(cells().map(([name]) => name)).toEqual(["old-ui", "Card", "Card.Footer", "Card.Body"]);
  });
});

describe("DashboardChart line colours", () => {
  it("colours the first five lines in saved order, whatever their uses, draws no other, and keys each drawn line's table row in its colour", () => {
    const kits = [30, 70, 10, 50, 20, 60, 40, 80].map((value, n) => monthly(`kit-${"abcdefgh"[n]}`, (i) => (i === 11 ? value : 1)));
    const [config, view] = trendOf(kits);
    const { container } = render(<DashboardChart title="Uses over time" config={config} view={view} />);
    const five = ["primary", "cat-2", "cat-3", "cat-4", "cat-5"].map((token) => `var(--viz-${token})`);
    expect(kits.map((kit) => strokeOf(container, kit.cohortKey) ?? null)).toEqual([...five, null, null, null]);
    expect(kits.slice(0, 5).map((kit) => tableRow(kit.label).querySelector("rect")?.getAttribute("fill"))).toEqual(five);
  });
});

describe("DashboardChart lit line", () => {
  const flat = [5, 15, 25, 35, 45].map((value, n) => monthly(`level-${n}`, () => value));
  // A flat line's y on the plot: its path's first point.
  const lineY = (container: HTMLElement, key: string) => Number(curve(container, key)?.getAttribute("d")?.match(/^M[\d.]+,([\d.]+)/)?.[1]);
  const plotRight = (container: HTMLElement) => Math.max(...[...container.querySelectorAll(".recharts-cartesian-grid-horizontal line")].map((l) => Number(l.getAttribute("x2"))));
  const opacities = (container: HTMLElement) => Object.fromEntries([...container.querySelectorAll(".recharts-area-curve")].map((c) => [c.getAttribute("name"), c.getAttribute("stroke-opacity")]));
  const litOnly = (key: string) => Object.fromEntries(flat.map((s) => [s.cohortKey, s.cohortKey === key ? "1" : "0.25"]));
  const noneLit = Object.fromEntries(flat.map((s) => [s.cohortKey, "1"]));

  beforeEach(() => {
    vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockReturnValue(640);
    vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(320);
  });
  afterEach(() => vi.restoreAllMocks());

  it.each([
    ["its table row is hovered", (row: HTMLElement) => fireEvent.mouseEnter(row), (row: HTMLElement) => fireEvent.mouseLeave(row)],
    ["its name in the table has keyboard focus", (row: HTMLElement) => fireEvent.focus(within(row).getByRole("button")), (row: HTMLElement) => fireEvent.blur(within(row).getByRole("button"))],
  ])("lights a line in its own colour and dims every other line while %s, and the next line once the next row's is", (_, enter, leave) => {
    const [config, view] = trendOf(flat);
    const { container } = render(<DashboardChart title="Uses over time" config={config} view={view} />);
    const colour = strokeOf(container, "package:level-0");
    enter(tableRow("level-0"));
    expect(strokeOf(container, "package:level-0")).toBe(colour);
    expect(opacities(container)).toEqual(litOnly("package:level-0"));
    enter(tableRow("level-1"));
    expect(opacities(container)).toEqual(litOnly("package:level-1"));
    leave(tableRow("level-1"));
    expect(opacities(container)).toEqual(noneLit);
  });

  it("lights the line under the pointer on the plot, and none where the pointer is clear of every line", async () => {
    const [config, view] = trendOf(flat);
    const { container } = render(<DashboardChart title="Uses over time" config={config} view={view} />);
    const plot = container.querySelector(".recharts-wrapper") as HTMLElement;
    fireEvent.mouseMove(plot, { clientX: 320, clientY: lineY(container, "package:level-0") });
    await waitFor(() => expect(opacities(container)).toEqual(litOnly("package:level-0")));
    fireEvent.mouseMove(plot, { clientX: 320, clientY: (lineY(container, "package:level-0") + lineY(container, "package:level-1")) / 2 });
    await waitFor(() => expect(opacities(container)).toEqual(noneLit));
  });

  it.each([
    ["", () => {}],
    [" after it was shown on its own and every line shown again", () => {
      fireEvent.click(within(tableRow("twin")).getByRole("button"));
      fireEvent.click(within(tableRow("twin")).getByRole("button"));
    }],
  ])("lights the line later in the chart's order where two lines share a value, as the tooltip marks it%s", async (_, before) => {
    const twins = [...flat.slice(0, 4), monthly("twin", () => 5)];
    const [config, view] = trendOf(twins);
    const { container } = render(<DashboardChart title="Uses over time" config={config} view={view} />);
    before();
    const plot = container.querySelector(".recharts-wrapper") as HTMLElement;
    fireEvent.mouseMove(plot, { clientX: 320, clientY: lineY(container, "package:level-0") });
    await waitFor(() => expect(opacities(container)).toEqual(Object.fromEntries(twins.map((s) => [s.cohortKey, s.cohortKey === "package:twin" ? "1" : "0.25"]))));
    expect([...container.querySelectorAll(".recharts-tooltip-wrapper span.tabular-nums.font-semibold")].map((value) => value.parentElement?.textContent)).toEqual(["twin5"]);
  });

  it("lights nothing on the plot, and the tooltip marks no row, where only one line has a value", async () => {
    const late = monthly("late", (i) => 50 + i);
    const [config, view] = trendOf([monthly("early", () => 5), { ...late, points: late.points.slice(8) }]);
    const { container } = render(<DashboardChart title="Uses over time" config={config} view={view} />);
    const plot = container.querySelector(".recharts-wrapper") as HTMLElement;
    const early = lineY(container, "package:early");
    fireEvent.mouseMove(plot, { clientX: 120, clientY: early });
    await waitFor(() => expect(container.querySelector(".recharts-tooltip-cursor")).not.toBeNull());
    expect(opacities(container)).toEqual({ "package:early": "1", "package:late": "1" });
    expect(container.querySelectorAll(".recharts-tooltip-wrapper span.tabular-nums.font-semibold")).toHaveLength(0);
  });

  it("pins the tooltip on a click on the plot, and not on a click on a line's name at its end", async () => {
    const [config, view] = trendOf([oldUi, newUi]);
    const { container } = render(<DashboardChart title="Uses over time" config={config} view={view} />);
    const plot = container.querySelector(".recharts-wrapper") as HTMLElement;
    const pinned = () => (container.querySelector(".recharts-tooltip-wrapper") as HTMLElement).style.pointerEvents === "auto";
    fireEvent.mouseMove(plot, { clientX: 320, clientY: 100 });
    await waitFor(() => expect(container.querySelector(".recharts-tooltip-cursor")).not.toBeNull());
    fireEvent.click(screen.getByRole("button", { name: "new-ui" }));
    expect(lines(container)).toBe(1);
    expect(pinned()).toBe(false);
    fireEvent.click(plot, { clientX: 320, clientY: 100 });
    expect(pinned()).toBe(true);
  });

  it("lights nothing while the pointer is beside the plot", async () => {
    const [config, view] = trendOf(flat);
    const { container } = render(<DashboardChart title="Uses over time" config={config} view={view} />);
    const plot = container.querySelector(".recharts-wrapper") as HTMLElement;
    const y = lineY(container, "package:level-0");
    fireEvent.mouseMove(plot, { clientX: 320, clientY: y });
    await waitFor(() => expect(opacities(container)).toEqual(litOnly("package:level-0")));
    fireEvent.mouseMove(plot, { clientX: plotRight(container) + 8, clientY: y });
    await waitFor(() => expect(opacities(container)).toEqual(noneLit));
  });
});

describe("DashboardChart five lines", () => {
  const kits = (count: number) => Array.from({ length: count }, (_, n) => monthly(`kit-${String(n).padStart(2, "0")}`, () => 100 - n));
  const drawn = (container: HTMLElement) => [...container.querySelectorAll(".recharts-area-curve")].map((c) => [c.getAttribute("name"), c.getAttribute("stroke")]);
  const five = ["primary", "cat-2", "cat-3", "cat-4", "cat-5"].map((token) => `var(--viz-${token})`);
  const tickOf = (name: string) => within(tableRow(name)).getByRole("checkbox");
  const tooltipOf = async (container: HTMLElement) => {
    await waitFor(() => expect(container.querySelector(".recharts-tooltip-wrapper .grid")).not.toBeNull());
    return container.querySelector(".recharts-tooltip-wrapper .grid") as HTMLElement;
  };
  const tickState = (name: string) => [tickOf(name).getAttribute("aria-checked"), tickOf(name).getAttribute("aria-disabled") === "true"];

  it.each([6, 12, 30])("draws the first five of %i lines in saved order, each in its own colour, and says so above the table", (count) => {
    const all = kits(count);
    const [config, view] = trendOf(all);
    const { container } = render(<DashboardChart title="Uses over time" config={config} view={view} />);
    expect(drawn(container)).toEqual(all.slice(0, 5).map((kit, n) => [kit.cohortKey, five[n]]));
    expect(screen.getByText(`5 of ${count} lines`)).toBeInTheDocument();
  });

  it("ticks the drawn lines, holds the other ticks while five are drawn, and draws a line ticked by its tick or its name", () => {
    const all = kits(12);
    const [config, view] = trendOf(all);
    const { container } = render(<LinkedDashboardChart title="Uses over time" pickMetric={false} config={config} view={view} range="all" />);
    expect(all.slice(0, 7).map((kit) => tickState(kit.label))).toEqual([...Array(5).fill(["true", false]), ["false", true], ["false", true]]);
    fireEvent.click(tickOf("kit-06"));
    expect(drawn(container)).toHaveLength(5);
    fireEvent.click(tickOf("kit-01"));
    expect(screen.getByText("4 of 12 lines")).toBeInTheDocument();
    expect(tickState("kit-06")).toEqual(["false", false]);
    fireEvent.click(within(tableRow("kit-06")).getByText("kit-06"));
    expect(drawn(container)).toContainEqual(["package:kit-06", five[1]]);
    expect(drawn(container)).not.toContainEqual(["package:kit-01", expect.anything()]);
    expect(screen.getByText("5 of 12 lines")).toBeInTheDocument();
  });

  it("names each tick by its line, whichever way the table is sorted", () => {
    const [config, view] = trendOf(kits(6));
    render(<LinkedDashboardChart title="Uses over time" pickMetric={false} config={config} view={view} range="all" />);
    expect(screen.getByRole("checkbox", { name: /kit-02/ })).toBe(tickOf("kit-02"));
    fireEvent.click(within(screen.getByRole("table")).getAllByRole("button", { name: /Uses/ })[0] as HTMLElement);
    expect(screen.getByRole("checkbox", { name: /kit-02/ })).toBe(tickOf("kit-02"));
  });

  it("holds the tick of the last line drawn", () => {
    const all = kits(6);
    const [config, view] = trendOf(all);
    const { container } = render(<LinkedDashboardChart title="Uses over time" pickMetric={false} config={config} view={view} range="all" />);
    for (const kit of all.slice(1, 5)) fireEvent.click(tickOf(kit.label));
    expect(tickState("kit-00")).toEqual(["true", true]);
    fireEvent.click(tickOf("kit-00"));
    expect(drawn(container)).toEqual([["package:kit-00", five[0]]]);
    expect(screen.getByText("1 of 6 lines")).toBeInTheDocument();
  });

  it("ticks a line from the keyboard with Space on its tick", () => {
    const [config, view] = trendOf(kits(6));
    const { container } = render(<LinkedDashboardChart title="Uses over time" pickMetric={false} config={config} view={view} range="all" />);
    const tick = tickOf("kit-02");
    tick.focus();
    fireEvent.keyDown(tick, { key: " " });
    fireEvent.keyUp(tick, { key: " " });
    expect(tick).toHaveAttribute("aria-checked", "false");
    expect(drawn(container).map(([key]) => key)).not.toContain("package:kit-02");
  });

  it("lights a drawn line while its tick has keyboard focus, and leaves the chart lit as it is for an undrawn line's", async () => {
    const [config, view] = trendOf(kits(6));
    const { container } = render(<DashboardChart title="Uses over time" config={config} view={view} />);
    fireEvent.focus(tickOf("kit-01"));
    await waitFor(() => expect(curve(container, "package:kit-00")?.getAttribute("stroke-opacity")).toBe("0.25"));
    expect(curve(container, "package:kit-01")?.getAttribute("stroke-opacity")).toBe("1");
    fireEvent.blur(tickOf("kit-01"));
    fireEvent.focus(tickOf("kit-05"));
    await waitFor(() => expect(curve(container, "package:kit-00")?.getAttribute("stroke-opacity")).toBe("1"));
  });

  it("names each ticked line at its end, and keeps the plot as wide whatever the number of lines ticked", () => {
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 1180, 320));
    const [config, view] = trendOf(kits(6));
    const { container } = render(<LinkedDashboardChart title="Uses over time" pickMetric={false} config={config} view={view} range="all" />);
    const surface = container.querySelector(".recharts-surface") as HTMLElement;
    const plotWidth = () => container.querySelector(".recharts-cartesian-grid-horizontal line")?.getAttribute("x2");
    const wide = plotWidth();
    for (const kit of ["kit-04", "kit-03", "kit-02"]) {
      fireEvent.click(tickOf(kit));
      expect(surface.textContent).not.toContain(kit);
      expect(surface.textContent).toContain("kit-00");
      expect(plotWidth()).toBe(wide);
    }
  });

  it("keeps an unticked row past the first ten listed, its tick focused, until Show all", () => {
    const all = kits(30);
    const [config, view] = trendOf(all);
    const saved = { ...config, lines: ["package:kit-00", "package:kit-20", "package:kit-25", null, null] };
    render(<LinkedDashboardChart title="Uses over time" pickMetric={false} config={saved} view={view} range="all" />);
    const tick = tickOf("kit-20");
    tick.focus();
    fireEvent.click(tick);
    expect(tickOf("kit-20")).toBe(tick);
    expect(tick).toHaveAttribute("aria-checked", "false");
    expect(document.activeElement).toBe(tick);
    fireEvent.click(screen.getByRole("button", { name: "Show all 30" }));
    fireEvent.click(screen.getByRole("button", { name: "Show fewer" }));
    expect(tableRow("kit-20")).toBeUndefined();
    expect(tableRow("kit-25")).toBeDefined();
  });

  it("lists the lines drawn in the tooltip, then how many more the chart has", async () => {
    vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockReturnValue(640);
    vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(320);
    const [config, view] = trendOf(kits(12));
    const { container } = render(<DashboardChart title="Uses over time" config={config} view={view} />);
    fireEvent.mouseMove(container.querySelector(".recharts-wrapper") as HTMLElement, { clientX: 320, clientY: 100 });
    const tooltip = await tooltipOf(container);
    expect(within(tooltip).getAllByText(/^kit-/).map((name) => name.textContent)).toEqual(["kit-00", "kit-01", "kit-02", "kit-03", "kit-04"]);
    expect(within(tooltip).getByText("7 more lines")).toHaveClass("text-muted-foreground");
  });

  it("says nothing more in the tooltip of a chart of five lines", async () => {
    vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockReturnValue(640);
    vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(320);
    const [config, view] = trendOf(kits(5));
    const { container } = render(<DashboardChart title="Uses over time" config={config} view={view} />);
    fireEvent.mouseMove(container.querySelector(".recharts-wrapper") as HTMLElement, { clientX: 320, clientY: 100 });
    const tooltip = await tooltipOf(container);
    expect(within(tooltip).getAllByText(/^kit-/)).toHaveLength(5);
    expect(tooltip.textContent).not.toMatch(/more line/);
  });

  it("draws a saved chart's ticked lines in their slots' colours, and the first five when it has none", () => {
    const all = kits(12);
    const [config, view] = trendOf(all);
    const { container, unmount } = render(<LinkedDashboardChart title="Uses over time" pickMetric={false} config={config} view={view} range="all" />);
    expect(drawn(container).map(([key]) => key)).toEqual(all.slice(0, 5).map((kit) => kit.cohortKey));
    unmount();
    const saved = { ...config, lines: [null, "package:kit-09", null, "package:kit-03", null] };
    const { container: again } = render(<LinkedDashboardChart title="Uses over time" pickMetric={false} config={saved} view={view} range="all" />);
    expect(drawn(again)).toEqual([["package:kit-03", five[3]], ["package:kit-09", five[1]]]);
    fireEvent.click(tickOf("kit-00"));
    expect(drawn(again).sort()).toEqual([["package:kit-00", five[0]], ["package:kit-03", five[3]], ["package:kit-09", five[1]]]);
  });

  it("draws the lines it's given, and follows its config's saved lines while it has no ticks of its own", () => {
    const all = kits(8);
    const [config, view] = trendOf(all);
    const { container, rerender } = render(<DashboardChart title="Uses over time" config={config} view={view} lines={["package:kit-07"]} />);
    expect(drawn(container).map(([key]) => key)).toEqual(["package:kit-07"]);
    rerender(<DashboardChart title="Uses over time" config={{ ...config, lines: ["package:kit-06"] }} view={view} />);
    expect(drawn(container).map(([key]) => key)).toEqual(["package:kit-06"]);
  });

  it("draws every line a chart has when one of its six saved series is gone from the view", () => {
    const all = kits(6);
    const [config] = trendOf(all);
    const view: DashboardView = { kind: "series", series: all.slice(1), coverage: yearCoverage };
    const { container } = render(<DashboardChart title="Uses over time" config={config} view={view} />);
    expect(drawn(container)).toHaveLength(5);
    expect(screen.queryByRole("checkbox")).toBeNull();
  });
});

describe("DashboardChart stacked share of more than five", () => {
  const even = (count: number) => Array.from({ length: count }, (_, n) => monthly(`kit-${String(n).padStart(2, "0")}`, () => 10));
  const stackedOf = (all: CohortSeries[]): [DashboardConfig, DashboardView] => {
    const [config, view] = trendOf(all);
    return [{ ...config, chartType: "stacked-share", metric: "share" }, view];
  };

  it("stacks the five lines drawn and Everything else, each a share of every series, adding up to 100%", () => {
    const [config, view] = stackedOf(even(12));
    const { container } = render(<DashboardChart title="Share over time" config={config} view={view} />);
    const bands = [...container.querySelectorAll(".recharts-area-curve")].map((c) => c.getAttribute("stroke"));
    expect(bands).toEqual([...["primary", "cat-2", "cat-3", "cat-4", "cat-5"].map((token) => `var(--viz-${token})`), "var(--viz-other)"]);
    const mix = screen.getByRole("img").getAttribute("aria-label") ?? "";
    expect(mix).toBe("kit-00 8.3%, kit-01 8.3%, kit-02 8.3%, kit-03 8.3%, kit-04 8.3%, Everything else 58.3%");
    expect(screen.getAllByText("Everything else").length).toBeGreaterThan(0);
  });

  it("stacks every series of five as today, with no Everything else and no ticks", () => {
    const [config, view] = stackedOf(even(5));
    const { container } = render(<DashboardChart title="Share over time" config={config} view={view} />);
    expect(container.querySelectorAll(".recharts-area-curve")).toHaveLength(5);
    expect(screen.queryByText("Everything else")).toBeNull();
    expect(screen.queryByRole("checkbox")).toBeNull();
  });

  it("lists every series under a saved chart, where a tick draws a series as a band of its own", () => {
    const [config, view] = stackedOf(even(8));
    const { container } = render(<LinkedDashboardChart title="Share over time" pickMetric={false} config={config} view={view} range="all" />);
    expect(screen.getByText("5 of 8 lines")).toBeInTheDocument();
    expect(within(tableRow("kit-07")).getByText("12.5%")).toBeInTheDocument();
    fireEvent.click(within(tableRow("kit-01")).getByRole("checkbox"));
    fireEvent.click(within(tableRow("kit-07")).getByRole("checkbox"));
    expect(screen.getByRole("img").getAttribute("aria-label")).toBe("kit-00 12.5%, kit-02 12.5%, kit-03 12.5%, kit-04 12.5%, kit-07 12.5%, Everything else 37.5%");
    expect(container.querySelectorAll(".recharts-area-curve")).toHaveLength(6);
  });

  it("stacks the bands in series order under Everything else, whatever order the ticks came in", () => {
    const [config, view] = stackedOf(even(8));
    const { container } = render(<LinkedDashboardChart title="Share over time" pickMetric={false} config={config} view={view} range="all" />);
    const tick = (name: string) => fireEvent.click(within(tableRow(name)).getByRole("checkbox"));
    tick("kit-01");
    tick("kit-07");
    tick("kit-02");
    tick("kit-01");
    const curves = [...container.querySelectorAll(".recharts-area-curve")];
    const topY = (c: Element) => Number(/^M[^,]+,([^L]+)/.exec(c.getAttribute("d") ?? "")?.[1]);
    const bottomUp = [...curves].sort((a, b) => topY(b) - topY(a)).map((c) => c.getAttribute("stroke"));
    const order = ["primary", "cat-3", "cat-4", "cat-5", "cat-2", "other"].map((token) => `var(--viz-${token})`);
    expect(new Set(curves.map(topY)).size).toBe(6);
    expect(bottomUp).toEqual(order);
    expect(curves.map((c) => c.getAttribute("stroke"))).toEqual(order);
  });
});
