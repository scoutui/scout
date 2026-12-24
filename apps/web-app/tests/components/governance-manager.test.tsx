// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import type { CohortSeries, GovernanceRecord, GovernanceTracking, RecordStat } from "@scoutui/web-shared";
import { GovernanceManager } from "@/components/governance/governance-manager";
import { ANNOUNCE_AFTER_MS } from "@/components/grouped-search";

vi.mock("@/app/migrations/governance-actions", () => ({
  saveGovernance: vi.fn(async () => ({ ok: true, id: "new" })),
  deleteGovernance: vi.fn(async () => ({ ok: true })),
}));

const router = vi.hoisted(() => ({ replace: vi.fn() }));
vi.mock("next/navigation", async () => ({
  ...(await import("../helpers/search-params-mock")).searchParamsNavigationMock(),
  useRouter: () => router,
}));

const sparklines = vi.hoisted(() => [] as { uid: string; view: { series: CohortSeries[] } }[]);
vi.mock("@/components/dashboards/dashboard-sparkline", () => ({
  DashboardSparkline: (props: (typeof sparklines)[number]) => {
    sparklines.push(props);
    return null;
  },
}));

Element.prototype.scrollIntoView = vi.fn();

function rec(
  id: string,
  targetPackage: string,
  targetExport: string | null,
  disposition: GovernanceRecord["disposition"],
): GovernanceRecord {
  return {
    id,
    grain: targetExport === null ? "package" : "component",
    targetPackage,
    targetExport,
    disposition,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
  };
}

const records: GovernanceRecord[] = [
  rec("r1", "@acme/old", "Button", { kind: "superseded", by: { packageName: "@acme/new", exportName: "Button" } }),
  rec("r2", "@acme/old", "Chip", { kind: "retired", reason: "No replacement" }),
  rec("r3", "@acme/forms", "Field", { kind: "superseded", by: { packageName: "@acme/new", exportName: "Input" } }),
  rec("r4", "@acme/forms", "Select", { kind: "retired", reason: "Use a native select" }),
  rec("r-icons", "old-icons", null, { kind: "superseded", by: { packageName: "new-icons" } }),
  rec("r-done", "@legacy/ui", "OldThing", { kind: "retired", reason: "Gone" }),
];

const sources = [
  { packageName: "@acme/old", exportName: "Button", occurrences: 3 },
  { packageName: "@acme/new", exportName: "Button", occurrences: 1 },
  { packageName: "old-icons", exportName: "Star", occurrences: 4 },
  { packageName: "old-icons", exportName: "Heart", occurrences: 2 },
];

const statuses = () => screen.getAllByRole("status").map((s) => s.textContent);

/** Opens the New record dialog. */
async function addRecord() {
  fireEvent.click(screen.getByRole("button", { name: "Add record" }));
  return screen.findByRole("dialog", { name: "New record" });
}

const searchBox = (field: string) => screen.getByRole("searchbox", { name: field });
/** The list a search box filters. */
const results = (field: string) => document.getElementById(searchBox(field).getAttribute("aria-controls") ?? "") as HTMLElement;

/** Types into a search box and picks the row named `name` from its list. */
function pick(field: string, query: string, name: RegExp) {
  fireEvent.change(searchBox(field), { target: { value: query } });
  fireEvent.click(within(results(field)).getByRole("button", { name }));
}

/** Picks all of @acme/old as the source from its package row, listed before anything is typed. */
function pickAcmeOldPackage() {
  fireEvent.click(within(results("Package or component")).getByRole("button", { name: /^@acme\s*\/\s*old$/ }));
}

const stats = {
  r1: { status: "active", left: 20, leftIn: ["repo-a", "repo-b"], leftByRepo: { "repo-a": 8, "repo-b": 12 }, componentIds: ["c-button"], trackingId: "migration:r1", successorDeprecated: false },
  r2: { status: "active", left: 3, leftIn: ["repo-a"], leftByRepo: { "repo-a": 3 }, componentIds: ["c-chip"], trackingId: "retirement:r2", successorDeprecated: false },
  r3: { status: "active", left: 17, leftIn: ["repo-a"], leftByRepo: { "repo-a": 17 }, componentIds: ["c-field"], trackingId: "migration:r3", successorDeprecated: false },
  r4: { status: "unseen", left: 0, leftIn: [], componentIds: [], trackingId: null, successorDeprecated: false },
  "r-icons": { status: "active", left: 5, leftIn: ["repo-b"], leftByRepo: { "repo-b": 5 }, componentIds: ["c-star", "c-heart"], trackingId: "migration:r-icons", successorDeprecated: false },
  "r-done": { status: "complete", left: 0, leftIn: [], componentIds: ["c-old"], trackingId: "retirement:r-done", successorDeprecated: false },
} satisfies Record<string, RecordStat>;

const year = new Date().getUTCFullYear();
/** What charts one record: its uses left now, and `change` since 31 Jul. */
function entry(record: GovernanceRecord, change: number, progress: number | null, reposAdded = 0): GovernanceTracking {
  const left = stats[record.id as keyof typeof stats].left;
  return {
    id: stats[record.id as keyof typeof stats].trackingId,
    kind: progress === null ? "retirement" : "migration",
    record,
    recordIds: [record.id],
    config: { scope: { kind: "all" }, cohorts: [], chartType: "trend", metric: "count" },
    series: [
      { cohortKey: `deprecated:${record.id}`, label: "", color: "", role: "deprecated", points: [{ t: `${year}-07-31`, value: left - change }, { t: `${year}-08-01`, value: left }] },
      ...(progress === null ? [] : [{ cohortKey: `successor:${record.id}`, label: "", color: "", role: "successor", points: [{ t: `${year}-08-01`, value: (left * progress) / (1 - progress) }] }]),
    ],
    lines: null,
    remaining: left,
    progress,
    change: { all: { since: `${year}-07-31T09:00:00.000Z`, delta: change, reposAdded } },
  } as Partial<GovernanceTracking> as GovernanceTracking;
}
const record = (id: string) => records.find((r) => r.id === id) as GovernanceRecord;
const tracking = [
  entry(record("r1"), -12, 0.5),
  entry(record("r2"), 2, null),
  entry(record("r3"), 0, 0.25),
  entry(record("r-icons"), -4, 0.75, 1),
  entry(record("r-done"), -9, null),
];

