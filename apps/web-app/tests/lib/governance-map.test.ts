import { describe, expect, it } from "vitest";
import type { CohortSeries, GovernanceRecord, GovernanceTracking, RecordStat } from "@scoutui/web-shared";
import {
  authorLine,
  countLabel,
  groupRecords,
  leftOf,
  leftText,
  matchesRecordQuery,
  packageRecordsHref,
  packageRecordsLine,
  progressLabels,
  recordCountLabel,
  recordRepoHref,
  repoRecordStats,
  successorLabel,
  wholePackageLabel,
  type Left,
  type LeftText,
  type MapRow,
  type PackageGroup,
} from "@/lib/governance-map";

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
const by = (packageName: string, exportName?: string) =>
  ({ kind: "superseded", by: { packageName, ...(exportName ? { exportName } : {}) } }) as const;
const retired = (reason: string) => ({ kind: "retired", reason }) as const;
const stat = (status: RecordStat["status"], extra: Partial<RecordStat> = {}): RecordStat => ({
  status,
  left: 1,
  leftIn: ["repo-a"],
  componentIds: [],
  trackingId: status === "unseen" ? null : "migration:x",
  successorDeprecated: false,
  ...extra,
});

const button = rec("b", "@acme/old", "Button", by("@acme/new", "Button"));
const badge = rec("g", "@acme/old", "Badge", by("@acme/new", "Badge"));
const field = rec("f", "@acme/old", "TextField", by("@acme/old", "Input"));
const input = rec("i", "@acme/old", "Input", by("@acme/new", "Input"));
const toast = rec("t", "@acme/old", "Toast", retired("Moves to the shell."));
const icons = rec("p", "old-icons", null, by("new-icons"));
const select = rec("s", "old-select", null, retired("Use the app's Select."));
const all = [button, badge, field, input, toast, icons, select];
const sources = [
  { packageName: "old-icons", exportName: "Star" },
  { packageName: "old-icons", exportName: "Heart" },
  { packageName: "old-select" },
];
const card = rec("c", "old-kit", "Card", retired("Use a panel."));
const tabs = rec("x", "old-kit", "Tabs", by("@acme/new", "Tabs"));
const complete = stat("complete", { left: 0, leftIn: [] });
const unseen = stat("unseen", { left: 0, leftIn: [] });

const rowsOf = (g: PackageGroup | undefined): MapRow[] => g?.rows ?? [];

describe("packageRecordsLine", () => {
  const lookalike = rec("l", "@acme/old-kit", "Button", by("@acme/old", "Button"));
  const left = (...stats: Array<[GovernanceRecord, RecordStat]>) => ({ snapshotAt: "2999-01-01T00:00:00.000Z", stats: Object.fromEntries(stats.map(([r, s]) => [r.id, s])), repoCount: 1, sources: [] });

  it("totals the package's own records, as the page it links to groups them, leaving out packages that only mention its name", () => {
    const records = [button, badge, toast, lookalike];
    const href = new URL(packageRecordsHref("@acme/old"), "http://localhost");
    expect(records.filter((r) => matchesRecordQuery(r, href.searchParams.get("q") ?? "")).map((r) => r.id)).toEqual(["b", "g", "t"]);
    const registry = left([button, stat("active", { left: 1200 })], [badge, stat("active", { left: 34 })], [toast, complete], [lookalike, stat("active", { left: 7 })]);
    expect(packageRecordsLine("@acme/old", records, registry)).toBe("3 migrations, 1,234 uses left");
    expect(packageRecordsLine("@acme/old-kit", records, registry)).toBe("1 migration, 7 uses left");
    expect(packageRecordsLine("@acme/old", [toast], registry)).toBe("1 migration, none left");
    expect(packageRecordsLine("@acme/old", records, null)).toBe("3 migrations");
    expect(packageRecordsLine("@acme/new", records, null)).toBeNull();
  });
});

