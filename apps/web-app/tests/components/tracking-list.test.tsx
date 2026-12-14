// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import type { CohortSeries, DashboardConfig, DashboardScope, GovernanceRule, GovernanceTracking, TrackingChange } from "@scoutui/web-shared";
import { TrackingList } from "@/components/dashboards/tracking-list";

type SparklineProps = { uid: string; config: DashboardConfig; view: { series: CohortSeries[] } };
const sparklines = vi.hoisted(() => [] as SparklineProps[]);
vi.mock("@/components/dashboards/dashboard-sparkline", () => ({
  DashboardSparkline: (props: SparklineProps) => {
    sparklines.push(props);
    return null;
  },
}));

const scrollIntoView = Element.prototype.scrollIntoView;
afterEach(() => {
  cleanup();
  sparklines.length = 0;
  vi.restoreAllMocks();
  Element.prototype.scrollIntoView = scrollIntoView;
});

const component = (targetPackage: string, targetExport: string): GovernanceRule => ({ grain: "component", targetPackage, targetExport });
const year = new Date().getUTCFullYear();
const JUL_31 = `${year}-07-31T09:00:00.000Z`;
/** An entry's change at All, since 31 Jul unless `since` says otherwise. */
const all = (delta: number | null, over: Partial<TrackingChange> = {}): GovernanceTracking["change"] => ({ all: { since: JUL_31, delta, reposAdded: 0, ...over } });

function entry(id: string, from: GovernanceRule[], over: Partial<GovernanceTracking> = {}): GovernanceTracking {
  return {
    id: `migration:${id}`,
    kind: "migration",
    record: { targetPackage: from[0]?.targetPackage } as never,
    recordIds: [id],
    name: `Migration: ${id}`,
    from,
    fromLabel: from.map((rule) => (rule.targetExport === null ? rule.targetPackage : `${rule.targetExport} · ${rule.targetPackage}`)).join(", "),
    fromCount: null,
    toLabel: "@example/ui",
    config: { scope: { kind: "all" }, cohorts: [], chartType: "trend", metric: "count" },
    series: [],
    lines: null,
    coverage: { total: 1, repoIds: ["checkout"], points: [] },
    active: true,
    remaining: 5,
    progress: 0.5,
    change: all(0),
    ...over,
  };
}

const done = { active: false, remaining: 0, progress: 1 } as const;
const estate: DashboardScope = { kind: "all" };
const fold = (packageName: string) => screen.getByRole("button", { name: packageName });
const rowNames = () => screen.queryAllByRole("link").map((link) => link.querySelector(".font-mono")?.textContent);
const packageRow = (packageName: string) => fold(packageName).closest("[data-slot=package-row]") as HTMLElement;
/** The row of the entry that moves away from `name` first. */
const entryRow = (name: string) => screen.getByRole("link", { name: new RegExp(`^${name} `) });
/** The change column's cell in a row, as it reads. */
const changeCell = (row: HTMLElement) => [...(row.querySelector("[data-slot=change]")?.children ?? [])].map((part) => part.textContent);
/** The part of the line under a row's name on a phone that reads `text`. */
const phonePart = (row: HTMLElement, text: string) => within(row).getByText((_, el) => el?.tagName === "SPAN" && el.parentElement?.tagName === "DIV" && el.textContent === text);

