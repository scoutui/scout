import { describe, it, expect } from "vitest";
import type { ChartRange, CohortRole, CohortSelector, CohortSeries, DashboardConfig, DashboardView } from "@scoutui/web-shared";
import { seriesToRows, chartLines, cohortChartConfig, dayTicks, drawnKeys, expandRowShares, barColors, chartRange, LINE_LIMIT, lineColors, lineJoins, lineSlots, OTHERS, OTHERS_KEY, repoCoverageAt, reposJoiningAt, savedChartCohorts, scanDetail, seriesFrom, stackBands, tickLine, tooltipListScroll, tooltipRowTimestamp, tooltipRows, visibleView, type ChartCohort, type LineSlots } from "@/lib/dashboard-chart-data";
import { paletteToken } from "@/lib/chart-palette";

const series: CohortSeries[] = [
  { cohortKey: "tag:web", label: "web", color: "#7c3aed", points: [{ t: "2026-01-01", value: 4 }, { t: "2026-01-02", value: 10 }] },
  { cohortKey: "tag:legacy", label: "legacy", color: "#dc2626", points: [{ t: "2026-01-01", value: 1 }, { t: "2026-01-02", value: 3 }] },
];

describe("seriesToRows", () => {
  it("pivots series into one row per timestamp keyed by cohortKey", () => {
    expect(seriesToRows(series)).toEqual([
      { t: "2026-01-01", ts: Date.parse("2026-01-01"), "tag:web": 4, "tag:legacy": 1 },
      { t: "2026-01-02", ts: Date.parse("2026-01-02"), "tag:web": 10, "tag:legacy": 3 },
    ]);
  });
});

describe("cohortChartConfig", () => {
  it("maps each cohort to a label only", () => {
    const cfg = cohortChartConfig([{ cohortKey: "tag:web", label: "web" }, { cohortKey: "local", label: "local" }]);
    expect(cfg["tag:web"]).toEqual({ label: "web" });
    // biome-ignore lint/complexity/useLiteralKeys: index-signature access requires bracket notation (noPropertyAccessFromIndexSignature)
    expect(cfg["local"]).toEqual({ label: "local" });
  });
});

describe("paletteToken", () => {
  it("maps each tag colour to its theme token", () => {
    expect(paletteToken("teal")).toBe("var(--viz-primary)");
    expect(paletteToken("violet")).toBe("var(--viz-cat-2)");
    expect(paletteToken("blue")).toBe("var(--viz-cat-3)");
    expect(paletteToken("berry")).toBe("var(--viz-cat-4)");
    expect(paletteToken("orchid")).toBe("var(--viz-cat-5)");
  });
  it("returns nothing for a colour that isn't a tag colour", () => {
    expect(paletteToken("#009598")).toBeUndefined();
    expect(paletteToken("grey")).toBeUndefined();
    expect(paletteToken("")).toBeUndefined();
  });
});

describe("barColors", () => {
  it("makes every bar teal but a deprecated one, which is orange", () => {
    const cohorts: ChartCohort[] = [
      { cohortKey: "tag:a", color: "violet" },
      { cohortKey: "package:b", color: "", role: "successor" },
      { cohortKey: "local", color: "" },
      { cohortKey: "package:c", color: "", role: "deprecated" },
    ];
    expect(Object.fromEntries(barColors(cohorts))).toEqual({
      "tag:a": "var(--viz-primary)",
      "package:b": "var(--viz-primary)",
      local: "var(--viz-primary)",
      "package:c": "var(--viz-deprecated)",
    });
  });
});