describe("groupRecords", () => {
  it("groups records by source package, one record or several, whatever each covers", () => {
    const records = [button, toast, icons, card];
    const { groups } = groupRecords({ visible: records, all: records, stats: {}, tracking: [], sources });
    expect(groups.map((g) => [g.packageName, g.recordCount, rowsOf(g).map((r) => r.record.id)])).toEqual([
      ["@acme/old", 2, ["b", "t"]],
      ["old-icons", 1, ["p"]],
      ["old-kit", 1, ["c"]],
    ]);
  });

  it("orders packages by total left, most first, then by name", () => {
    const records = [icons, button, card, tabs];
    const stats = {
      p: stat("active", { left: 5 }),
      b: stat("active", { left: 5 }),
      c: stat("active", { left: 4 }),
      x: stat("active", { left: 5 }),
    };
    const { groups } = groupRecords({ visible: records, all: records, stats, tracking: [], sources });
    expect(groups.map((g) => [g.packageName, g.left.kind === "count" ? g.left.n : g.left.kind])).toEqual([
      ["old-kit", 9],
      ["@acme/old", 5],
      ["old-icons", 5],
    ]);
  });

  it("orders records inside a package by left, most first, then by name", () => {
    const records = [field, badge, button, input];
    const stats = {
      f: stat("active", { left: 2 }),
      g: stat("active", { left: 5 }),
      b: stat("active", { left: 2 }),
      i: stat("active", { left: 7 }),
    };
    const { groups } = groupRecords({ visible: records, all: records, stats, tracking: [], sources });
    expect(rowsOf(groups[0]).map((r) => r.record.targetExport)).toEqual(["Input", "Badge", "Button", "TextField"]);
  });

  it("sorts unseen records as none left and records with no stat last", () => {
    const records = [badge, button, field, input];
    const stats = { b: unseen, f: complete, i: stat("active", { left: 2 }) };
    const { groups } = groupRecords({ visible: records, all: records, stats, tracking: [], sources });
    expect(rowsOf(groups[0]).map((r) => r.record.targetExport)).toEqual(["Input", "Button", "TextField", "Badge"]);
  });

  it("totals a package as the sum of its records, in the union of their repos", () => {
    const records = [button, badge];
    const stats = { b: stat("active", { left: 3, leftIn: ["b"] }), g: stat("active", { left: 2, leftIn: ["a", "b"] }) };
    const { groups } = groupRecords({ visible: records, all: records, stats, tracking: [], sources });
    expect(groups[0]?.left).toEqual({ kind: "count", n: 5, repos: [{ repoId: "a", n: null }, { repoId: "b", n: null }] });
  });

  it("counts each repo's uses left, most first, adding up a package's records", () => {
    const records = [button, badge];
    const stats = {
      b: stat("active", { left: 3, leftIn: ["b"], leftByRepo: { b: 3 } }),
      g: stat("active", { left: 4, leftIn: ["a", "b"], leftByRepo: { a: 3, b: 1 } }),
    };
    const { groups } = groupRecords({ visible: records, all: records, stats, tracking: [], sources });
    expect(groups[0]?.left).toEqual({ kind: "count", n: 7, repos: [{ repoId: "b", n: 4 }, { repoId: "a", n: 3 }] });
    expect(rowsOf(groups[0]).map((r) => leftOf(r.stat))).toEqual([
      { kind: "count", n: 4, repos: [{ repoId: "a", n: 3 }, { repoId: "b", n: 1 }] },
      { kind: "count", n: 3, repos: [{ repoId: "b", n: 3 }] },
    ]);
  });

  it("leaves a package's count in a repo unknown while a record using it there has no count per repo", () => {
    const records = [button, badge];
    const stats = {
      b: stat("active", { left: 3, leftIn: ["b"] }),
      g: stat("active", { left: 4, leftIn: ["a", "b"], leftByRepo: { a: 3, b: 1 } }),
    };
    const { groups } = groupRecords({ visible: records, all: records, stats, tracking: [], sources });
    expect(groups[0]?.left).toEqual({ kind: "count", n: 7, repos: [{ repoId: "a", n: 3 }, { repoId: "b", n: null }] });
  });

  it("totals a package with any record lacking a stat as no data", () => {
    const records = [button, badge];
    const { groups } = groupRecords({ visible: records, all: records, stats: { b: stat("active", { left: 3 }) }, tracking: [], sources });
    expect(groups[0]?.left).toEqual({ kind: "no-data" });
    expect(rowsOf(groups[0]).map((r) => leftOf(r.stat))).toEqual([
      { kind: "count", n: 3, repos: [{ repoId: "repo-a", n: null }] },
      { kind: "no-data" },
    ]);
  });

  it("totals a package whose records are all unseen as unseen", () => {
    const records = [button, badge, card, tabs];
    const stats = { b: unseen, g: unseen, c: unseen, x: complete };
    const { groups } = groupRecords({ visible: records, all: records, stats, tracking: [], sources });
    expect(groups.map((g) => [g.packageName, g.left])).toEqual([
      ["@acme/old", { kind: "unseen" }],
      ["old-kit", { kind: "count", n: 0, repos: [] }],
    ]);
  });

  it("totals and counts a package from all its records while a search shows only some", () => {
    const records = [button, badge, icons];
    const stats = {
      b: stat("active", { left: 3, leftIn: ["a"] }),
      g: stat("active", { left: 2, leftIn: ["b"] }),
      p: stat("active", { left: 4 }),
    };
    const { groups } = groupRecords({ visible: [button], all: records, stats, tracking: [], sources });
    expect(groups).toMatchObject([
      { packageName: "@acme/old", recordCount: 2, left: { kind: "count", n: 5, repos: [{ repoId: "a", n: null }, { repoId: "b", n: null }] } },
    ]);
    expect(rowsOf(groups[0]).map((r) => r.record.id)).toEqual(["b"]);
  });

  it("splits packages whose records are all complete into the complete list and counts their records", () => {
    const records = [button, badge, select, card, tabs, icons];
    const stats = { b: complete, g: stat("active", { left: 2 }), s: complete, c: complete, x: complete, p: unseen };
    const map = groupRecords({ visible: records, all: records, stats, tracking: [], sources });
    expect({
      groups: map.groups.map((g) => g.packageName),
      complete: map.complete.map((g) => g.packageName),
      completeRecords: map.completeRecords,
    }).toEqual({ groups: ["@acme/old", "old-icons"], complete: ["old-kit", "old-select"], completeRecords: 3 });
  });

  it("counts only the complete records a search shows", () => {
    const records = [select, card, tabs];
    const stats = { s: complete, c: complete, x: complete };
    const map = groupRecords({ visible: [card], all: records, stats, tracking: [], sources });
    expect([map.complete.map((g) => g.packageName), map.completeRecords]).toEqual([["old-kit"], 1]);
  });

  it("counts a package record's scanned components, or null when no scan has any", () => {
    const { groups } = groupRecords({ visible: [icons, select], all, stats: {}, tracking: [], sources });
    expect(groups.map((g) => [g.packageName, rowsOf(g)[0]?.componentCount])).toEqual([
      ["old-icons", 2],
      ["old-select", null],
    ]);
  });

  it("links each repo using a package to the one chart its records share there, by a record that repo uses, and to its Migrations tab when they have several", () => {
    const shared = { b: stat("active", { leftIn: ["a"], trackingId: "migration:b" }), g: stat("active", { leftIn: ["b"], trackingId: "migration:b" }) };
    const apart = { c: stat("active", { leftIn: ["a"], trackingId: "retirement:c" }), x: stat("active", { leftIn: ["a"], trackingId: "migration:x" }) };
    const records = [button, badge, card, tabs];
    const { groups } = groupRecords({ visible: [button], all: records, stats: { ...shared, ...apart }, tracking: [], sources });
    expect(groups.map((g) => [g.packageName, g.repoHrefs])).toEqual([
      ["@acme/old", { a: "/charts/migration%3Ab?repo=a", b: "/charts/migration%3Ag?repo=b" }],
    ]);
    const kit = groupRecords({ visible: records, all: records, stats: { ...shared, ...apart }, tracking: [], sources }).groups[1];
    expect(kit?.repoHrefs).toEqual({ a: "/repos/a?tab=migrations" });
  });

  const flagged = (id: string) => ({ [id]: stat("active", { successorDeprecated: true }) });
  it.each([
    ["the successor component is itself superseded", field, all, flagged("f"), { packageName: "@acme/new", exportName: "Input" }],
    ["the successor component is retired", field, [field, rec("i", "@acme/old", "Input", retired("Gone."))], flagged("f"), null],
    ["the successor isn't flagged as deprecated", field, all, { f: stat("active") }, null],
    ["the successor package is itself superseded", icons, [icons, rec("n", "new-icons", null, by("newer-icons"))], flagged("p"), { packageName: "newer-icons" }],
    ["the successor package is retired", icons, [icons, rec("n", "new-icons", null, retired("Gone."))], flagged("p"), null],
  ])("nextHop when %s", (_, record, records, stats, expected) => {
    const row = rowsOf(groupRecords({ visible: [record], all: records, stats, tracking: [], sources }).groups[0])[0];
    expect(row?.nextHop).toEqual(expected);
  });
});