describe("TrackingList", () => {
  it("groups entries under their old package, most uses left first, folding each package with several", () => {
    render(
      <TrackingList
        scope={estate}
        entries={[
          entry("a", [component("@example/forms", "Input")], { remaining: 30 }),
          entry("b", [component("@example/legacy", "Button")], { remaining: 20 }),
          entry("c", [component("@example/legacy", "Card")], { remaining: 25 }),
        ]}
      />,
    );
    const folds = screen.getAllByRole("button", { expanded: false });
    expect(folds.map((button) => button.textContent)).toEqual(["@example/legacy"]);
    expect(within(fold("@example/legacy").closest("[data-slot=package-row]") as HTMLElement).getAllByText("45").length).toBeGreaterThan(0);
    expect(rowNames()).toEqual(["Input · @example/forms"]);
  });

  it("opens a package onto every entry in it, most uses left first, named in full without the package", () => {
    const parts = ["Modal", "ModalBody", "ModalCloseButton", "ModalFooter", "ModalHeader", "ModalTitle"];
    render(
      <TrackingList
        scope={estate}
        entries={[
          ...Array.from({ length: 11 }, (_, i) => entry(`e${i}`, [component("@example/legacy", `Part${i}`)], { remaining: i + 1 })),
          entry("modal", parts.map((name) => component("@example/legacy", name)), { remaining: 40, toLabel: "@example/ui-modal" }),
          entry("gone", [component("@example/legacy", "Toast")], { kind: "retirement", toLabel: null, progress: null, remaining: 3 }),
        ]}
      />,
    );
    fireEvent.click(fold("@example/legacy"));
    expect(rowNames()).toHaveLength(13);
    expect(rowNames()[0]).toBe(parts.join(", "));
    expect(rowNames().slice(1, 3)).toEqual(["Part10", "Part9"]);
    expect(screen.getAllByRole("link")[0]).toHaveTextContent("to @example/ui-modal");
    expect(screen.getByRole("link", { name: /Toast/ })).toHaveTextContent("Retired");
    expect(screen.queryByText(/Show all/)).toBeNull();
    expect(screen.queryByText(/more$/)).toBeNull();
  });

  it("shows a package with one entry as that entry's row, named with its package, with no fold", () => {
    const whole: GovernanceRule = { grain: "package", targetPackage: "@example/icons-v1", targetExport: null };
    render(
      <TrackingList
        scope={estate}
        entries={[
          entry("icons", [whole], { toLabel: "@example/icons-v2" }),
          entry("b", [component("@example/legacy", "Button")]),
        ]}
      />,
    );
    expect(screen.queryAllByRole("button", { expanded: false })).toEqual([]);
    expect(screen.getByRole("link", { name: /@example\/icons-v1/ })).toHaveAttribute("href", "/charts/migration%3Aicons");
    expect(rowNames()).toEqual(["@example/icons-v1", "Button · @example/legacy"]);
  });

  it("lists an entry covering two packages under its oldest record's package, naming each package", () => {
    render(
      <TrackingList
        scope={estate}
        entries={[entry("both", [component("@example/forms", "Button"), component("@example/legacy", "Button")], { record: { targetPackage: "@example/legacy" } as never })]}
      />,
    );
    expect(screen.queryAllByRole("button", { expanded: false })).toEqual([]);
    expect(rowNames()).toEqual(["Button · @example/forms, Button · @example/legacy"]);
  });

  it("reads each row's change in uses left in colour, with the repos added", () => {
    render(
      <TrackingList
        scope={estate}
        entries={[
          entry("fewer", [component("@example/legacy", "A")], { change: all(-3, { reposAdded: 1 }) }),
          entry("more", [component("@example/legacy", "B")], { change: all(2) }),
          entry("still", [component("@example/legacy", "C")], { change: all(0) }),
        ]}
      />,
    );
    fireEvent.click(fold("@example/legacy"));
    expect(within(screen.getByRole("link", { name: /^A/ })).getAllByText("3 fewer")[0]).toHaveClass("text-status-ok");
    expect(within(screen.getByRole("link", { name: /^B/ })).getAllByText("2 more")[0]).toHaveClass("text-status-err");
    expect(within(screen.getByRole("link", { name: /^C/ })).getAllByText("no change")[0]).not.toHaveClass("text-status-ok", "text-status-err");
    expect(within(screen.getByRole("link", { name: /^A/ })).getAllByText("1 repo added").length).toBeGreaterThan(0);
    expect(screen.getByRole("link", { name: /^A/ })).toHaveAccessibleName("A to @example/ui 50% migrated 5 left 3 fewer since 31 Jul 1 repo added");
  });

  it("totals a package's change and trend over every entry in it, finished ones too", () => {
    const at = (t: string, value: number) => ({ t, value });
    const deprecated = (key: string, points: Array<{ t: string; value: number }>): CohortSeries => ({ cohortKey: key, label: key, color: "", role: "deprecated", points });
    render(
      <TrackingList
        scope={estate}
        entries={[
          entry("a", [component("@example/legacy", "A")], { change: all(-3), remaining: 4, series: [deprecated("a", [at("2026-01-01", 7), at("2026-01-03", 4)])] }),
          entry("b", [component("@example/legacy", "B")], { ...done, change: all(-2, { since: `${year}-07-31T15:00:00.000Z` }), series: [deprecated("b", [at("2026-01-02", 2), at("2026-01-03", 0)])] }),
        ]}
      />,
    );
    const row = fold("@example/legacy").closest("[data-slot=package-row]") as HTMLElement;
    expect(within(row).getAllByText("5 fewer").length).toBeGreaterThan(0);
    expect(within(row).getAllByText("4").length).toBeGreaterThan(0);
    const trend = sparklines.find((props) => props.uid === "package-@example/legacy");
    expect(trend?.view.series.map((s) => s.points)).toEqual([[at("2026-01-01", 7), at("2026-01-02", 9), at("2026-01-03", 4)]]);
  });

  it("names the day every row's change counts from in the heading when the rows shown share it", () => {
    render(
      <TrackingList
        scope={estate}
        entries={[
          entry("a", [component("@example/legacy", "A")], { change: all(-10) }),
          entry("b", [component("@example/forms", "B")], { change: all(2, { since: `${year}-07-31T18:00:00.000Z` }) }),
          entry("c", [component("@example/forms", "C")], { change: all(null, { since: `${year}-02-01T00:00:00.000Z` }) }),
        ]}
      />,
    );
    expect(screen.getByText("Since 31 Jul")).toBeInTheDocument();
    expect(screen.queryByText("Change")).toBeNull();
    expect(changeCell(entryRow("A"))).toEqual(["10 fewer"]);
    expect(changeCell(packageRow("@example/forms"))).toEqual(["2 more"]);
    expect(phonePart(entryRow("A"), "10 fewer since 31 Jul")).toBeInTheDocument();
    expect(phonePart(packageRow("@example/forms"), "2 more since 31 Jul")).toBeInTheDocument();
  });

  it("names each row's own day under its change when the rows shown start on different days, with the year when it isn't this one", () => {
    render(
      <TrackingList
        scope={estate}
        entries={[
          entry("a", [component("@example/legacy", "A")], { change: all(-10) }),
          entry("b", [component("@example/forms", "B")], { change: all(2, { since: `${year - 1}-11-03T00:00:00.000Z` }) }),
        ]}
      />,
    );
    expect(screen.getByText("Change")).toBeInTheDocument();
    expect(screen.queryByText(/^Since /)).toBeNull();
    expect(changeCell(entryRow("A"))).toEqual(["10 fewer", "since 31 Jul"]);
    expect(changeCell(entryRow("B"))).toEqual(["2 more", `since 3 Nov ${year - 1}`]);
    expect(phonePart(entryRow("B"), `2 more since 3 Nov ${year - 1}`)).toBeInTheDocument();
  });

  it("reads each row's change at the range its sparkline draws", () => {
    const at3m = { ...all(-10), "3m": { since: `${year}-09-14T00:00:00.000Z`, delta: -4, reposAdded: 0 } };
    render(
      <TrackingList
        scope={estate}
        entries={[entry("a", [component("@example/legacy", "A")], { change: at3m, config: { scope: estate, cohorts: [], chartType: "trend", metric: "count", range: "3m" } })]}
      />,
    );
    expect(screen.getByText("Since 14 Sep")).toBeInTheDocument();
    expect(screen.getAllByText("4 fewer").length).toBeGreaterThan(0);
  });

  it("gives a package no change when its entries' changes count from different days, and names each once it's open", () => {
    render(
      <TrackingList
        scope={estate}
        entries={[
          entry("a", [component("@example/legacy", "A")], { change: all(-3) }),
          entry("b", [component("@example/legacy", "B")], { change: all(-2, { since: `${year}-09-14T00:00:00.000Z` }) }),
          entry("c", [component("@example/forms", "C")], { change: all(-1) }),
        ]}
      />,
    );
    expect(changeCell(packageRow("@example/legacy"))).toEqual([]);
    expect(within(packageRow("@example/legacy")).queryByText(/fewer/)).toBeNull();
    expect(screen.getByText("Since 31 Jul")).toBeInTheDocument();
    fireEvent.click(fold("@example/legacy"));
    expect(screen.getByText("Change")).toBeInTheDocument();
    expect(changeCell(screen.getByRole("link", { name: /^B/ }))).toEqual(["2 fewer", "since 14 Sep"]);
    expect(changeCell(entryRow("C"))).toEqual(["1 fewer", "since 31 Jul"]);
  });

  it("switches between entries in progress and complete, and hides the switch when nothing is complete", () => {
    const entries = [
      entry("a", [component("@example/legacy", "Button")]),
      entry("b", [component("@example/legacy", "Card")], done),
    ];
    render(<TrackingList scope={estate} entries={entries} />);
    expect(screen.getByRole("button", { name: "In progress 1" })).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(screen.getByRole("button", { name: "Complete 1" }));
    fireEvent.click(fold("@example/legacy"));
    expect(rowNames()).toEqual(["Card"]);
    cleanup();
    render(<TrackingList scope={estate} entries={[entries[0] as GovernanceTracking]} />);
    expect(screen.queryByRole("button", { name: /Complete/ })).toBeNull();
  });

  it("starts on the complete side when nothing is in progress", () => {
    render(<TrackingList scope={estate} entries={[entry("b", [component("@example/legacy", "Card")], done)]} />);
    expect(screen.getByRole("button", { name: "Complete 1" })).toHaveAttribute("aria-pressed", "true");
  });

  it("offers a search past 10 entries that opens the packages it matches and counts each side", () => {
    const entries = [
      ...Array.from({ length: 9 }, (_, i) => entry(`e${i}`, [component("@example/forms", `Field${i}`)])),
      entry("btn", [component("@example/legacy", "Button")]),
      entry("old-btn", [component("@example/forms", "IconButton")], done),
    ];
    render(<TrackingList scope={estate} entries={entries.slice(0, 10)} />);
    expect(screen.queryByRole("searchbox")).toBeNull();
    cleanup();
    render(<TrackingList scope={estate} entries={entries} />);
    fireEvent.change(screen.getByRole("searchbox", { name: "Search components and packages" }), { target: { value: "button" } });
    expect(rowNames()).toEqual(["Button · @example/legacy"]);
    expect(screen.getByRole("button", { name: "In progress 1" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Complete 1" })).toBeInTheDocument();
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "nothing-like-it" } });
    expect(screen.getByText(/Nothing matches/)).toHaveTextContent("Nothing matches nothing-like-it.");
  });

  it.each([
    { scope: estate, headings: ["Migrations and retirements"], query: "" },
    { scope: { kind: "repo", repoId: "example/web" } as const, headings: [], query: "?repo=example/web" },
  ])("has a heading only across every repo, links each row and draws each package's trend for $scope.kind", ({ scope, headings, query }) => {
    const whole: GovernanceRule = { grain: "package", targetPackage: "@example/icons-v1", targetExport: null };
    render(<TrackingList scope={scope} entries={[entry("icons", [whole]), entry("b", [component("@example/legacy", "Button")]), entry("c", [component("@example/legacy", "Card")])]} />);
    expect(screen.queryAllByRole("heading").map((h) => h.textContent)).toEqual(headings);
    expect(screen.getByRole("link", { name: /@example\/icons-v1/ })).toHaveAttribute("href", `/charts/migration%3Aicons${query}`);
    expect(sparklines.find((props) => props.uid === "package-@example/legacy")?.config.scope).toEqual(scope);
  });

  it("brings the page back to a package's row when it's folded from below", () => {
    const scrolled = vi.fn();
    Element.prototype.scrollIntoView = scrolled;
    render(<TrackingList scope={estate} entries={[entry("a", [component("@example/legacy", "A")]), entry("b", [component("@example/legacy", "B")])]} />);
    fireEvent.click(fold("@example/legacy"));
    const row = fold("@example/legacy").closest("[data-slot=package-row]") as HTMLElement;
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
      return { top: this === row ? 57 : -400 } as DOMRect;
    });
    fireEvent.click(fold("@example/legacy"));
    expect(scrolled).toHaveBeenCalledOnce();
    expect(scrolled.mock.contexts[0]).toBe(row);
  });

  it("leaves the page where it is when a package is folded from its own row", () => {
    const scrolled = vi.fn();
    Element.prototype.scrollIntoView = scrolled;
    render(<TrackingList scope={estate} entries={[entry("a", [component("@example/legacy", "A")]), entry("b", [component("@example/legacy", "B")])]} />);
    fireEvent.click(fold("@example/legacy"));
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(() => ({ top: 120 }) as DOMRect);
    fireEvent.click(fold("@example/legacy"));
    expect(scrolled).not.toHaveBeenCalled();
  });
});