describe("lineColors", () => {
  const pkg = (name: string, role?: CohortRole): ChartCohort => ({ cohortKey: `package:${name}`, color: "", role });
  const tag = (id: string, tagColour: string): ChartCohort => ({ cohortKey: `tag:${id}`, color: tagColour });
  const local: ChartCohort = { cohortKey: "local", color: "" };
  const [a, b, c, d, e, f, g, h] = ["a", "b", "c", "d", "e", "f", "g", "h"].map((name) => pkg(name)) as [ChartCohort, ChartCohort, ChartCohort, ChartCohort, ChartCohort, ChartCohort, ChartCohort, ChartCohort];
  const TEAL = "var(--viz-primary)";
  const VIOLET = "var(--viz-cat-2)";
  const BLUE = "var(--viz-cat-3)";
  const BERRY = "var(--viz-cat-4)";
  const ORCHID = "var(--viz-cat-5)";
  const LOCAL = "var(--viz-local)";
  const ORANGE = "var(--viz-deprecated)";

  const cases: Array<[string, ChartCohort[], Array<string | undefined>]> = [
    ["gives the chart colours out in saved order", [a, b, c, d, e], [TEAL, VIOLET, BLUE, BERRY, ORCHID]],
    ["draws only the first five lines", [a, b, c, d, e, f, g, h], [TEAL, VIOLET, BLUE, BERRY, ORCHID, undefined, undefined, undefined]],
    ["keeps a deprecated line orange, outside the turn", [pkg("a", "deprecated"), b, c], [ORANGE, TEAL, VIOLET]],
    ["gives a successor line the next colour in turn, like any other line", [b, pkg("s", "successor"), c], [TEAL, VIOLET, BLUE]],
    ["keeps a teal tag teal beside a successor", [pkg("s", "successor"), tag("x", "teal")], [VIOLET, TEAL]],
    ["keeps a successor tag its own colour", [pkg("a", "deprecated"), { ...tag("x", "berry"), role: "successor" }], [ORANGE, BERRY]],
    [
      "draws a successor that follows more than five deprecated lines, beside four of them in orange",
      [...["o1", "o2", "o3", "o4", "o5", "o6"].map((name) => pkg(name, "deprecated")), pkg("s", "successor")],
      [ORANGE, ORANGE, ORANGE, ORANGE, undefined, undefined, TEAL],
    ],
    ["keeps a tag's colour among more than five lines", [tag("x", "orchid"), b, c, d, e, f], [ORCHID, TEAL, VIOLET, BLUE, BERRY, undefined]],
    ["gives the second of two tags of one colour the next colour", [tag("x", "teal"), tag("y", "teal"), b], [TEAL, VIOLET, BLUE]],
    ["gives a tag with no colour the dashboard knows the next colour", [tag("x", "#9b6bce"), b], [TEAL, VIOLET]],
    ["keeps Local in its grey", [local, b, c], [LOCAL, TEAL, VIOLET]],
  ];

  it.each(cases)("%s", (_title, cohorts, expected) => {
    const colors = lineColors(cohorts);
    expect(cohorts.map((cohort) => colors.get(cohort.cohortKey))).toEqual(expected);
  });

  it("never gives two of five lines the same colour, whatever tags and roles they have, nor one beside them in orange or grey", () => {
    const kinds = [(i: number) => pkg(`p${i}`), (i: number) => pkg(`s${i}`, "successor"), (i: number) => tag(`t${i}`, "teal"), (i: number) => tag(`o${i}`, "orchid")];
    for (let n = 0; n < kinds.length ** 5; n++) {
      const five = Array.from({ length: 5 }, (_, i) => kinds[Math.floor(n / kinds.length ** i) % kinds.length]?.(i) ?? local);
      for (const cohorts of [five, [...five.slice(0, 3), local, pkg("d", "deprecated")]]) {
        expect(new Set(lineColors(cohorts).values()).size).toBe(cohorts.length);
      }
    }
  });

  it("keeps the turn of a saved cohort the view doesn't draw, and the colour and role of each one it does", () => {
    const saved: CohortSelector[] = [
      { kind: "package", packageName: "x" },
      { kind: "component", componentId: "c" },
      { kind: "package", packageName: "y" },
      { kind: "tag", tagId: "t" },
    ];
    const comp: ChartCohort = { cohortKey: "component:c", color: "" };
    const colorsOf = (drawn: ChartCohort[]) => {
      const colors = lineColors(savedChartCohorts(saved, drawn));
      return [colors.get("package:x"), colors.get("package:y"), colors.get("tag:t")];
    };
    const expected = [ORANGE, VIOLET, ORCHID];
    expect(colorsOf([pkg("x", "deprecated"), comp, pkg("y"), tag("t", "orchid")])).toEqual(expected);
    expect(colorsOf([pkg("x", "deprecated"), pkg("y"), tag("t", "orchid")])).toEqual(expected);
  });

  it("colours a governance chart's replacement teal, though its selectors name no series it draws", () => {
    const saved: CohortSelector[] = [{ kind: "package", packageName: "x", role: "successor" }];
    const drawn: ChartCohort[] = [
      { cohortKey: "deprecated:r", color: "", role: "deprecated" },
      { cohortKey: "successor:r", color: "", role: "successor" },
    ];
    const colors = lineColors(savedChartCohorts(saved, drawn));
    expect([colors.get("deprecated:r"), colors.get("successor:r")]).toEqual([ORANGE, TEAL]);
  });
});