describe("progress", () => {
  const at = (month: number, value: number) => ({ t: `2026-0${month}-01T00:00:00.000Z`, value });
  const line = (cohortKey: string, role: CohortSeries["role"], ...values: number[]): CohortSeries => ({
    cohortKey,
    label: cohortKey,
    color: "",
    role,
    points: values.map((value, i) => at(i + 1, value)),
  });
  /** The migration or retirement that charts `records`, the first its oldest, with each one's uses left over time and its change. */
  function entry(id: string, records: GovernanceRecord[], lines: number[][], moved: number, since = 1): GovernanceTracking {
    const months = Math.max(...lines.map((values) => values.length));
    const totals = Array.from({ length: months }, (_, i) => lines.reduce((n, values) => n + (values[i] ?? 0), 0));
    const remaining = totals.at(-1) ?? 0;
    const delta = (values: number[]) => (values.at(-1) ?? 0) - (values[0] ?? 0);
    const [oldest] = records as [GovernanceRecord];
    const migration = oldest.disposition.kind === "superseded";
    return {
      id,
      kind: migration ? "migration" : "retirement",
      record: oldest,
      recordIds: records.map((r) => r.id),
      config: { scope: { kind: "all" }, cohorts: [], chartType: "trend", metric: "count" },
      series: [line(`deprecated:${oldest.id}`, "deprecated", ...totals), ...(migration ? [line(`successor:${oldest.id}`, "successor", moved)] : [])],
      lines:
        records.length === 1
          ? null
          : {
              series: records.map((r, i) => line(`record:${r.id}`, "deprecated", ...(lines[i] as number[]))),
              change: { all: Object.fromEntries(records.map((r, i) => [`record:${r.id}`, delta(lines[i] as number[])])) },
            },
      remaining,
      progress: migration ? moved / (moved + remaining) : null,
      change: { all: { since: at(since, 0).t, delta: delta(totals), reposAdded: 0 } },
    } as Partial<GovernanceTracking> as GovernanceTracking;
  }
  const charted = (left: number, trackingId: string) => stat("active", { left, trackingId });
  const newButton = by("@acme/new", "Button");
  const pill = rec("pill", "@acme/old", "Pill", newButton);
  const kitButton = rec("kit", "old-kit", "Button", newButton);
  const group = (records: GovernanceRecord[], stats: Record<string, RecordStat>, tracking: GovernanceTracking[], packageName = "@acme/old") => {
    const found = groupRecords({ visible: records, all: records, stats, tracking, sources }).groups.find((g) => g.packageName === packageName);
    if (!found) throw new Error(`Expected ${packageName} to have records`);
    return found;
  };

  it("gives each record its own change and trend from a migration it shares, and the whole migration's share", () => {
    const shared = entry("migration:b", [button, pill, kitButton], [[9, 6], [4, 2], [5, 12]], 30);
    const old = group([button, pill, kitButton], { b: charted(6, shared.id), pill: charted(2, shared.id), kit: charted(12, shared.id) }, [shared]);
    expect(old.rows.map(({ record, progress }) => [record.id, progress?.change?.delta, progress?.trend.map((s) => s.points.map((p) => p.value)), progress?.migrated])).toEqual([
      ["b", -3, [[9, 6]], 0.6],
      ["pill", -2, [[4, 2]], 0.6],
    ]);
    expect([old.change?.delta, old.trend[0]?.points.map((p) => p.value), old.migrated]).toEqual([-5, [13, 8], 0.6]);
  });

  it("works out a package's share from every migration it has, counting a shared one once and leaving out retirements", () => {
    const tracking = [
      entry("migration:b", [button, pill], [[10], [10]], 30),
      entry("migration:g", [badge], [[20]], 20),
      entry("retirement:t", [toast], [[100]], 0),
    ];
    const stats = { b: charted(10, "migration:b"), pill: charted(10, "migration:b"), g: charted(20, "migration:g"), t: charted(100, "retirement:t") };
    expect(group([button, pill, badge, toast], stats, tracking).migrated).toBe(50 / 90);
    const gone = rec("gone", "@acme/old", "Gone", retired("Gone."));
    const retirements = [entry("retirement:t", [toast], [[100]], 0), entry("retirement:gone", [gone], [[1]], 0)];
    expect(group([toast, gone], { t: charted(100, "retirement:t"), gone: charted(1, "retirement:gone") }, retirements)).toMatchObject({ migrated: null, retired: true });
  });

  it("counts a replacement component once when its whole package is a replacement too", () => {
    const layout = rec("layout", "@acme/old", "Layout", by("@acme/new"));
    const tracking = [entry("migration:b", [button], [[10]], 30), entry("migration:layout", [layout], [[10]], 60)];
    expect(group([button, layout], { b: charted(10, "migration:b"), layout: charted(10, "migration:layout") }, tracking).migrated).toBe(60 / 80);
  });

  it("gives a package no share, change or trend while one of its records has no data", () => {
    const tracking = [entry("migration:b", [button], [[12, 10]], 30), entry("migration:g", [badge], [[22, 20]], 20)];
    const old = group([button, badge], { b: charted(10, "migration:b") }, tracking);
    expect([old.migrated, old.change, old.trend]).toEqual([null, null, []]);
    expect(old.rows.map(({ progress }) => progress?.change?.delta)).toEqual([-2, undefined]);
  });

  it("gives a package no change when its records' changes count from different days", () => {
    const tracking = [entry("migration:b", [button], [[12, 10]], 30), entry("migration:g", [badge], [[22, 20]], 20, 2)];
    expect(group([button, badge], { b: charted(10, "migration:b"), g: charted(20, "migration:g") }, tracking).change).toBeNull();
  });

  it.each([
    ["every replacement is in it", [button, badge], "@acme/new"],
    ["replacements are in different packages", [button, field], null],
    ["a record is retired", [button, toast], null],
  ] as const)("names a replacement package when %s", (_, records, expected) => {
    expect(group([...records], {}, []).replacementPackage).toBe(expected);
  });
});