const row = (id: string) => document.getElementById(`record-${id}`) as HTMLElement;
const groupHeader = (packageName: string) =>
  screen.getByRole("button", { name: `Records in ${packageName}` }).closest("tr") as HTMLElement;
const cells = (tr: HTMLElement) => [...tr.children].map((cell) => cell.textContent?.replace(/\s+/g, " ").trim());
/** An element's text without the parts `hidden` matches. */
const textWithout = (hidden: string) => (element: Element | undefined) => {
  const copy = element?.cloneNode(true) as Element | undefined;
  for (const part of copy?.querySelectorAll(hidden) ?? []) part.remove();
  return copy?.textContent?.replace(/\s+/g, " ").trim();
};
/** What an element shows, without what only screen readers get. */
const shown = textWithout(".sr-only");
/** What screen readers get from an element, without what's hidden from them. */
const spoken = textWithout("[aria-hidden]");
/** A row's uses left. jsdom applies no CSS, so it includes the stacked layout's "left". */
const countText = (tr: HTMLElement) => cells(tr)[4];
/** A row's change as it shows. */
const changeText = (tr: HTMLElement) => shown(tr.children[5]);
/** A row's share migrated, uses left and change as they show. */
const figures = (tr: HTMLElement) => [...tr.children].slice(3, 6).map(shown);
/** A row's trend, as the points its sparkline draws. */
const trendOf = (uid: string) => sparklines.find((props) => props.uid === uid)?.view.series.map((s) => s.points.map((p) => p.value));
/** Enough finished records in one more package for the search to show. */
const more = Array.from({ length: 5 }, (_, i) => rec(`m${i}`, "@acme/more", `More${i}`, { kind: "retired", reason: "Gone" }));

/** Opens every folded package, as packages start folded. */
function openPackages() {
  for (const button of screen.queryAllByRole("button", { name: /^Records in / })) {
    if (button.getAttribute("aria-expanded") === "false") fireEvent.click(button);
  }
}