describe("lines drawn past five", () => {
  const pkg = (name: string, role?: CohortRole): ChartCohort => ({ cohortKey: `package:${name}`, color: "", role });
  const tag = (id: string, tagColour: string): ChartCohort => ({ cohortKey: `tag:${id}`, color: tagColour });
  const twelve = Array.from({ length: 12 }, (_, i) => pkg(`p${i + 1}`));
  const key = (n: number) => `package:p${n}`;
  const colorsOf = (cohorts: ChartCohort[], lines: LineSlots | undefined, ns: number[]) => {
    const colors = lineColors(cohorts, lines);
    return ns.map((n) => colors.get(key(n)));
  };
  const [TEAL, VIOLET, BLUE, BERRY, ORCHID] = ["var(--viz-primary)", "var(--viz-cat-2)", "var(--viz-cat-3)", "var(--viz-cat-4)", "var(--viz-cat-5)"];
  const ORANGE = "var(--viz-deprecated)";

  it("draws the first five of 12 lines with no saved lines, in five colours", () => {
    expect(LINE_LIMIT).toBe(5);
    expect(drawnKeys(twelve, undefined)).toEqual([1, 2, 3, 4, 5].map(key));
    const colors = lineColors(twelve);
    expect([...colors.keys()]).toEqual([1, 2, 3, 4, 5].map(key));
    expect(new Set(colors.values()).size).toBe(5);
  });

  it("keeps lines 1, 3, 4 and 5 in their colours after unticking line 2 and ticking line 9, which takes line 2's", () => {
    const before = colorsOf(twelve, undefined, [1, 2, 3, 4, 5]);
    const unticked = tickLine(twelve, undefined, key(2));
    expect(unticked).toEqual([key(1), null, key(3), key(4), key(5)]);
    const saved = tickLine(twelve, unticked, key(9));
    expect(colorsOf(twelve, saved, [1, 3, 4, 5, 9])).toEqual([before[0], before[2], before[3], before[4], before[1]]);
    expect(drawnKeys(twelve, saved)).toEqual([1, 3, 4, 5, 9].map(key));
  });

  it("leaves the other lines' colours alone when a drawn series is removed", () => {
    const saved = tickLine(twelve, tickLine(twelve, undefined, key(2)), key(9));
    const without3 = twelve.filter((c) => c.cohortKey !== key(3));
    expect(lineSlots(without3, saved)).toEqual([key(1), key(9), null, key(4), key(5)]);
    expect(colorsOf(without3, saved, [1, 9, 4, 5, 3])).toEqual([TEAL, VIOLET, BERRY, ORCHID, undefined]);
  });

  it("counts a deprecated series among 12 as one of the five, in orange, and gives its slot's colour to the line ticked in its place", () => {
    const cohorts = twelve.map((c, i) => (i === 1 ? pkg("p2", "deprecated") : c));
    expect(drawnKeys(cohorts, undefined)).toEqual([1, 2, 3, 4, 5].map(key));
    expect(colorsOf(cohorts, undefined, [1, 2, 3, 4, 5])).toEqual([TEAL, ORANGE, VIOLET, BLUE, BERRY]);
    const swapped = tickLine(cohorts, tickLine(cohorts, undefined, key(2)), key(7));
    expect(colorsOf(cohorts, swapped, [1, 3, 4, 5, 7])).toEqual([TEAL, VIOLET, BLUE, BERRY, ORCHID]);
  });

  it("keeps a migration's replacement, which comes after its deprecated parts, in the five", () => {
    const parts = Array.from({ length: 7 }, (_, i): ChartCohort => ({ cohortKey: `record:r${i}`, color: "", role: "deprecated" }));
    const cohorts: ChartCohort[] = [...parts, { cohortKey: "successor:r", color: "", role: "successor" }];
    expect(drawnKeys(cohorts, undefined)).toEqual(["record:r0", "record:r1", "record:r2", "record:r3", "successor:r"]);
    expect(lineColors(cohorts).get("successor:r")).toBe(TEAL);
  });

  it("draws every line of a chart of five or fewer, even with a slot emptied", () => {
    const five = twelve.slice(0, 5);
    expect(lineSlots(five, undefined)).toEqual([1, 2, 3, 4, 5].map(key));
    expect(drawnKeys(five, tickLine(five, undefined, key(2)))).toEqual([1, 2, 3, 4, 5].map(key));
  });

  it("keeps the slots of a chart of five or fewer, and puts the rest in empty ones, a tag first in its own colour's", () => {
    const cohorts = [pkg("p1"), pkg("p2"), tag("x", "violet")];
    expect(lineSlots(cohorts, [null, null, key(2)])).toEqual([key(1), "tag:x", key(2), null, null]);
  });

  it("empties the slot of a series no longer in the chart, and draws the first five when none is left", () => {
    expect(lineSlots(twelve, ["package:gone", null, key(7), key(7)])).toEqual([null, null, key(7), null, null]);
    expect(lineSlots(twelve, ["package:gone"])).toEqual([1, 2, 3, 4, 5].map(key));
  });

  it("won't untick the last drawn line, nor tick a sixth", () => {
    const one = [key(1), null, null, null, null];
    expect(tickLine(twelve, one, key(1))).toEqual(one);
    expect(tickLine(twelve, undefined, key(9))).toEqual([1, 2, 3, 4, 5].map(key));
  });

  it("ticks a tag into its own colour's slot when that's empty, or else the first empty one", () => {
    const cohorts = [...twelve, tag("blue", "blue"), tag("berry", "berry")];
    const lines = [key(1), null, null, key(4), null];
    expect(tickLine(cohorts, lines, "tag:blue")).toEqual([key(1), null, "tag:blue", key(4), null]);
    expect(tickLine(cohorts, lines, "tag:berry")).toEqual([key(1), "tag:berry", null, key(4), null]);
  });

  it("gives no line to a saved series the view doesn't draw, past five series, and ticks only past five of the rest", () => {
    const saved = (count: number): CohortSelector[] => Array.from({ length: count }, (_, i) => ({ kind: "package", packageName: `p${i + 1}` }));
    const linesOf = (count: number, drawn: ChartCohort[]) => chartLines(savedChartCohorts(saved(count), drawn), drawn);
    const six = linesOf(6, twelve.slice(1, 6));
    expect(six.cohorts.map((c) => c.cohortKey)).toEqual([2, 3, 4, 5, 6].map(key));
    expect(six.ticks).toBe(false);
    expect(drawnKeys(six.cohorts, undefined)).toEqual([2, 3, 4, 5, 6].map(key));
    expect(drawnKeys(six.cohorts, [key(1), key(2), key(3), key(4), key(5)])).toEqual([2, 3, 4, 5, 6].map(key));
    const seven = linesOf(7, twelve.slice(1, 7));
    expect(seven.cohorts).toHaveLength(6);
    expect(seven.ticks).toBe(true);
    expect(drawnKeys(seven.cohorts, undefined)).toEqual([2, 3, 4, 5, 6].map(key));
    expect(lineSlots(seven.cohorts, [key(1), key(2), key(3), key(4), key(5)])).toEqual([null, key(2), key(3), key(4), key(5)]);
    expect(linesOf(5, twelve.slice(1, 5)).cohorts.map((c) => c.cohortKey)).toEqual([1, 2, 3, 4, 5].map(key));
    expect(linesOf(5, twelve.slice(1, 6)).cohorts.map((c) => c.cohortKey)).toEqual([2, 3, 4, 5, 6].map(key));
  });

  it("folds the lines a stacked chart doesn't draw into one Everything else band, so shares stay over every series", () => {
    const of = (cohortKey: string, values: number[]): CohortSeries => ({ cohortKey, label: cohortKey, color: "", points: values.map((value, n) => ({ t: `2026-01-0${n + 1}`, value })) });
    const four = [of("a", [4, 4]), of("b", [2, 1]), of("c", [1, 1]), of("d", [3])];
    const bands = stackBands(four, ["a", "c"]);
    expect(bands.map((b) => b.cohortKey)).toEqual(["a", "c", OTHERS_KEY]);
    expect(bands[2]).toEqual({ cohortKey: OTHERS_KEY, label: OTHERS.label, color: "", points: [{ t: "2026-01-01", value: 5 }, { t: "2026-01-02", value: 1 }] });
    expect(expandRowShares(seriesToRows(bands), ["a", "c", OTHERS_KEY])[0]).toMatchObject({ a: 0.4, c: 0.1, [OTHERS_KEY]: 0.5 });
    expect(stackBands(four, ["a", "b", "c", "d"])).toEqual(four);
  });
});