describe("leftText", () => {
  it.each<[Left, LeftText]>([
    [{ kind: "count", n: 1200, repos: [{ repoId: "a", n: 1200 }] }, { kind: "count", text: "1,200" }],
    [{ kind: "count", n: 0, repos: [] }, { kind: "none", text: "None left" }],
    [{ kind: "unseen" }, { kind: "unseen", text: "Not in any scan" }],
    [{ kind: "no-data" }, { kind: "no-data", text: "No data" }],
  ])("reads %o", (left, expected) => {
    expect(leftText(left)).toEqual(expected);
  });
});

describe("recordRepoHref", () => {
  it.each<[string, GovernanceRecord, RecordStat | undefined, string | null]>([
    ["a component record covering one component to it in the repo", button, stat("active", { componentIds: ["id 1"] }), "/repos/acme%2Fweb/components/id%201"],
    ["a component record covering several to its chart in the repo", button, stat("active", { componentIds: ["c1", "c2"] }), "/charts/migration%3Ab?repo=acme/web"],
    ["a whole-package record to its chart in the repo", icons, stat("active", { componentIds: ["c1"] }), "/charts/migration%3Ap?repo=acme/web"],
    ["a retirement to its chart in the repo", select, stat("active", { componentIds: ["c1", "c2"] }), "/charts/retirement%3As?repo=acme/web"],
    ["a record no chart charts to nothing", button, stat("unseen", { componentIds: ["c1"] }), null],
    ["a record with no stat to nothing", button, undefined, null],
  ])("links %s", (_, record, s, href) => {
    expect(recordRepoHref(record, s, "acme/web")).toBe(href);
  });
});