describe("GovernanceManager", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    sparklines.length = 0;
    window.history.replaceState(null, "", "/migrations");
  });

  it("shows someone who can't edit the records with no Add record or Edit, and says only Editors can change them", () => {
    render(<GovernanceManager canEdit={false} records={records} sources={sources} stats={stats} tracking={tracking} summary={[]} authors={{}} notice={null} />);
    openPackages();
    expect(row("r1")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^(Add record|Edit )/ })).toBeNull();
    expect(screen.getByText("View only").nextElementSibling?.textContent).toBe("Only Editors can add or change records.");
  });

  it("doesn't open the record form for someone who can't edit when there are no records", () => {
    render(<GovernanceManager canEdit={false} records={[]} sources={sources} stats={{}} tracking={[]} summary={[]} authors={{}} notice={null} />);
    expect(screen.getByText("No records yet.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Save" })).toBeNull();
  });

  it("shows one Records table, each column named, under a count of the records in each state", () => {
    render(<GovernanceManager canEdit records={records} sources={sources} stats={stats} tracking={tracking} summary={["4 in progress", "1 complete"]} authors={{}} notice={null} />);
    expect(screen.getByText("4 in progress").nextElementSibling).toHaveTextContent("1 complete");
    expect(screen.getByText("1 complete")).toBeInTheDocument();
    const table = screen.getByRole("table", { name: "Records" });
    expect(within(table).getAllByRole("columnheader").map((h) => h.textContent)).toEqual(["Name", "Replacement", "Used in", "Migrated", "Uses left", "Since 31 Jul", "Edit"]);
    expect(screen.getAllByRole("table")).toHaveLength(1);
  });

  it("reads a package's replacement, share migrated, uses left and change across its records, with one trend", () => {
    render(<GovernanceManager canEdit records={records} sources={sources} stats={stats} tracking={tracking} summary={[]} authors={{}} notice={null} />);
    const header = groupHeader("@acme/old");
    expect(cells(header).slice(0, 2)).toEqual(["@acme/old 2 components", "2 components ,"]);
    expect(figures(header)).toEqual(["50% migrated", "23 left", "−10since 31 Jul"]);
    expect(spoken(header.children[5])).toBe("10 fewer uses left since 31 Jul");
    expect(trendOf("package-@acme/old")).toEqual([[33, 23]]);
    const moving = records.map((r) => (r.id === "r2" ? { ...r, disposition: { kind: "superseded", by: { packageName: "@acme/new", exportName: "Tag" } } as const } : r));
    render(<GovernanceManager canEdit records={moving} sources={sources} stats={stats} tracking={tracking} summary={[]} authors={{}} notice={null} />);
    expect(screen.getAllByRole("button", { name: "Records in @acme/old" })[1]?.closest("tr")?.children[1]).toHaveTextContent("to @acme/new");
  });

  it("opens a reason cut at two lines in full on click, and leaves a reason that fits as text", async () => {
    vi.stubGlobal(
      "ResizeObserver",
      class {
        callback: ResizeObserverCallback;
        constructor(callback: ResizeObserverCallback) {
          this.callback = callback;
        }
        observe() {
          this.callback([], this as unknown as ResizeObserver);
        }
        disconnect() {}
      },
    );
    const height = vi.spyOn(HTMLElement.prototype, "scrollHeight", "get").mockImplementation(function (this: HTMLElement) {
      return this.textContent === "Use a native select" ? 40 : 0;
    });
    try {
      render(<GovernanceManager canEdit records={records} sources={sources} stats={stats} tracking={tracking} summary={[]} authors={{}} notice={null} />);
      openPackages();
      expect(within(row("r2").children[1] as HTMLElement).queryByRole("button")).toBeNull();
      fireEvent.click(within(row("r4").children[1] as HTMLElement).getByRole("button", { name: "Use a native select" }));
      expect(await screen.findByRole("dialog", { name: "Reason" })).toHaveTextContent("Use a native select");
    } finally {
      height.mockRestore();
      vi.unstubAllGlobals();
    }
  });

  it("on a phone, ends a replacement with a comma only where the repos it's used in follow on the same line", () => {
    const { rerender } = render(<GovernanceManager canEdit records={records} sources={sources} stats={stats} tracking={tracking} summary={[]} authors={{}} notice={null} />);
    openPackages();
    const comma = (id: string) => within(row(id).children[1] as HTMLElement).queryByText(",") !== null;
    expect([comma("r1"), comma("r-icons"), comma("r2")]).toEqual([true, true, false]);
    const deprecated = { ...stats, r1: { ...stats.r1, successorDeprecated: true } as RecordStat };
    rerender(<GovernanceManager canEdit records={records} sources={sources} stats={deprecated} tracking={tracking} summary={[]} authors={{}} notice={null} />);
    expect(comma("r1")).toBe(false);
  });

  it("reads each record's replacement or reason, share migrated, uses left and change, and draws trends only on package rows", () => {
    render(<GovernanceManager canEdit records={records} sources={sources} stats={stats} tracking={tracking} summary={[]} authors={{}} notice={null} />);
    openPackages();
    expect(figures(row("r1"))).toEqual(["50% migrated", "20 left", "−12since 31 Jul"]);
    expect(row("r1").children[1]).toHaveTextContent("Button · @acme/new");
    expect(figures(row("r2"))).toEqual(["–", "3 left", "+2since 31 Jul"]);
    expect(row("r2").children[1]).toHaveTextContent(/^Retired No replacement$/);
    expect(changeText(row("r3"))).toBe("0since 31 Jul");
    expect(spoken(row("r3").children[5])).toBe("No change in uses left since 31 Jul");
    expect(figures(row("r-icons")).slice(0, 2)).toEqual(["75% migrated", "5 left"]);
    expect([...row("r-icons").children[5]?.children ?? []].map(shown)).toEqual(["−4since 31 Jul", "1 repo added"]);
    expect(screen.getByText("−12")).toHaveClass("text-status-ok");
    expect(screen.getByText("+2")).toHaveClass("text-status-err");
    expect([trendOf("r1"), trendOf("r-icons"), trendOf("package-old-icons")]).toEqual([undefined, undefined, [[9, 5]]]);
    expect(cells(groupHeader("old-icons"))[0]).toBe("old-icons Whole package");
  });

  it("names each record's own day when its package's changes count from different ones", () => {
    const apart = tracking.map((t) => (t.recordIds[0] === "r2" ? { ...t, change: { all: { since: `${year}-09-14T00:00:00.000Z`, delta: 2, reposAdded: 0 } } } : t));
    render(<GovernanceManager canEdit records={records} sources={sources} stats={stats} tracking={apart} summary={[]} authors={{}} notice={null} />);
    openPackages();
    expect(screen.getByRole("columnheader", { name: "Change since" })).toBeInTheDocument();
    expect([groupHeader("@acme/old"), row("r1"), row("r2")].map(changeText)).toEqual(["", "31 Jul −12since 31 Jul", "14 Sep +2since 14 Sep"]);
  });

  it("links each record to its trend, and leaves one in no scan plain", () => {
    render(<GovernanceManager canEdit records={records} sources={sources} stats={stats} tracking={tracking} summary={[]} authors={{}} notice={null} />);
    openPackages();
    expect(screen.getByRole("link", { name: /^Button ?, trend$/ })).toHaveAttribute("href", "/charts/migration%3Ar1");
    expect(screen.getByRole("link", { name: /^Chip ?, trend$/ })).toHaveAttribute("href", "/charts/retirement%3Ar2");
    expect(screen.getByRole("link", { name: /^old-icons ?, trend$/ })).toHaveAttribute("href", "/charts/migration%3Ar-icons");
    expect(countText(row("r4"))).toBe("Not in any scan");
    expect(within(row("r4")).queryAllByRole("link")).toEqual([]);
  });

  it("names the repo with the most uses left, and lists every repo with its count, most first, from how many more there are", async () => {
    render(<GovernanceManager canEdit records={records} sources={sources} stats={stats} tracking={tracking} summary={[]} authors={{}} notice={null} />);
    openPackages();
    const usedIn = (tr: HTMLElement) => tr.children[2] as HTMLElement;
    const links = (element: HTMLElement) => within(element).queryAllByRole("link").map((link) => [spoken(link), link.getAttribute("href")]);
    expect(links(usedIn(row("r1")))).toEqual([["repo-b", "/repos/repo-b/components/c-button"]]);
    fireEvent.click(within(usedIn(row("r1"))).getByRole("button", { name: "1 more repo using Button" }));
    expect(links(await screen.findByRole("dialog", { name: "Repos using Button" }))).toEqual([
      ["repo-b 12 uses left", "/repos/repo-b/components/c-button"],
      ["repo-a 8 uses left", "/repos/repo-a/components/c-button"],
    ]);
    expect(links(usedIn(row("r-icons")))).toEqual([["repo-b", "/charts/migration%3Ar-icons?repo=repo-b"]]);
    expect(within(usedIn(row("r-icons"))).queryByRole("button")).toBeNull();
    expect(row("r-icons").children[0]).toHaveTextContent("old-icons, trend Whole package · 2 components");
  });

  it("links the repos a package of records is used in to their Migrations tab when its records are in different charts", () => {
    render(<GovernanceManager canEdit records={records} sources={sources} stats={stats} tracking={tracking} summary={[]} authors={{}} notice={null} />);
    expect(shown(groupHeader("@acme/old").children[2])).toBe("in repo-b +1");
    expect(within(groupHeader("@acme/old")).getAllByRole("link").map((a) => a.getAttribute("href"))).toEqual(["/repos/repo-b?tab=migrations"]);
  });

  it("names the repos without their counts in results built before repos were counted", async () => {
    const uncounted = Object.fromEntries(Object.entries(stats as Record<string, RecordStat>).map(([id, { leftByRepo: _, ...stat }]) => [id, stat]));
    render(<GovernanceManager canEdit records={records} sources={sources} stats={uncounted} tracking={tracking} summary={[]} authors={{}} notice={null} />);
    openPackages();
    expect(shown(row("r1").children[2])).toBe("in repo-a +1");
    expect(within(row("r1").children[2] as HTMLElement).getByRole("link")).toHaveAttribute("href", "/repos/repo-a/components/c-button");
    fireEvent.click(within(row("r1").children[2] as HTMLElement).getByRole("button", { name: "1 more repo using Button" }));
    const list = await screen.findByRole("dialog", { name: "Repos using Button" });
    expect(within(list).getAllByRole("link").map(spoken)).toEqual(["repo-a", "repo-b"]);
  });

  it("counts the records while there are no results to say what state they're in", () => {
    render(<GovernanceManager canEdit records={records} sources={sources} stats={{}} tracking={[]} summary={[]} authors={{}} notice={null} />);
    expect(screen.getByText("6 records")).toBeInTheDocument();
  });

  it("shows no data in every row while results are rebuilding", () => {
    render(<GovernanceManager canEdit records={records} sources={sources} stats={{}} tracking={tracking} summary={[]} authors={{}} notice={null} />);
    openPackages();
    const table = screen.getByRole("table", { name: "Records" });
    const rows = [...table.querySelectorAll<HTMLElement>("tbody > tr")];
    expect(rows.map(figures)).toEqual(Array(10).fill(["", "No data", ""]));
    expect(within(table).queryAllByRole("link")).toEqual([]);
    expect(sparklines).toEqual([]);
  });

  it("shows no data for a record saved since the last rebuild, and for its package, keeping the other rows' figures", () => {
    const { r2: _saved, ...rest } = stats;
    render(<GovernanceManager canEdit records={records} sources={sources} stats={rest} tracking={tracking} summary={[]} authors={{}} notice={null} />);
    openPackages();
    expect(figures(row("r2"))).toEqual(["", "No data", ""]);
    expect(figures(groupHeader("@acme/old"))).toEqual(["", "No data", ""]);
    expect(trendOf("package-@acme/old")).toBeUndefined();
    expect(figures(row("r1"))).toEqual(["50% migrated", "20 left", "−12since 31 Jul"]);
    expect(countText(groupHeader("@acme/forms"))).toContain("17");
  });

  it("folds finished packages behind Show N complete, which opens with each package open, and each still folds from its own button", () => {
    const finished = [...records, rec("r-done2", "@legacy/ui", "OtherThing", { kind: "retired", reason: "Gone" })];
    const finishedStats = { ...stats, "r-done2": { ...stats["r-done"], trackingId: "retirement:r-done2" } };
    render(<GovernanceManager canEdit records={finished} sources={sources} stats={finishedStats} tracking={tracking} summary={[]} authors={{}} notice={null} />);
    const toggle = screen.getByRole("button", { name: "Show 2 complete" });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(row("r-done")).toBeNull();
    fireEvent.click(toggle);
    expect(screen.getByRole("button", { name: "2 complete" })).toHaveAttribute("aria-expanded", "true");
    const fold = screen.getByRole("button", { name: "Records in @legacy/ui" });
    expect(fold).toHaveAttribute("aria-expanded", "true");
    expect(countText(row("r-done"))).toBe("None left");
    expect(within(row("r-done")).getByRole("link", { name: /^OldThing ?, trend$/ })).toHaveAttribute("href", "/charts/retirement%3Ar-done");
    fireEvent.click(fold);
    expect(fold).toHaveAttribute("aria-expanded", "false");
    expect(row("r-done")).toBeNull();
  });

  it("has a search only past 10 records", () => {
    const { rerender } = render(<GovernanceManager canEdit records={[...records, ...more.slice(0, 4)]} sources={sources} stats={stats} tracking={tracking} summary={[]} authors={{}} notice={null} />);
    expect(screen.queryByRole("searchbox")).toBeNull();
    rerender(<GovernanceManager canEdit records={[...records, ...more]} sources={sources} stats={stats} tracking={tracking} summary={[]} authors={{}} notice={null} />);
    expect(screen.getByRole("searchbox")).toBeInTheDocument();
  });

  it("starts every package folded and opens and folds one from its own button, and a search shows matches in a folded package, without fold buttons, until it's cleared", () => {
    render(<GovernanceManager canEdit records={[...records, ...more]} sources={sources} stats={stats} tracking={tracking} summary={[]} authors={{}} notice={null} />);
    const fold = screen.getByRole("button", { name: "Records in @acme/old" });
    expect(fold).toHaveAttribute("aria-expanded", "false");
    expect(screen.getByRole("button", { name: "Records in @acme/forms" })).toHaveAttribute("aria-expanded", "false");
    expect(row("r1")).toBeNull();
    expect(row("r3")).toBeNull();
    fireEvent.click(fold);
    expect(fold).toHaveAttribute("aria-expanded", "true");
    expect(row("r1")).not.toBeNull();
    fireEvent.click(fold);
    expect(fold).toHaveAttribute("aria-expanded", "false");
    expect(row("r1")).toBeNull();
    expect(groupHeader("@acme/old").textContent).toContain("23");

    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "button" } });
    expect(row("r1")).not.toBeNull();
    expect(screen.queryByRole("button", { name: /^Records in/ })).toBeNull();

    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "" } });
    expect(row("r1")).toBeNull();
    expect(screen.getByRole("button", { name: "Records in @acme/old" })).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(screen.getByRole("button", { name: "Records in @acme/old" }));
    expect(row("r1")).not.toBeNull();
  });

  it("opens on the search its address holds, keeps it there as it changes, and stays clearable with few records", () => {
    window.history.replaceState(null, "", "/migrations?q=%22@acme/forms%22");
    render(<GovernanceManager canEdit records={records} sources={sources} stats={stats} tracking={tracking} summary={[]} authors={{}} notice={null} />);
    expect(screen.getByRole("searchbox")).toHaveValue('"@acme/forms"');
    expect(row("r3")).not.toBeNull();
    expect(screen.queryByRole("group", { name: "@acme/old" })).toBeNull();
    expect(row("r1")).toBeNull();
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "button" } });
    expect(window.location.search).toBe("?q=button");
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "" } });
    expect(window.location.search).toBe("");
    expect(screen.getByRole("searchbox")).toBeInTheDocument();
  });

  it("opens the package of a record linked from another page, leaving the other packages folded, and keeps it open once the mark clears", () => {
    window.location.hash = "#record-r3";
    render(<GovernanceManager canEdit records={records} sources={sources} stats={stats} tracking={tracking} summary={[]} authors={{}} notice={null} />);
    expect(row("r3")).toHaveAttribute("aria-current", "true");
    expect(screen.getByRole("button", { name: "Records in @acme/forms" })).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("button", { name: "Records in @acme/old" })).toHaveAttribute("aria-expanded", "false");
    fireEvent.pointerDown(document.body);
    expect(row("r3")).not.toHaveAttribute("aria-current");
    expect(screen.getByRole("button", { name: "Records in @acme/forms" })).toHaveAttribute("aria-expanded", "true");
  });

  it("opens the complete section, without its toggle, while a search matches a finished package", () => {
    render(<GovernanceManager canEdit records={[...records, ...more]} sources={sources} stats={stats} tracking={tracking} summary={[]} authors={{}} notice={null} />);
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "oldthing" } });
    expect(screen.getByText("1 complete")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /complete/ })).toBeNull();
    expect(row("r-done")).not.toBeNull();
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "" } });
    expect(screen.getByRole("button", { name: "Show 1 complete" })).toHaveAttribute("aria-expanded", "false");
  });

  it("marks, scrolls to and focuses a record linked from another page, opening the complete section", () => {
    window.location.hash = "#record-r-done";
    render(<GovernanceManager canEdit records={records} sources={sources} stats={stats} tracking={tracking} summary={[]} authors={{}} notice={null} />);
    const done = row("r-done");
    expect(done).toHaveAttribute("aria-current", "true");
    expect(done).toHaveClass("selected");
    expect(done.scrollIntoView).toHaveBeenCalledWith(expect.objectContaining({ block: "center" }));
    expect(document.activeElement).toBe(within(done).getByRole("link", { name: /^OldThing ?, trend$/ }));
    expect(screen.getByRole("button", { name: "1 complete" })).toHaveAttribute("aria-expanded", "true");
  });

  it("shows where a deprecated successor goes next", () => {
    const chain: GovernanceRecord[] = [
      { ...(records[0] as GovernanceRecord), id: "a", targetExport: "TextField", disposition: { kind: "superseded", by: { packageName: "@acme/old", exportName: "Input" } } },
      { ...(records[0] as GovernanceRecord), id: "b", targetExport: "Input", disposition: { kind: "superseded", by: { packageName: "@acme/new", exportName: "Input" } } },
    ];
    const chainStats = { a: { status: "active", left: 1, leftIn: ["repo-a"], componentIds: [], trackingId: "migration:a", successorDeprecated: true } as RecordStat };
    render(<GovernanceManager canEdit records={chain} sources={sources} stats={chainStats} tracking={[]} summary={[]} authors={{}} notice={null} />);
    openPackages();
    expect(screen.getByText("Replacement deprecated")).toBeInTheDocument();
    expect(screen.getByText("→ Input · @acme/new")).toBeInTheDocument();
  });

  it("reports every invalid field inline as an alert on submit", async () => {
    render(<GovernanceManager canEdit records={[]} sources={sources} stats={{}} tracking={[]} summary={[]} authors={{}} notice={null} />);
    await addRecord();
    fireEvent.click(screen.getByRole("button", { name: "Create record" }));
    expect((await screen.findByRole("alert")).textContent).toMatch(/choose a package or component/i);
    pick("Package or component", "star", /^Star/);
    expect(screen.getByRole("alert").textContent).toMatch(/choose a replacement/i);
    const { saveGovernance } = await import("@/app/migrations/governance-actions");
    expect(saveGovernance).not.toHaveBeenCalled();
  });

  it.each([
    [null, "Nothing scanned yet"],
    ["preparing", "Preparing scan data"],
  ] as const)("says why there is nothing to search when the stored results are %s", async (state, text) => {
    render(<GovernanceManager canEdit records={[]} sources={[]} stats={{}} tracking={[]} summary={[]} authors={{}} notice={null} sourcesUnavailable={state} />);
    await addRecord();
    expect(within(results("Package or component")).getByText(text).closest("[aria-hidden]")).toBeNull();
  });

  it("labels the form's fields in plain words, with hints", async () => {
    render(<GovernanceManager canEdit records={[]} sources={sources} stats={{}} tracking={[]} summary={[]} authors={{}} notice={null} />);
    expect(await addRecord()).toHaveAccessibleDescription("Its uses show as deprecated in every repo.");
    expect(screen.getByText("Package or component")).toBeInTheDocument();
    expect(screen.queryByRole("group", { name: "What should teams do instead?" })).toBeNull();
    pick("Package or component", "star", /^Star/);
    expect(screen.getByRole("group", { name: "What should teams do instead?" })).toBeInTheDocument();
    expect(results("Replacement")).not.toBeVisible();
    fireEvent.change(searchBox("Replacement"), { target: { value: "button" } });
    expect(results("Replacement")).toBeVisible();
    expect(screen.getByRole("radio", { name: "Move to a replacement" })).toHaveAccessibleDescription("Each use points to what to use instead.");
    const retire = screen.getByRole("radio", { name: "Retire it" });
    expect(retire).toHaveAccessibleDescription("There's no replacement. Say why, so teams know what to do.");
    fireEvent.click(retire);
    expect(screen.queryByRole("searchbox", { name: "Replacement" })).toBeNull();
    expect(screen.getByLabelText("Reason")).not.toHaveAttribute("placeholder");
    expect(screen.getByLabelText("Reason")).toHaveAccessibleDescription("Shown on the record.");
  });

  it("marks both empty pickers invalid on Create", async () => {
    render(<GovernanceManager canEdit records={[]} sources={sources} stats={{}} tracking={[]} summary={[]} authors={{}} notice={null} />);
    await addRecord();
    fireEvent.click(screen.getByRole("button", { name: "Create record" }));
    await screen.findAllByRole("alert");
    expect(searchBox("Package or component")).toHaveAttribute("aria-invalid", "true");
    pick("Package or component", "star", /^Star/);
    expect(searchBox("Replacement")).toHaveAttribute("aria-invalid", "true");
  });

  it("names the source search box after its label, empty before a pick", async () => {
    render(<GovernanceManager canEdit records={[]} sources={sources} stats={{}} tracking={[]} summary={[]} authors={{}} notice={null} />);
    await addRecord();
    expect(searchBox("Package or component")).toHaveValue("");
  });

  it("shows a picked component as a card, moves focus to what teams should do instead, and Change searches again keeping the other answers", async () => {
    render(<GovernanceManager canEdit records={[]} sources={sources} stats={{}} tracking={[]} summary={[]} authors={{}} notice={null} />);
    await addRecord();
    pick("Package or component", "star", /^Star/);
    const card = screen.getByRole("group", { name: "Package or component" });
    expect(card).toHaveTextContent("Starold-icons · Component");
    expect(screen.queryByRole("searchbox", { name: "Package or component" })).toBeNull();
    expect(screen.getByRole("radio", { name: "Move to a replacement" })).toHaveFocus();

    fireEvent.click(screen.getByRole("radio", { name: "Retire it" }));
    fireEvent.change(screen.getByLabelText("Reason"), { target: { value: "Gone" } });
    fireEvent.click(within(card).getByRole("button", { name: "Change" }));
    const source = searchBox("Package or component");
    expect(source).toHaveFocus();
    expect(source).toHaveValue("");

    pickAcmeOldPackage();
    expect(screen.getByRole("radio", { name: "Retire it" })).toBeChecked();
    expect(screen.getByLabelText("Reason")).toHaveValue("Gone");
    expect(screen.getByRole("group", { name: "Package or component" })).toHaveTextContent("@acme/oldWhole package · 1 component");
    expect(screen.getByText("Marks the only component in @acme/old as deprecated.")).toBeInTheDocument();
  });

  it("opens a package's components in place from its count, and picks a component from its row", async () => {
    render(<GovernanceManager canEdit records={[]} sources={sources} stats={{}} tracking={[]} summary={[]} authors={{}} notice={null} />);
    await addRecord();
    const disclosure = within(results("Package or component")).getByRole("button", { name: "Show the 2 components in old-icons" });
    expect(disclosure).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(disclosure);
    expect(disclosure).toHaveAttribute("aria-expanded", "true");
    const opened = document.getElementById(disclosure.getAttribute("aria-controls") ?? "") as HTMLElement;
    expect(within(opened).getAllByRole("button").map((b) => b.textContent)).toEqual(["Star old-icons", "Heart old-icons"]);
    fireEvent.click(within(opened).getByRole("button", { name: /^Heart/ }));
    expect(screen.getByRole("group", { name: "Package or component" })).toHaveTextContent("Heartold-icons · Component");
  });

  it("keeps a package or component that already has a record in the list, saying why, and picks nothing from it", async () => {
    const star = rec("r-star", "old-icons", "Star", { kind: "retired", reason: "Gone" });
    render(<GovernanceManager canEdit records={[star]} sources={sources} stats={{}} tracking={[]} summary={[]} authors={{}} notice={null} />);
    await addRecord();
    const whole = within(results("Package or component")).getByRole("button", { name: /^old-icons\s*1 component already recorded$/ });
    expect(whole).toHaveAttribute("aria-disabled", "true");
    fireEvent.click(whole);
    fireEvent.change(searchBox("Package or component"), { target: { value: "star" } });
    const component = within(results("Package or component")).getByRole("button", { name: /^Star old-icons\s*Already recorded$/ });
    expect(component).toHaveAttribute("aria-disabled", "true");
    fireEvent.click(component);
    expect(screen.queryByRole("group", { name: "Package or component" })).toBeNull();
    expect(searchBox("Package or component")).toHaveValue("star");
  });

  it("does nothing on Enter in a search box, and Escape there clears the search before it closes the dialog", async () => {
    render(<GovernanceManager canEdit records={[]} sources={sources} stats={{}} tracking={[]} summary={[]} authors={{}} notice={null} />);
    await addRecord();
    const source = searchBox("Package or component");
    fireEvent.change(source, { target: { value: "star" } });
    expect(fireEvent.keyDown(source, { key: "Enter" })).toBe(false);
    fireEvent.keyDown(source, { key: "Escape" });
    expect(source).toHaveValue("");
    expect(screen.getByRole("dialog", { name: "New record" })).toBeInTheDocument();
    fireEvent.keyDown(source, { key: "Escape" });
    await vi.waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("says how many results a search lists once typing pauses", async () => {
    render(<GovernanceManager canEdit records={[]} sources={sources} stats={{}} tracking={[]} summary={[]} authors={{}} notice={null} />);
    await addRecord();
    vi.useFakeTimers();
    try {
      fireEvent.change(searchBox("Package or component"), { target: { value: "star" } });
      act(() => vi.advanceTimersByTime(ANNOUNCE_AFTER_MS - 1));
      expect(statuses()).not.toContain("2 results");
      act(() => vi.advanceTimersByTime(1));
      expect(statuses()).toContain("2 results");
    } finally {
      vi.useRealTimers();
    }
  });

  it("opens the dialog only from Add record, with no records showing the empty state, and Cancel closes it", async () => {
    render(<GovernanceManager canEdit records={[]} sources={sources} stats={{}} tracking={[]} summary={[]} authors={{}} notice={null} />);
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.getByText("No records yet.")).toBeInTheDocument();

    await addRecord();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    await vi.waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(screen.getByText("No records yet.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Add record" })).toHaveFocus();
  });

  it("opens a new record for an Editor from ?add=record, and Cancel focuses Add record", async () => {
    window.history.replaceState(null, "", "/migrations?scan=s1&add=record#top");
    render(<GovernanceManager canEdit records={[]} sources={sources} stats={{}} tracking={[]} summary={[]} authors={{}} notice={null} />);
    const dialog = await screen.findByRole("dialog", { name: "New record" });
    expect(router.replace.mock.calls).toEqual([["/migrations?scan=s1#top", { scroll: false }]]);
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    await vi.waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(screen.getByRole("button", { name: "Add record" })).toHaveFocus();
  });

  it("takes ?add=record out of the URL for someone who can't edit, and opens nothing", () => {
    window.history.replaceState(null, "", "/migrations?add=record");
    render(<GovernanceManager canEdit={false} records={[]} sources={sources} stats={{}} tracking={[]} summary={[]} authors={{}} notice={null} />);
    expect(router.replace.mock.calls).toEqual([["/migrations", { scroll: false }]]);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("opens a new record each time ?add=record arrives while the page is open", async () => {
    const manager = () => <GovernanceManager canEdit records={[]} sources={sources} stats={{}} tracking={[]} summary={[]} authors={{}} notice={null} />;
    const { rerender } = render(manager());
    for (const _ of [1, 2]) {
      expect(screen.queryByRole("dialog")).toBeNull();
      window.history.replaceState(null, "", "/migrations?add=record");
      rerender(manager());
      const dialog = await screen.findByRole("dialog", { name: "New record" });
      window.history.replaceState(null, "", "/migrations");
      rerender(manager());
      fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
      await vi.waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    }
  });

  it("opens Edit in a dialog filled in from the record, and Cancel returns focus to its Edit button", async () => {
    render(<GovernanceManager canEdit records={records} sources={sources} stats={{}} tracking={[]} summary={[]} authors={{}} notice={null} />);
    openPackages();
    fireEvent.click(screen.getByRole("button", { name: "Edit Button" }));
    const dialog = await screen.findByRole("dialog", { name: "Edit record" });
    const replacement = within(dialog).getByRole("group", { name: "Replacement" });
    await vi.waitFor(() => expect(within(replacement).getByRole("button", { name: "Change" })).toHaveFocus());
    expect(within(dialog).getByRole("group", { name: "Package or component" })).toHaveTextContent("Button@acme/old · Component");
    expect(within(dialog).getByRole("radio", { name: "Move to a replacement" })).toBeChecked();
    expect(replacement).toHaveTextContent("Button@acme/new · Component");
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    await vi.waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(screen.getByRole("button", { name: "Edit Button" })).toHaveFocus();
  });

  it("asks before closing with unsaved changes, from Esc, Cancel or the close button, and Keep editing or Discard answers", async () => {
    render(<GovernanceManager canEdit records={[]} sources={sources} stats={{}} tracking={[]} summary={[]} authors={{}} notice={null} />);
    const dialog = await addRecord();
    fireEvent.keyDown(dialog, { key: "Escape" });
    await vi.waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());

    await addRecord();
    pick("Package or component", "star", /^Star/);
    for (const close of [
      () => fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" }),
      () => fireEvent.click(screen.getByRole("button", { name: "Cancel" })),
      () => fireEvent.click(screen.getByRole("button", { name: "Close" })),
    ]) {
      close();
      const keep = await screen.findByRole("button", { name: "Keep editing" });
      expect(keep).toHaveAccessibleDescription("Discard this record?");
      expect(screen.queryByRole("button", { name: "Create record" })).toBeNull();
      fireEvent.click(keep);
      expect(screen.queryByText("Discard this record?")).toBeNull();
      expect(screen.getByRole("dialog", { name: "New record" })).toHaveTextContent("Star");
    }
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    fireEvent.click(await screen.findByRole("button", { name: "Discard" }));
    await vi.waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    const { saveGovernance } = await import("@/app/migrations/governance-actions");
    expect(saveGovernance).not.toHaveBeenCalled();
  });

  it("says who added and changed a record in its edit form, and nothing in a new record's", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-10-05T12:00:00Z"));
    try {
      const changed = records.map((r) =>
        r.id === "r1" ? { ...r, createdAt: "2026-10-02T09:00:00.000Z", updatedAt: "2026-10-03T09:00:00.000Z" } : r,
      );
      const authors = { r1: { createdBy: "Ana", updatedBy: "Sam" } };
      render(<GovernanceManager canEdit records={changed} sources={sources} stats={{}} tracking={[]} summary={[]} authors={authors} notice={null} />);
      openPackages();
      fireEvent.click(screen.getByRole("button", { name: "Edit Button" }));
      expect(await screen.findByRole("dialog", { name: "Edit record" })).toHaveAccessibleDescription(
        "Added by Ana on 2 Oct · changed by Sam on 3 Oct",
      );
      fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
      await vi.waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
      await addRecord();
      expect(screen.queryByText(/^Added/)).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it("deletes from the edit form after a confirm, then focuses Add record", async () => {
    render(<GovernanceManager canEdit records={records} sources={sources} stats={{}} tracking={[]} summary={[]} authors={{}} notice={null} />);
    openPackages();
    fireEvent.click(screen.getByRole("button", { name: "Edit Button" }));
    fireEvent.click(await screen.findByRole("button", { name: "Delete" }));
    expect(screen.getByRole("button", { name: "Delete" })).toHaveAccessibleDescription("Delete this record?");
    const { deleteGovernance } = await import("@/app/migrations/governance-actions");
    expect(deleteGovernance).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Delete" }));
    await vi.waitFor(() => expect(deleteGovernance).toHaveBeenCalledWith("r1"));
    await vi.waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(screen.getByRole("button", { name: "Add record" })).toHaveFocus();
  });

  it("keeps the search box while a search is set, even once one record is left", () => {
    const { rerender } = render(<GovernanceManager canEdit records={[...records, ...more]} sources={sources} stats={{}} tracking={[]} summary={[]} authors={{}} notice={null} />);
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "button" } });
    rerender(<GovernanceManager canEdit records={[records[1] as GovernanceRecord]} sources={sources} stats={{}} tracking={[]} summary={[]} authors={{}} notice={null} />);
    expect(screen.getByRole("searchbox")).toHaveValue("button");
  });

  it("clears the search and highlights the saved record once it appears", async () => {
    const { saveGovernance } = await import("@/app/migrations/governance-actions");
    vi.mocked(saveGovernance).mockResolvedValueOnce({ ok: true, id: "r1" });
    const { rerender } = render(<GovernanceManager canEdit records={[...records, ...more]} sources={sources} stats={{}} tracking={[]} summary={[]} authors={{}} notice={null} />);
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "button" } });
    fireEvent.click(screen.getByRole("button", { name: "Edit Button" }));
    fireEvent.click(await screen.findByRole("button", { name: "Save" }));
    await vi.waitFor(() => expect(screen.queryByRole("heading", { name: "Edit record" })).not.toBeInTheDocument());
    expect(screen.getByRole("searchbox")).toHaveValue("");
    rerender(<GovernanceManager canEdit records={[...records, ...more]} sources={sources} stats={{}} tracking={[]} summary={[]} authors={{}} notice={null} />);
    await vi.waitFor(() => expect(document.getElementById("record-r1")).toHaveAttribute("aria-current", "true"));
    fireEvent.pointerDown(document.body);
    expect(document.getElementById("record-r1")).not.toHaveAttribute("aria-current");
  });

  it("keeps the dialog open after Create, saying what was added, with both search boxes blank and the choice kept", async () => {
    const { saveGovernance } = await import("@/app/migrations/governance-actions");
    const { rerender } = render(<GovernanceManager canEdit records={[]} sources={sources} stats={{}} tracking={[]} summary={[]} authors={{}} notice={null} />);
    await addRecord();
    pick("Package or component", "star", /^Star/);
    pick("Replacement", "@acme/new", /^Button/);
    expect(within(screen.getByRole("group", { name: "Replacement" })).getByRole("button", { name: "Change" })).toHaveFocus();
    fireEvent.click(screen.getByRole("button", { name: "Create record" }));

    await vi.waitFor(() => expect(statuses()).toContain("1 added · last Star"));
    expect(saveGovernance).toHaveBeenCalledWith({
      grain: "component",
      targetPackage: "old-icons",
      targetExport: "Star",
      disposition: { kind: "superseded", by: { packageName: "@acme/new", exportName: "Button" } },
    });
    expect(screen.getByRole("dialog", { name: "New record" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Done" })).toBeInTheDocument();
    const source = searchBox("Package or component");
    expect(source).toHaveValue("");
    await vi.waitFor(() => expect(source).toHaveFocus());
    expect(source).toHaveAttribute("placeholder", "Search packages and components…");
    expect(screen.queryByRole("group", { name: "What should teams do instead?" })).toBeNull();

    const created = rec("new", "old-icons", "Star", { kind: "superseded", by: { packageName: "@acme/new", exportName: "Button" } });
    rerender(<GovernanceManager canEdit records={[created]} sources={sources} stats={{}} tracking={[]} summary={[]} authors={{}} notice={null} />);
    fireEvent.click(screen.getByRole("button", { name: "Create record" }));
    expect(await screen.findByText("Choose a package or component.")).toBeInTheDocument();
    expect(saveGovernance).toHaveBeenCalledTimes(1);

    pickAcmeOldPackage();
    expect(screen.getByRole("radio", { name: "Move to a replacement" })).toBeChecked();
    expect(searchBox("Replacement")).toHaveValue("");
    fireEvent.click(screen.getByRole("radio", { name: "Retire it" }));
    fireEvent.change(screen.getByLabelText("Reason"), { target: { value: "Gone" } });
    fireEvent.click(screen.getByRole("button", { name: "Create record" }));
    await vi.waitFor(() => expect(statuses()).toContain("2 added · last @acme/old"));
    expect(saveGovernance).toHaveBeenLastCalledWith({
      grain: "package",
      targetPackage: "@acme/old",
      targetExport: null,
      disposition: { kind: "retired", reason: "Gone" },
    });
    pick("Package or component", "heart", /^Heart/);
    expect(screen.getByRole("radio", { name: "Retire it" })).toBeChecked();
    expect(screen.getByLabelText("Reason")).toHaveValue("");

    const show = screen.getByRole("button", { name: "Show" });
    expect(show).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(show);
    expect(screen.getByRole("button", { name: "Hide" })).toHaveAttribute("aria-expanded", "true");
    const added = screen.getByRole("list", { name: "Added in this session" });
    expect(show).toHaveAttribute("aria-controls", added.id);
    expect(within(added).getAllByRole("listitem").map((li) => li.textContent)).toEqual([
      "Star old-icons → Button @acme/new",
      "@acme/old · Retired",
    ]);
  });

  it("renders the jump link to the existing record on a target_governed conflict", async () => {
    const { saveGovernance } = await import("@/app/migrations/governance-actions");
    vi.mocked(saveGovernance).mockResolvedValueOnce({
      ok: false,
      error: "Already governed.",
      conflict: { kind: "target_governed", existingId: "r1" },
    });

    render(<GovernanceManager canEdit records={[]} sources={sources} stats={{}} tracking={[]} summary={[]} authors={{}} notice={null} />);
    await addRecord();
    pickAcmeOldPackage();

    fireEvent.click(screen.getByRole("radio", { name: "Retire it" }));
    fireEvent.change(await screen.findByLabelText(/reason/i), { target: { value: "gone" } });
    fireEvent.click(screen.getByRole("button", { name: "Create record" }));

    const link = await screen.findByRole("link", { name: /go to the existing record/i });
    expect(link).toHaveAttribute("href", "#record-r1");
  });

  it("opens the complete section to show the existing record the conflict link goes to", async () => {
    const { saveGovernance } = await import("@/app/migrations/governance-actions");
    vi.mocked(saveGovernance).mockResolvedValueOnce({
      ok: false,
      error: "Already governed.",
      conflict: { kind: "target_governed", existingId: "r1" },
    });
    const done = { r1: { ...stats.r1, status: "complete", left: 0, leftIn: [] } as RecordStat };
    render(<GovernanceManager canEdit records={[records[0] as GovernanceRecord]} sources={sources} stats={done} tracking={[]} summary={[]} authors={{}} notice={null} />);
    expect(document.getElementById("record-r1")).toBeNull();

    await addRecord();
    pick("Package or component", "star", /^Star/);
    fireEvent.click(screen.getByRole("radio", { name: "Retire it" }));
    fireEvent.change(screen.getByLabelText("Reason"), { target: { value: "gone" } });
    fireEvent.click(screen.getByRole("button", { name: "Create record" }));
    fireEvent.click(await screen.findByRole("link", { name: /go to the existing record/i }));

    await vi.waitFor(() => expect(document.getElementById("record-r1")).not.toBeNull());
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.getByRole("button", { name: "1 complete" })).toHaveAttribute("aria-expanded", "true");
    expect(document.getElementById("record-r1")).toHaveAttribute("aria-current", "true");
  });

  it("renders no jump link on a component_grain_overlap conflict (plural existingIds)", async () => {
    const { saveGovernance } = await import("@/app/migrations/governance-actions");
    vi.mocked(saveGovernance).mockResolvedValueOnce({
      ok: false,
      error: "Overlaps existing component-grain records.",
      conflict: { kind: "component_grain_overlap", existingIds: ["r1", "r2"], packageName: "@acme/old" },
    });

    render(<GovernanceManager canEdit records={[]} sources={sources} stats={{}} tracking={[]} summary={[]} authors={{}} notice={null} />);
    await addRecord();
    pickAcmeOldPackage();

    fireEvent.click(screen.getByRole("radio", { name: "Retire it" }));
    fireEvent.change(await screen.findByLabelText(/reason/i), { target: { value: "gone" } });
    fireEvent.click(screen.getByRole("button", { name: "Create record" }));

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toMatch(/overlaps existing component-grain records/i);
    expect(screen.queryByRole("link", { name: /go to the existing record/i })).not.toBeInTheDocument();
  });
});