describe("time axis", () => {
  it("seriesToRows stamps each row with epoch ms", () => {
    const rows = seriesToRows([
      { cohortKey: "a", label: "a", color: "", points: [{ t: "2026-07-13T09:00:00.000Z", value: 1 }] },
    ]);
    // biome-ignore lint/complexity/useLiteralKeys: index-signature access requires bracket notation (noPropertyAccessFromIndexSignature)
    expect(rows[0]?.["ts"]).toBe(Date.parse("2026-07-13T09:00:00.000Z"));
  });

  it("dayTicks returns the first scan of each day as epoch ms", () => {
    const rows = seriesToRows([
      {
        cohortKey: "a",
        label: "a",
        color: "",
        points: [
          { t: "2026-07-13T09:00:00.000Z", value: 1 },
          { t: "2026-07-13T18:00:00.000Z", value: 2 },
          { t: "2026-07-15T07:00:00.000Z", value: 3 },
        ],
      },
    ]);
    expect(dayTicks(rows)).toEqual([
      Date.parse("2026-07-13T09:00:00.000Z"),
      Date.parse("2026-07-15T07:00:00.000Z"),
    ]);
  });
});

describe("tooltipRows", () => {
  const row = (name: string, value: number | undefined) => ({ name, value });
  const names = (rows: { name: string }[]) => rows.map((r) => r.name);

  it("lists every series, largest value first, however many there are", () => {
    const eleven = Array.from({ length: 11 }, (_, i) => row(`s${i}`, i * 10));
    expect(names(tooltipRows(eleven, 0).rows)).toEqual(["s10", "s9", "s8", "s7", "s6", "s5", "s4", "s3", "s2", "s1", "s0"]);
  });

  it("puts a series with no value at that scan after those with one", () => {
    expect(names(tooltipRows([row("a", undefined), row("b", 0)], 0).rows)).toEqual(["b", "a"]);
  });

  const lines = [row("a", 0), row("b", 0), row("c", 40), row("d", 50)];

  it.each([
    ["on a line", 40, "c"],
    ["between two lines, nearer the lower", 43, "c"],
    ["between two lines, nearer the upper", 47, "d"],
    ["above every line", 500, "d"],
    ["on lines that share a value, the one drawn last", 0, "b"],
  ])("marks the line under the pointer: %s", (_, at, name) => {
    expect(tooltipRows(lines, at).under?.name).toBe(name);
  });

  it.each([
    ["without a pointer", lines, undefined],
    ["with a single line", [row("a", 40)], 40],
  ])("marks no line %s", (_, payload, at) => {
    expect(tooltipRows(payload, at).under).toBeUndefined();
  });

  it.each([
    ["in the bottom band", 0.05, "s1"],
    ["in a band stacked above it", 0.15, "s0"],
    ["above the stack", 1.2, "s10"],
  ])("marks the band under the pointer, stacked in series order: %s", (_, at, name) => {
    const bands = Array.from({ length: 11 }, (_, i) => ({ name: `s${i}`, dataKey: `s${i}`, value: i === 1 ? 0.1 : 0.09 }));
    const order = ["s1", "s0", ...bands.slice(2).map((b) => b.dataKey)];
    expect(tooltipRows(bands, at, order).under?.name).toBe(name);
  });
});