describe("repoRecordStats", () => {
  const point = (value: number) => ({ t: "2026-02-01T00:00:00.000Z", value });
  const charting = (id: string, kind: GovernanceTracking["kind"], recordIds: string[], remaining: number, lines: Record<string, number> | null) =>
    ({
      id,
      kind,
      recordIds,
      remaining,
      lines: lines && {
        series: Object.entries(lines).map(([key, value]) => ({ cohortKey: `record:${key}`, label: key, color: "", role: "deprecated", points: [point(value + 2), point(value)] })),
        change: {},
      },
    }) as Partial<GovernanceTracking> as GovernanceTracking;

  it("gives each record a repo's tracking charts its uses left there, by its own line in a shared migration, and leaves out the records it doesn't chart", () => {
    const tracking = [charting("migration:g", "migration", ["g", "b"], 5, { g: 5, b: 0 }), charting("retirement:t", "retirement", ["t"], 2, null)];
    const { records, stats } = repoRecordStats([button, badge, toast, icons], tracking, "acme/web");
    expect(records.map((r) => r.id)).toEqual(["b", "g", "t"]);
    expect(stats).toEqual({
      g: { status: "active", left: 5, leftIn: ["acme/web"], leftByRepo: { "acme/web": 5 }, componentIds: [], trackingId: "migration:g", successorDeprecated: false },
      b: { status: "complete", left: 0, leftIn: [], leftByRepo: {}, componentIds: [], trackingId: "migration:g", successorDeprecated: false },
      t: { status: "active", left: 2, leftIn: ["acme/web"], leftByRepo: { "acme/web": 2 }, componentIds: [], trackingId: "retirement:t", successorDeprecated: false },
    });
  });

  it("flags a record whose replacement is itself deprecated", () => {
    const { stats } = repoRecordStats([field, input], [charting("migration:f", "migration", ["f"], 1, null)], "acme/web");
    expect(stats).toMatchObject({ f: { successorDeprecated: true } });
  });
});