describe("tooltipRowTimestamp", () => {
  it("reads ts off the hovered payload row, not the formatted label", () => {
    const payload = [{ payload: { t: "2026-07-13T09:00:00.000Z", ts: Date.parse("2026-07-13T09:00:00.000Z"), web: 4 } }];
    expect(tooltipRowTimestamp(payload)).toBe(Date.parse("2026-07-13T09:00:00.000Z"));
  });

  it("returns null instead of NaN when the row has no numeric ts (regression: shadcn hands labelFormatter a cohort display label, e.g. \"web\", not the axis value, once the x-axis is numeric)", () => {
    const payload = [{ payload: { t: "2026-07-13T09:00:00.000Z", web: 4 } }];
    expect(tooltipRowTimestamp(payload)).toBeNull();
  });

  it("returns null for an empty or missing payload", () => {
    expect(tooltipRowTimestamp([])).toBeNull();
    expect(tooltipRowTimestamp(undefined)).toBeNull();
  });
});

describe("repoCoverageAt", () => {
  const estate = { total: 4, repoIds: ["checkout", "storefront", "account", "admin"], points: [{ t: "2026-06-01T00:00:00Z", repos: 3 }, { t: "2026-09-01T00:00:00Z", repos: 4 }] };
  const oneRepo = { total: 1, repoIds: ["checkout"], points: [{ t: "2026-06-01T00:00:00Z", repos: 1 }] };
  it.each([
    ["a point some of the repos have reached", estate, "2026-06-01T00:00:00Z", "3 of 4 repos"],
    ["a point every repo has reached", estate, "2026-09-01T00:00:00Z", "4 of 4 repos"],
    ["a chart of one repo", oneRepo, "2026-06-01T00:00:00Z", null],
  ])("labels %s", (_, coverage, t, label) => {
    expect(repoCoverageAt(coverage, Date.parse(t))).toBe(label);
  });
});

describe("tooltipListScroll", () => {
  const list = { height: 188, content: 1076, pitch: 18, scrollbar: 0 };

  it.each([
    ["stays put while the row and its neighbours are in view", 0, 36, 0],
    ["scrolls down to show the row and the one below, landing on a row", 0, 500, 360],
    ["scrolls up to show the row and the one above", 360, 90, 72],
    ["stops at the end of the list", 0, 1058, 888],
    ["stays where it was scrolled without a row under the pointer", 365, undefined, 365],
  ])("%s", (_, scrollTop, rowTop, top) => {
    expect(tooltipListScroll({ ...list, scrollTop, rowTop }).scrollTop).toBe(top);
  });

  it.each([
    ["at the top, rows below only", 0, { above: false, below: true }],
    ["scrolled part way, rows both ways", 360, { above: true, below: true }],
    ["at the end, rows above only", 888, { above: true, below: false }],
  ])("says which edges have rows beyond them: %s", (_, scrollTop, edges) => {
    expect(tooltipListScroll({ ...list, scrollTop })).toMatchObject(edges);
  });

  it("says a list that fits has no rows beyond either edge", () => {
    expect(tooltipListScroll({ ...list, content: 120, scrollTop: 0 })).toMatchObject({ above: false, below: false });
  });

  it.each([
    ["a list that scrolls under a scrollbar drawn over its rows", true, 1076, 0],
    ["a list that scrolls beside a scrollbar that takes its own width", false, 1076, 15],
    ["a list that fits", false, 120, 0],
  ])("says whether %s needs room at its end for the scrollbar: %s", (_, room, content, scrollbar) => {
    expect(tooltipListScroll({ ...list, content, scrollbar, scrollTop: 0 }).scrollbarRoom).toBe(room);
  });
});