describe("wording", () => {
  it.each([
    [{ inProgress: 5, complete: 1, unseen: 0 }, ["5 in progress", "1 complete"]],
    [{ inProgress: 0, complete: 6, unseen: 0 }, ["6 complete"]],
    [{ inProgress: 1, complete: 0, unseen: 2 }, ["1 in progress", "2 not in any scan"]],
    [{ inProgress: 0, complete: 0, unseen: 0 }, []],
  ])("progressLabels(%o) is %j", (p, expected) => {
    expect(progressLabels(p)).toEqual(expected);
  });

  it.each([[1, "1 component"], [7, "7 components"]])("countLabel(%i) is %s", (n, expected) => {
    expect(countLabel(n)).toBe(expected);
  });

  it.each([[1, "1 record"], [7, "7 records"]])("recordCountLabel(%i) is %s", (n, expected) => {
    expect(recordCountLabel(n)).toBe(expected);
  });

  it.each([[7, "Whole package · 7 components"], [1, "Whole package · 1 component"], [null, "Whole package"]])(
    "wholePackageLabel(%o) is %s",
    (n, expected) => {
      expect(wholePackageLabel(n)).toBe(expected);
    },
  );

  it.each([
    [{ packageName: "@acme/new", exportName: "Button" }, { name: "Button", packageName: "@acme/new" }],
    [{ packageName: "new-icons" }, { name: "new-icons", packageName: null }],
  ])("successorLabel(%o)", (s, expected) => {
    expect(successorLabel(s)).toEqual(expected);
  });
});

describe("authorLine", () => {
  const now = new Date("2026-10-05T12:00:00Z");
  const changed = { createdAt: "2026-10-02T09:00:00.000Z", updatedAt: "2026-10-03T09:00:00.000Z" };
  const unchanged = { createdAt: "2026-10-02T09:00:00.000Z", updatedAt: "2026-10-02T09:00:00.000Z" };
  it.each([
    ["names both people when it was changed", changed, { createdBy: "Ana", updatedBy: "Sam" }, "Added by Ana on 2 Oct · changed by Sam on 3 Oct"],
    ["leaves out the change when it was never changed", unchanged, { createdBy: "Ana", updatedBy: "Ana" }, "Added by Ana on 2 Oct"],
    ["gives dates alone without authors", changed, { createdBy: null, updatedBy: null }, "Added 2 Oct · changed 3 Oct"],
    ["gives the change's date alone when its author is gone", changed, { createdBy: "Ana", updatedBy: null }, "Added by Ana on 2 Oct · changed 3 Oct"],
    ["adds the year when it isn't this year", { createdAt: "2025-10-02T09:00:00.000Z", updatedAt: "2025-10-02T09:00:00.000Z" }, undefined, "Added 2 Oct 2025"],
    ["writes September as Sep", { createdAt: "2026-09-02T09:00:00.000Z", updatedAt: "2026-09-02T09:00:00.000Z" }, undefined, "Added 2 Sep"],
  ] as const)("%s", (_, times, authors, line) => {
    expect(authorLine({ ...button, ...times }, authors, now)).toBe(line);
  });
});