describe("repos joining a line", () => {
  const [t1, t2, t3] = ["2026-06-01T00:00:00Z", "2026-07-01T00:00:00Z", "2026-08-01T00:00:00Z"];
  const line = (key: string, points: Array<{ t: string; value: number; added?: string[] }>) => ({ cohortKey: key, label: key, color: "", points });
  const series = [
    line("a", [{ t: t1, value: 1, added: ["storefront"] }, { t: t2, value: 4, added: ["checkout"] }, { t: t3, value: 6, added: ["admin", "help", "search"] }]),
    line("b", [{ t: t2, value: 2, added: ["checkout"] }, { t: t3, value: 3, added: ["admin"] }]),
  ];

  it("marks each point where a repo joins a line after its first point", () => {
    expect(lineJoins(series)).toEqual(new Map([["a", new Set([t2, t3])], ["b", new Set([t3])]]));
  });

  it.each([
    ["the line's first point only", t1, null],
    ["one repo", t2, "checkout added"],
    ["three or more repos", t3, "3 repos added"],
  ])("names the repos joining at %s", (_, t, text) => {
    expect(reposJoiningAt(series, Date.parse(t))).toBe(text);
  });

  it("names two repos joining at once", () => {
    expect(reposJoiningAt([line("a", [{ t: t1, value: 1 }, { t: t2, value: 4, added: ["checkout", "storefront"] }])], Date.parse(t2)))
      .toBe("checkout and storefront added");
  });

  const coverage = { total: 3, repoIds: ["account", "checkout", "storefront"], points: [{ t: t1, repos: 1 }, { t: t2, repos: 2 }, { t: t3, repos: 3 }] };
  const bands = [
    line("a", [{ t: t1, value: 0.6, added: ["storefront"] }, { t: t2, value: 0.5, added: ["checkout"] }, { t: t3, value: 0.5 }]),
    line("b", [{ t: t1, value: 0.4, added: ["storefront"] }, { t: t2, value: 0.5 }, { t: t3, value: 0.5 }]),
  ];

  it.each([
    ["the repos it covers and those joining its bands there", t2, "2 of 3 repos · checkout added"],
    ["only the repos it covers where none join", t3, "3 of 3 repos"],
  ])("describes a stacked chart's scan by %s", (_, t, text) => {
    expect(scanDetail(coverage, bands, Date.parse(t))).toBe(text);
  });
});

describe("expandRowShares", () => {
  it("renormalizes each row's cohort values to a fraction of that row's own total", () => {
    const rows = [
      { t: "2026-01-01", ts: 1, "tag:web": 4, "tag:legacy": 1 },
      { t: "2026-01-02", ts: 2, "tag:web": 10, "tag:legacy": 3 },
    ];
    expect(expandRowShares(rows, ["tag:web", "tag:legacy"])).toEqual([
      { t: "2026-01-01", ts: 1, "tag:web": 0.8, "tag:legacy": 0.2 },
      { t: "2026-01-02", ts: 2, "tag:web": 10 / 13, "tag:legacy": 3 / 13 },
    ]);
  });

  it("still fills exactly 100% when overlapping cohorts double-count (raw total > actual)", () => {
    const rows = [{ t: "2026-01-01", ts: 1, a: 6, b: 6 }];
    const [row] = expandRowShares(rows, ["a", "b"]);
    // biome-ignore lint/complexity/useLiteralKeys: index-signature access requires bracket notation (noPropertyAccessFromIndexSignature)
    expect(Number(row?.["a"]) + Number(row?.["b"])).toBe(1);
  });

  it("guards divide-by-zero: an all-zero row stays zero, never NaN", () => {
    const rows = [{ t: "2026-01-01", ts: 1, a: 0, b: 0 }];
    expect(expandRowShares(rows, ["a", "b"])).toEqual([{ t: "2026-01-01", ts: 1, a: 0, b: 0 }]);
  });
});

describe("date range", () => {
  const line = (key: string, ts: string[]) => ({ cohortKey: key, label: key, color: "", points: ts.map((t, i) => ({ t, value: i + 1 })) });
  const series = [
    line("a", ["2025-01-15T00:00:00Z", "2026-03-10T00:00:00Z", "2026-07-01T00:00:00Z", "2026-09-30T12:00:00Z"]),
    line("b", ["2026-08-20T00:00:00Z", "2026-09-30T12:00:00Z"]),
  ];

  it("starts each line at the start with its value then, and a line that starts later where it starts", () => {
    const from = Date.parse("2026-06-30T12:00:00Z");
    expect(seriesFrom(series, from).map((s) => s.points)).toEqual([
      [{ t: "2026-06-30T12:00:00.000Z", value: 2 }, { t: "2026-07-01T00:00:00Z", value: 3 }, { t: "2026-09-30T12:00:00Z", value: 4 }],
      [{ t: "2026-08-20T00:00:00Z", value: 1 }, { t: "2026-09-30T12:00:00Z", value: 2 }],
    ]);
  });

  it("keeps a point that falls on the start, and nothing before it", () => {
    const from = Date.parse("2026-07-01T00:00:00Z");
    expect(seriesFrom(series, from)[0]?.points.map((p) => p.t)).toEqual(["2026-07-01T00:00:00Z", "2026-09-30T12:00:00Z"]);
  });

  const coverage = { total: 1, repoIds: ["checkout"], points: [] };
  const shown = (chartType: DashboardConfig["chartType"], view: DashboardView, range: ChartRange) =>
    visibleView({ scope: { kind: "all" }, cohorts: [], chartType, metric: "count" }, view, range);

  it.each(["trend", "stacked-share"] as const)("draws a %s chart from the range's start, and whole at All", (chartType) => {
    const view: DashboardView = { kind: "series", series, coverage };
    const from = Date.parse("2026-06-30T12:00:00Z");
    expect(shown(chartType, view, "3m")).toEqual({ view: { ...view, series: seriesFrom(series, from) }, from });
    expect(shown(chartType, view, "all")).toEqual({ view, from: null });
  });

  it("draws a table chart whole at any range", () => {
    const view: DashboardView = { kind: "table", points: [], series, coverage, change: {} };
    expect(shown("table", view, "3m")).toEqual({ view, from: null });
  });

  it.each([
    ["3m", "3m"],
    ["6m", "6m"],
    ["1y", "1y"],
    ["all", "all"],
    ["2y", null],
    [["6m", "3m"], "6m"],
    [undefined, null],
  ] as const)("reads %j from a link as %j", (raw, range) => {
    expect(chartRange(raw)).toBe(range);
  });
});
