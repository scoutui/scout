import { describe, expect, it } from "vitest";
import type { PropValueState, ResolvedOccurrence } from "@scoutui/scan-format";
import type { ComponentDetailHead, OccurrencePropChip, OccurrenceRow, PropUsage } from "../src/dto.js";
import { createProjectionContext } from "../src/projection-context.js";
import { deriveComponentDetailHead, deriveOccurrenceRow } from "../src/read-models.js";
import { callJsx, cellTitle, copyListText, countText, declaredVerdicts, DEFAULT_USAGE_SORT, emptyText, filterText, nextUsageSort, oneFolder, pickGroups, propSections, resolvePicks, togglePick, topProps, usageDue, usageIndex, usageView, valueColumns, valueLabel, valueSpeech, whereHeading, type CopyListInput, type UsageDue, type UsageFilters, type UsageInput, type UsagePick, type UsageSortKey, type UsageView } from "../src/usage-view.js";
import { artifact, component, repoDeclaration, resolvedAt } from "./helpers/builders.js";

const lit = (name: string, value: string): OccurrencePropChip => ({ kind: "literal", name, value });
const ref = (name: string, target: string): OccurrencePropChip => ({ kind: "reference", name, ref: target });
const dyn = (name: string): OccurrencePropChip => ({ kind: "dynamic", name });
let next = 0;
function call(filePath: string, line: number, props: OccurrencePropChip[] = [], extra: Partial<OccurrenceRow> = {}): OccurrenceRow {
  return { occurrenceId: `o${next++}`, filePath, line, column: 1, credit: { kind: "render" }, trace: [], props, events: [], ...extra };
}
/** The stored row of a call in `a.tsx` that the scan records as writing `state` for `name`. */
function scanned(line: number, name: string, state: PropValueState): OccurrenceRow {
  const occurrence: ResolvedOccurrence = { occurrenceId: `o${next++}`, resolution: { status: "resolved", componentId: "c" }, filePath: "a.tsx", line, column: 1, credit: { kind: "render" }, trace: [], props: { [name]: state } };
  return deriveOccurrenceRow(occurrence, new Map());
}
function prop(name: string, extra: Partial<PropUsage> = {}): PropUsage {
  return { name, written: [], references: [], dynamicCount: 0, omittedCount: 0, truncatedWrittenCount: 0, status: null, declared: null, ...extra };
}
const declared = (extra: Partial<NonNullable<PropUsage["declared"]>>): PropUsage["declared"] => ({ type: null, required: null, default: null, hasDefault: null, defaultRef: null, ...extra });
/** A declared prop with a literal default, `md` unless given. */
const withLiteral = (name: string, value = "md", extra: Partial<PropUsage> = {}) => prop(name, { status: "used", declared: declared({ default: value, hasDefault: true }), ...extra });
/** A declared prop with a non-literal default naming `ref`. */
const withRef = (name: string, ref: string) => prop(name, { status: "used", declared: declared({ hasDefault: true, defaultRef: ref }) });
const spreads = (filePath: string, line: number, props: OccurrencePropChip[] = []) => call(filePath, line, [...props, dyn("...rest")]);
/** A call through a wrapper, one that can add props unless `passesThrough`. */
const wrapped = (filePath: string, line: number, callee: string, passesThrough = false) => call(filePath, line, [], { trace: [{ kind: "hoc", callee, ...(passesThrough ? {} : { mayAddProps: true as const }) }] });
/** A component's input: its props are every name its calls set, unless given. It has declared props when a prop has a status. */
function input(occurrences: OccurrenceRow[], props?: PropUsage[], events: string[] = []): UsageInput {
  const names = props ?? [...new Set(occurrences.flatMap(o => o.props.map(chip => chip.name)))].map(name => prop(name));
  return { occurrences, props: names, events: events.map(name => ({ name, boundCount: 1 })), hasDeclaredApi: names.some(p => p.status !== null) };
}
function view(given: UsageInput, filters: Partial<UsageFilters> = {}): UsageView {
  return usageView(usageIndex(given), { find: "", area: null, picks: [], sort: DEFAULT_USAGE_SORT, ...filters });
}
const pick = (name: string, kind: UsagePick["kind"], label = ""): UsagePick => ({ prop: name, kind, label });
const valuesOf = (v: UsageView, name: string) => v.props.find(row => row.name === name)?.values.map(value => [value.kind, value.label, value.count]);

describe("usageView values", () => {
  it.each<[string, UsageInput, Partial<UsageFilters>, string, unknown]>([
    ["a written value is its own value", input([call("a.tsx", 1, [lit("size", "large")]), call("a.tsx", 2, [lit("size", "large")]), call("a.tsx", 3, [lit("size", "small")])]), {}, "size", [["value", "large", 2], ["value", "small", 1]]],
    ["a variable counts as Expression", input([call("a.tsx", 1, [ref("tone", "tone")]), call("a.tsx", 2, [lit("tone", "red")])]), {}, "tone", [["value", "red", 1], ["dynamic", "", 1]]],
    ["an expression counts as Expression", input([call("a.tsx", 1, [dyn("label")])]), {}, "label", [["dynamic", "", 1]]],
    ["a call without the prop counts as not set", input([call("a.tsx", 1, [lit("size", "large")]), call("a.tsx", 2)]), {}, "size", [["value", "large", 1], ["unset", "", 1]]],
    ["a bound Vue listener sets its event as Expression", input([call("a.vue", 1, [], { events: ["close"] }), call("a.vue", 2)], [], ["close"]), {}, "close", [["dynamic", "", 1], ["unset", "", 1]]],
    ["a written false is the value false", input([call("a.tsx", 1, [lit("disabled", "false")])]), {}, "disabled", [["value", "false", 1]]],
    ["an empty string is its own value", input([call("a.tsx", 1, [lit("alt", "")])]), {}, "alt", [["value", "", 1]]],
    ["a picked value the other filters leave at 0 stays, at 0", input([call("a.tsx", 1, [lit("size", "large"), lit("tone", "red")]), call("a.tsx", 2, [lit("size", "small"), lit("tone", "blue")])]), { picks: [pick("tone", "value", "red"), pick("size", "value", "small")] }, "size", [["value", "large", 1], ["value", "small", 0]]],
    ["not set stays last, after a picked value left at 0", input([call("a.tsx", 1, [lit("size", "large"), lit("tone", "red")]), call("a.tsx", 2, [lit("size", "small"), lit("tone", "blue")]), call("a.tsx", 3, [lit("tone", "red")])]), { picks: [pick("tone", "value", "red"), pick("size", "value", "small")] }, "size", [["value", "large", 1], ["value", "small", 0], ["unset", "", 1]]],
    ["a prop's own picks don't narrow its own list", input([call("a.tsx", 1, [lit("size", "large")]), call("a.tsx", 2, [lit("size", "small")])]), { picks: [pick("size", "value", "large")] }, "size", [["value", "large", 1], ["value", "small", 1]]],
    ["search narrows every list", input([call("a/One.tsx", 1, [lit("size", "large")]), call("b/Two.tsx", 1, [lit("size", "small")])]), { find: "a/" }, "size", [["value", "large", 1]]],
    ["a literal default's row counts the uses that write it and the fully seen uses that leave the prop out", input([call("a.tsx", 1, [lit("size", "md")]), call("a.tsx", 2, [lit("size", "sm")]), call("a.tsx", 3), call("a.tsx", 4)], [withLiteral("size")]), {}, "size", [["default", "md", 3], ["value", "sm", 1]]],
    ["a written value comes before the default on a tie", input([call("a.tsx", 1, [lit("expanded", "true")]), call("a.tsx", 2, [lit("expanded", "true")]), call("a.tsx", 3), call("a.tsx", 4)], [withLiteral("expanded", "false")]), {}, "expanded", [["value", "true", 2], ["default", "false", 2]]],
    ["a non-literal default's row counts the fully seen uses that leave the prop out, and sorts with the values before Expression", input([call("a.tsx", 1, [ref("icon", "star")]), call("a.tsx", 2), call("a.tsx", 3)], [withRef("icon", "defaultIcon")]), {}, "icon", [["default", "defaultIcon", 2], ["dynamic", "", 1]]],
    ["a use Scout can't fully see that leaves the prop out counts as Unknown: a spread, a call it's passed to, or a wrapper that can add props", input([call("a.tsx", 1, [lit("size", "md")]), spreads("a.tsx", 2), wrapped("a.tsx", 3, "withTheme"), call("a.tsx", 4, [], { credit: { kind: "argument", callee: "useModal", index: 0 } }), call("a.tsx", 5)], [withLiteral("size")]), {}, "size", [["default", "md", 2], ["unseen", "", 3]]],
    ["a use through a wrapper that passes props through counts as fully seen", input([call("a.tsx", 1, [lit("size", "sm")]), wrapped("a.tsx", 2, "memo", true)], [withLiteral("size")]), {}, "size", [["value", "sm", 1], ["default", "md", 1]]],
    ["a class list counts each class once per use, and a use without it as not set", input([call("a.tsx", 1, [lit("className", "w-full flex")]), call("a.tsx", 2, [lit("className", "flex flex")]), call("a.tsx", 3, [lit("className", "mt-2 w-fit | w-fit")]), call("a.tsx", 4)]), {}, "className", [["value", "flex", 2], ["value", "mt-2", 1], ["value", "w-fit", 1], ["value", "w-full", 1], ["unset", "", 1]]],
    ["a Vue class list counts each class", input([call("a.vue", 1, [lit("class", "a b")])]), {}, "class", [["value", "a", 1], ["value", "b", 1]]],
    ["a style keeps its whole value", input([call("a.tsx", 1, [lit("style", "a b")])]), {}, "style", [["value", "a b", 1]]],
    ["styling, events and attributes get Unknown too", input([call("a.tsx", 1, [lit("className", "x")]), spreads("a.tsx", 2)], [prop("className")]), {}, "className", [["value", "x", 1], ["unseen", "", 1]]],
    ["not set counts only fully seen uses that leave out a prop with no known default", input([call("a.tsx", 1, [lit("size", "sm")]), call("a.tsx", 2), spreads("a.tsx", 3)], [prop("size", { status: "used", declared: declared({ hasDefault: false }) })]), {}, "size", [["value", "sm", 1], ["unseen", "", 1], ["unset", "", 1]]],
    ["a prop from a head projected before defaults were read has no default row", input([call("a.tsx", 1, [lit("size", "md")]), call("a.tsx", 2)], [prop("size", { status: "used", declared: { type: null, required: null, default: "md" } })]), {}, "size", [["value", "md", 1], ["unset", "", 1]]],
  ])("%s", (_title, given, filters, name, expected) => {
    expect(valuesOf(view(given, filters), name)).toEqual(expected);
  });

  it("leaves spreads out of the column", () => {
    expect(view(input([call("a.tsx", 1, [dyn("...rest"), lit("size", "large")])])).props.map(row => row.name)).toEqual(["size"]);
  });

  it("orders props by how many calls set them, then by name", () => {
    const calls = [call("a.tsx", 1, [lit("b", "1"), lit("a", "1")]), call("a.tsx", 2, [lit("c", "1")]), call("a.tsx", 3, [lit("c", "1")])];
    expect(view(input(calls, [prop("a"), prop("b"), prop("c"), prop("d", { status: "unused" })])).props.map(row => [row.name, row.set])).toEqual([["c", 2], ["a", 1], ["b", 1], ["d", 0]]);
  });
});

describe("usageView groups", () => {
  it.each([
    ["className", "styling"], ["class", "styling"], ["style", "styling"], ["sx", "styling"], ["css", "styling"],
    ["key", "attribute"], ["ref", "attribute"], ["data-state", "attribute"], ["aria-label", "attribute"],
    ["qaSelector", "attribute"], ["qa-id", "attribute"], ["e2eId", "attribute"], ["testId", "attribute"], ["test_id", "attribute"], ["dataTestId", "attribute"],
    ["onLabel", "prop"],
    ["variant", "prop"], ["quantity", "prop"], ["latestId", "prop"], ["TestId", "prop"],
  ])("%s is listed under %s", (name, group) => {
    expect(view(input([call("a.tsx", 1, [lit(name, "x")])])).props.find(row => row.name === name)?.group).toBe(group);
  });

  it.each<[string, string, string, PropUsage["status"]]>([
    ["title", "without declared props", "prop", null],
    ["id", "without declared props", "attribute", null],
    ["title", "that doesn't declare it", "attribute", "undeclared"],
    ["gap-3", "that doesn't declare it", "attribute", "undeclared"],
    ["class", "that doesn't declare it", "styling", "undeclared"],
    ["title", "that declares it", "prop", "used"],
    ["id", "that declares it", "prop", "used"],
  ])("%s on a component %s is listed under %s", (name, _component, group, status) => {
    expect(view(input([call("a.tsx", 1, [lit(name, "x")])], [prop(name, { status })])).props.find(row => row.name === name)?.group).toBe(group);
  });

  it("lists a prop the scan counts among the component's events under events", () => {
    expect(view(input([call("a.tsx", 1, [dyn("onClick")])], undefined, ["onClick"])).props.find(row => row.name === "onClick")?.group).toBe("event");
  });

  it.each(["close", "hidden"])("lists a Vue listener %s under events on a component with declared props", (name) => {
    expect(view({ ...input([call("a.vue", 1, [], { events: [name] })], [], [name]), hasDeclaredApi: true }).props.find(row => row.name === name)?.group).toBe("event");
  });
});

describe("topProps", () => {
  it("picks the three most set props, leaving out styling, events, attributes, spreads and never-set declared props", () => {
    const props = [
      prop("variant", { omittedCount: 2 }), prop("size", { omittedCount: 5 }), prop("tone", { omittedCount: 5 }), prop("label", { omittedCount: 8 }),
      prop("className"), prop("onClick"), prop("data-state"), prop("...rest"), prop("hidden", { status: "unused" }),
    ];
    const { top } = topProps({ props, events: [{ name: "onClick", boundCount: 10 }], hasDeclaredApi: false }, 10);
    expect(top.map(p => [p.name, p.set])).toEqual([["variant", 8], ["size", 5], ["tone", 5]]);
  });

  it("counts written values that read the same once, and variables with expressions as one {…}, keeping the three most used", () => {
    const tone = prop("tone", {
      written: [{ value: "true", count: 2 }, { value: "red", count: 4 }, { value: "true", count: 3 }, { value: "blue", count: 1 }],
      references: [{ ref: "tone", count: 2 }],
      dynamicCount: 3,
    });
    expect(topProps({ props: [tone], events: [], hasDeclaredApi: false }, 15).top[0]?.values).toEqual([
      { kind: "value", label: "true", count: 5 },
      { kind: "dynamic", label: "", count: 5 },
      { kind: "value", label: "red", count: 4 },
    ]);
  });

  it("counts the uses that write a literal default and the uses that leave the prop out on the default's value", () => {
    const size = prop("size", { status: "used", written: [{ value: "sm", count: 7 }, { value: "md", count: 5 }], omittedCount: 23, defaultCount: 23, declared: declared({ default: "md", hasDefault: true }) });
    expect(topProps({ props: [size], events: [], hasDeclaredApi: true }, 35).top[0]?.values).toEqual([
      { kind: "default", label: "md", count: 28, literal: true },
      { kind: "value", label: "sm", count: 7 },
    ]);
  });

  it("gives a non-literal default its own value, counting only the uses that leave the prop out", () => {
    const icon = prop("icon", { status: "used", references: [{ ref: "defaultIcon", count: 2 }], omittedCount: 6, defaultCount: 6, declared: declared({ hasDefault: true, defaultRef: "defaultIcon" }) });
    expect(topProps({ props: [icon], events: [], hasDeclaredApi: true }, 8).top[0]?.values).toEqual([
      { kind: "default", label: "defaultIcon", count: 6 },
      { kind: "dynamic", label: "", count: 2 },
    ]);
  });

  it("leaves out a name a component with declared props doesn't declare", () => {
    const props = [prop("size", { status: "used", omittedCount: 4 }), prop("gap-3", { status: "undeclared", omittedCount: 1 })];
    expect(topProps({ props, events: [], hasDeclaredApi: true }, 5).top.map(p => p.name)).toEqual(["size"]);
  });

  it("adds no default value for a prop without a known default", () => {
    const tone = prop("tone", { status: "used", written: [{ value: "red", count: 2 }], omittedCount: 3, declared: declared({ hasDefault: false }) });
    expect(topProps({ props: [tone], events: [], hasDeclaredApi: true }, 5).top[0]?.values).toEqual([{ kind: "value", label: "red", count: 2 }]);
  });
});

describe("declaredVerdicts", () => {
  const summary = (apiUsage: Partial<ComponentDetailHead["summary"]["apiUsage"]>, unseenCount = 0) => ({
    footprint: { callCount: 4, fileCount: 1, rendersCount: 0, renderedByCount: 0, unseenCount },
    apiUsage: { declaredCount: 3, usedCount: 1, neverUsedCount: 2, undeclaredCount: 0, ...apiUsage },
    provenance: { written: 0, reference: 0, dynamic: 0 },
  });
  const props = [prop("tone", { status: "unused", verdict: "unused" }), prop("align", { status: "unused", verdict: "possibly-unused", declared: declared({ hasDefault: false }) }), prop("label", { status: "unused", verdict: "unused" }), prop("size", { status: "used" })];

  it("names the declared props of each verdict, by name", () => {
    const lists = declaredVerdicts({ props, hasDeclaredApi: true, summary: summary({ unusedCount: 2, possiblyUnusedCount: 1 }) });
    expect([lists?.unused, lists?.possiblyUnused]).toEqual([["label", "tone"], ["align"]]);
  });

  it.each<[string, number, string | undefined, boolean | null, NonNullable<ReturnType<typeof declaredVerdicts>>["why"]]>([
    ["the uses Scout can't fully see", 2, undefined, false, { unseenUses: 2, packageComponentId: null, unreadDefaults: false }],
    ["the package component whose uses might set the props", 0, "pkg", false, { unseenUses: 0, packageComponentId: "pkg", unreadDefaults: false }],
    ["that Scout couldn't read a possibly unused prop's default", 0, undefined, null, { unseenUses: 0, packageComponentId: null, unreadDefaults: true }],
  ])("says what can make a prop possibly unused: %s", (_title, unseenCount, packageComponentId, hasDefault, why) => {
    const align = prop("align", { status: "unused", verdict: "possibly-unused", declared: declared({ hasDefault }) });
    const head = { props: [align], hasDeclaredApi: true, summary: summary({ unusedCount: 0, possiblyUnusedCount: 1 }, unseenCount), ...(packageComponentId ? { packageComponentId } : {}) };
    expect(declaredVerdicts(head)?.why).toEqual(why);
  });

  it("is null without declared props, and for a head without verdict counts: no uses, or projected before verdicts", () => {
    expect(declaredVerdicts({ props, hasDeclaredApi: false, summary: summary({ unusedCount: 2, possiblyUnusedCount: 1 }) })).toBeNull();
    expect(declaredVerdicts({ props, hasDeclaredApi: true, summary: summary({}) })).toBeNull();
  });
});

describe("usageView filters", () => {
  const sizes = input([call("a.tsx", 1, [lit("size", "large")]), call("a.tsx", 2, [lit("size", "small")]), call("a.tsx", 3, [lit("size", "medium")])]);
  const both = input([
    call("a.tsx", 1, [lit("size", "large"), lit("tone", "red")]),
    call("a.tsx", 2, [lit("size", "small"), lit("tone", "red")]),
    call("a.tsx", 3, [lit("size", "small"), lit("tone", "blue")]),
  ]);

  it.each<[string, UsageInput, Partial<UsageFilters>, number]>([
    ["two values of one prop match either", sizes, { picks: [pick("size", "value", "large"), pick("size", "value", "small")] }, 2],
    ["picks on two props must both match", both, { picks: [pick("size", "value", "large"), pick("tone", "value", "red")] }, 1],
    ["a value set picked as the totals list it matches a call that wrote it in another order, and no other set", input([scanned(1, "size", { tier: "written", valueSet: ["small", "medium"] }), scanned(2, "size", { tier: "written", valueSet: ["large", "medium"] })]), { picks: [pick("size", "value", "medium | small")] }, 1],
    ["a value set picked doesn't match a written string that lists its values in another order", input([scanned(1, "size", { tier: "written", valueSet: ["small", "medium"] }), scanned(2, "size", { tier: "written", value: "small | medium" })]), { picks: [pick("size", "value", "medium | small")] }, 1],
    ["a not-set pick matches calls without the prop", input([call("a.tsx", 1, [lit("size", "large")]), call("a.tsx", 2)]), { picks: [pick("size", "unset")] }, 1],
    ["an Expression pick matches variables and expressions", input([call("a.tsx", 1, [ref("tone", "t")]), call("a.tsx", 2, [dyn("tone")]), call("a.tsx", 3, [lit("tone", "red")])]), { picks: [pick("tone", "dynamic")] }, 2],
    ["search matches the path", both, { find: "A.TSX" }, 3],
    ["search matches a prop as written", sizes, { find: 'size="large"' }, 1],
    ["search matches a prop without quotes", sizes, { find: "size=large" }, 1],
    ["search matches a written false as a call line shows it", input([call("a.tsx", 1, [lit("disabled", "false")]), call("a.tsx", 2)]), { find: "disabled={false}" }, 1],
    ["search and a filter apply together", both, { find: "tone=red", picks: [pick("size", "value", "small")] }, 1],
    ["a default's pick matches the uses that write a literal default and the fully seen uses that leave the prop out", input([call("a.tsx", 1, [lit("size", "md")]), call("a.tsx", 2), spreads("a.tsx", 3), call("a.tsx", 4)], [withLiteral("size")]), { picks: [pick("size", "default")] }, 3],
    ["an Unknown pick matches the uses Scout can't fully see that leave the prop out", input([spreads("a.tsx", 1), spreads("a.tsx", 2, [lit("size", "sm")]), wrapped("a.tsx", 3, "withTheme"), call("a.tsx", 4)]), { picks: [pick("size", "unseen")] }, 2],
  ])("%s", (_title, given, filters, shown) => {
    expect(view(given, filters).shown).toBe(shown);
  });

  it("keeps the uses whose class list has a picked class, not a longer one, and counts the class on them", () => {
    const v = view(input([call("a.tsx", 1, [lit("className", "w-full flex")]), call("a.tsx", 2, [lit("className", "flex")]), call("a.tsx", 3, [lit("className", "flex-col")])]), { picks: [pick("className", "value", "flex")] });
    expect([v.shown, valuesOf(v, "className")?.[0]]).toEqual([2, ["value", "flex", 2]]);
  });

  it("counts a call that fails only one prop's filter in that prop's list, and nowhere else", () => {
    const v = view(both, { picks: [pick("size", "value", "large"), pick("tone", "value", "red")] });
    expect({ size: valuesOf(v, "size"), tone: valuesOf(v, "tone"), shown: v.shown }).toEqual({ size: [["value", "large", 1], ["value", "small", 1]], tone: [["value", "red", 1]], shown: 1 });
  });

  it("counts one active filter per filtered prop plus the folder, and search only as filtered", () => {
    expect([view(both, { picks: [pick("size", "value", "large"), pick("size", "value", "small"), pick("tone", "value", "red")], area: "." }), view(both, { find: "a" })].map(v => [v.active, v.filtered])).toEqual([[3, true], [0, true]]);
  });

  it("counts a search only when it holds more than spaces", () => {
    expect([view(both, { find: " a " }), view(both, { find: "  " })].map(v => [v.searched, v.filtered])).toEqual([[true, true], [false, false]]);
  });

  it("counts every stored row, including two at one place", () => {
    expect(view(input([call("a.tsx", 6, [], { owner: { componentId: "x", displayName: "X" } }), call("a.tsx", 6, [], { owner: { componentId: "y", displayName: "Y" } })])).total).toBe(2);
  });
});

describe("count and empty-list text", () => {
  const calls = input([call("src/a/Pay.tsx", 1, [lit("size", "large")]), call("src/a/Pay.tsx", 2), call("src/b/Panel.tsx", 1, [lit("size", "small")])]);

  it.each<[string, Partial<UsageFilters>, UsageDue | null, ReturnType<typeof countText>]>([
    ["the calls and files without filters", {}, null, { short: "3 uses", long: "3 uses · 2 files" }],
    ["the calls in view of every call under a filter", { picks: [pick("size", "value", "large")] }, null, { short: "1 of 3 uses", long: "1 of 3 uses · 1 file" }],
    ["the calls in view of every call under a folder filter", { area: "src/b" }, null, { short: "1 of 3 uses", long: "1 of 3 uses · 1 file" }],
    ["a deprecated component's calls as still to migrate", {}, "to migrate", { short: "3 to migrate", long: "3 uses still to migrate · 2 files" }],
    ["a deprecated component's calls in view as still to migrate under a filter", { picks: [pick("size", "value", "large")] }, "to migrate", { short: "1 of 3 to migrate", long: "1 of 3 uses still to migrate · 1 file" }],
  ])("counts %s", (_title, filters, due, text) => {
    expect(countText(view(calls, filters), due)).toEqual(text);
  });

  it.each<[string, boolean, CopyListInput["migrationStatus"], UsageDue | null]>([
    ["says a superseded component's calls are to migrate", true, { status: "superseded", by: { packageName: "@example/ui", exportName: "Button" } }, "to migrate"],
    ["says a retired component's calls are to remove", true, { status: "retired", reason: "Use a link instead" }, "to remove"],
    ["says nothing is due for a component that isn't deprecated", false, { status: "active" }, null],
  ])("%s", (_title, deprecated, status, due) => {
    expect(usageDue(deprecated, status)).toBe(due);
  });

  it.each<[string, UsageDue | null, string]>([
    ["packages or folders as used in for a component that isn't deprecated", null, "Used in"],
    ["packages or folders as still used in for a deprecated one", "to migrate", "Still used in"],
  ])("heads the %s", (_title, due, heading) => {
    expect(whereHeading(due)).toBe(heading);
  });

  it.each<[string, Partial<UsageFilters>, string | null]>([
    ["names the search and the filters when together they leave no calls", { find: "zzz", picks: [pick("size", "value", "large")] }, "No uses match this search and these filters."],
    ["names the search when it leaves no calls", { find: "zzz" }, "No uses match this search."],
    ["names the filters when they leave no calls", { picks: [pick("size", "value", "medium")] }, "No uses match these filters."],
    ["says nothing while calls are in view", { find: "pay" }, null],
  ])("%s", (_title, filters, text) => {
    expect(emptyText(view(calls, filters))).toBe(text);
  });
});

describe("usageView folders", () => {
  const spread = input([call("src/a/One.tsx", 1, [lit("size", "large")]), call("src/b/Two.tsx", 1, [lit("size", "small")]), call("src/b/Three.tsx", 1, [lit("size", "small")])]);

  it("counts folders under every filter but the folder, highest first", () => {
    expect(view(spread, { area: "src/a" }).areas.map(a => [a.key, a.label, a.count, a.picked])).toEqual([["src/b", "b", 2, false], ["src/a", "a", 1, true]]);
  });

  it("lists a picked folder the other filters leave empty first, at 0", () => {
    expect(view(spread, { area: "src/b", picks: [pick("size", "value", "large")] }).areas.map(a => [a.key, a.count])).toEqual([["src/b", 0], ["src/a", 1]]);
  });

  it("labels files directly in the shared folder with the folder and a slash", () => {
    expect(view(input([call("src/a/One.tsx", 1), call("src/Two.tsx", 1)])).areas.map(a => [a.key, a.label])).toEqual([["src/a", "a"], ["src", "src/"]]);
  });

  it("labels files at the repo root as the repo root", () => {
    expect(view(input([call("One.tsx", 1), call("src/Two.tsx", 1)])).areas.map(a => [a.key, a.label])).toEqual([[".", "(repo root)"], ["src", "src"]]);
  });
});

describe("usageView by package", () => {
  const at = (filePath: string, usedIn?: string) => call(filePath, 1, [], usedIn !== undefined ? { usedIn } : {});
  const spread = input([at("apps/web/src/App.tsx", "@example/web"), at("apps/web/src/Nav.tsx", "@example/web"), at("scripts/preview.tsx", "whole-repo-scope")]);

  it("lists the calls by package, each under its full name", () => {
    const v = view(spread);
    expect([v.byPackage, v.areas.map(a => [a.key, a.label, a.count])]).toEqual([true, [["@example/web", "@example/web", 2], ["whole-repo-scope", "whole-repo-scope", 1]]]);
  });

  it.each<[string, OccurrenceRow[], string[]]>([
    ["every call in one package", [at("apps/web/src/App.tsx", "@example/web"), at("apps/web/lib/Nav.tsx", "@example/web")], ["apps/web/lib", "apps/web/src"]],
    ["calls with no package", [at("apps/web/src/App.tsx"), at("scripts/preview.tsx")], ["apps", "scripts"]],
    ["calls in two packages and one with no package", [at("apps/web/src/App.tsx", "@example/web"), at("apps/admin/src/App.tsx", "@example/admin"), at("scripts/preview.tsx")], ["apps", "scripts"]],
  ])("keeps the folder list for %s", (_title, rows, keys) => {
    const v = view(input(rows));
    expect([v.byPackage, v.areas.map(a => a.key)]).toEqual([false, keys]);
  });

  it("filters to one package", () => {
    expect(view(spread, { area: "@example/web" }).shown).toBe(2);
  });

  it("groups the files by package past 24 files, each section with the folders its files share", () => {
    const many = Array.from({ length: 30 }, (_, i) => (i % 2 ? at(`apps/web/src/F${i}.tsx`, "@example/web") : at(`apps/admin/src/F${i}.tsx`, "@example/admin")));
    expect(view(input(many)).sections.map(s => [s.label, s.shared, s.files.length])).toEqual([["@example/admin", "apps/admin/src/", 15], ["@example/web", "apps/web/src/", 15]]);
  });

  it("names the package in the filters and in the header of a package's own copy", () => {
    const v = view(spread, { area: "@example/web" });
    const text = copyListText({ sections: v.sections, displayName: "SharedButton", repoId: "whole-repo-scope", deprecated: false, migrationStatus: { status: "active" }, byPackage: true, folderKey: "@example/web", filters: "", href: "https://scout.test/x", urlFor: () => null });
    expect([filterText([], "@example/web", "", valueLabel, true), text.split("\n")[0]]).toEqual(["package @example/web", "SharedButton in whole-repo-scope, package @example/web: 2 uses in 2 files"]);
  });
});

describe("the filter column", () => {
  const names = (rows: readonly { name: string }[]) => rows.map(row => row.name);
  const sized = input([call("a.tsx", 1, [lit("size", "large")])], [
    prop("size", { status: "used" }), prop("tone", { status: "unused", verdict: "unused" }), prop("variant", { status: "unused", verdict: "possibly-unused" }), withLiteral("price", "0", { status: "unused" }),
  ]);

  it.each<[string, Partial<UsageFilters>, string[][]]>([
    ["lists props by verdict: defaulted ones under Prop values, then Possibly unused props, then Unused props", {}, [["size", "price"], ["variant"], ["tone"]]],
    ["keeps a filtered possibly unused prop under Possibly unused props", { picks: [pick("variant", "unset")] }, [["size", "price"], ["variant"], ["tone"]]],
    ["keeps a filtered unused prop under Prop values", { picks: [pick("tone", "unset")] }, [["size", "price", "tone"], ["variant"], []]],
  ])("%s", (_title, filters, lists) => {
    const sections = propSections(view(sized, filters), "");
    expect([names(sections.listed), names(sections.possiblyUnused), names(sections.unused)]).toEqual(lists);
  });

  it("lists styling, events and attributes in that order, each with its props set or not", () => {
    const given = input([call("a.tsx", 1, [lit("className", "x"), dyn("onClick")])], [prop("size"), prop("className"), prop("onClick"), prop("data-state"), prop("style")], ["onClick"]);
    expect(propSections(view(given), "").groups.map(g => [g.group, names(g.props)])).toEqual([["styling", ["className", "style"]], ["event", ["onClick"]], ["attribute", ["data-state"]]]);
  });

  it("while no call is in view, leaves Unused props empty and keeps only filtered props", () => {
    const given = input([call("a.tsx", 1, [lit("size", "large"), lit("className", "x")])], [prop("size"), prop("tone"), prop("className"), prop("style"), prop("onClick")]);
    const sections = propSections(view(given, { picks: [pick("size", "value", "small"), pick("className", "value", "x")] }), "");
    expect([names(sections.listed), sections.unused, sections.groups.map(g => [g.group, names(g.props)])]).toEqual([["size"], [], [["styling", ["className"]]]]);
  });

  it("finds props by any part of their name, ignoring case and spaces, in every list", () => {
    const given = input([call("a.tsx", 1, [lit("size", "large"), lit("tone", "red"), dyn("onClick")])], [prop("size"), prop("tone"), prop("onClick"), prop("iconName"), prop("variant")], ["onClick"]);
    const sections = propSections(view(given), " ON ");
    expect([sections.finding, names(sections.listed), names(sections.unused), sections.groups.map(g => [g.group, names(g.props)])]).toEqual([true, ["tone", "iconName"], [], [["event", ["onClick"]]]]);
  });

  it.each([
    [10, false],
    [11, true],
  ])("with %i props, offers Find a prop: %s", (count, findable) => {
    const given = input([call("a.tsx", 1)], Array.from({ length: count }, (_, i) => prop(`p${i}`)));
    expect(propSections(view(given), "").findable).toBe(findable);
  });

  const inOne = (n: number) => input(Array.from({ length: n }, (_, i) => call(`src/a/F${i}.tsx`, 1)));
  it.each<[string, UsageInput, Partial<UsageFilters>, ReturnType<typeof oneFolder>]>([
    ["names the folder of every call", inOne(3), {}, "a/"],
    ["says nothing for calls in two folders", input([call("src/a/One.tsx", 1), call("src/b/Two.tsx", 1)]), {}, null],
    ["says nothing while the folder is filtered", inOne(2), { area: "src/a" }, null],
  ])("one-folder sentence: %s", (_title, given, filters, folder) => {
    expect(oneFolder(view(given, filters))).toEqual(folder);
  });

  it.each<[string, UsagePick[], UsagePick, UsagePick[]]>([
    ["removes a picked value and keeps the others", [pick("size", "value", "large"), pick("size", "value", "small")], pick("size", "value", "large"), [pick("size", "value", "small")]],
    ["adds a value another prop has picked too, and keeps that pick", [pick("disabled", "value", "true")], pick("fullWidth", "value", "true"), [pick("disabled", "value", "true"), pick("fullWidth", "value", "true")]],
  ])("togglePick %s", (_title, picks, toggled, after) => {
    expect(togglePick(picks, toggled)).toEqual(after);
  });
});

describe("resolvePicks", () => {
  const index = usageIndex(input([call("a.tsx", 1, [lit("size", "sm")]), call("a.tsx", 2)], [withLiteral("size"), withRef("icon", "defaultIcon"), prop("label")]));
  const literal = (name: string, label: string): UsagePick => ({ ...pick(name, "default", label), literal: true });

  it.each<[string, UsagePick[], UsagePick[]]>([
    ["not set on a prop with a literal default picks the default's row", [pick("size", "unset")], [literal("size", "md")]],
    ["not set on a prop with a non-literal default picks the default's row", [pick("icon", "unset")], [pick("icon", "default", "defaultIcon")]],
    ["not set on a prop with no known default stays not set", [pick("label", "unset")], [pick("label", "unset")]],
    ["a default's pick takes the default as its label", [pick("size", "default")], [literal("size", "md")]],
    ["a written value that reads as a literal default picks the default's row", [pick("size", "value", "md")], [literal("size", "md")]],
    ["two links to one row pick it once", [pick("size", "unset"), pick("size", "default")], [literal("size", "md")]],
  ])("%s", (_title, picks, resolved) => {
    expect(resolvePicks(index, picks)).toEqual(resolved);
  });

  it("counts a default's row as its Top props chip does, on the usage the chip links to", () => {
    const field = component(repoDeclaration("shop", "src/Field.tsx", "Field"), {
      declared: { props: { size: { default: "md" }, icon: { hasDefault: true, defaultRef: "defaultIcon" } }, hasRest: false },
      props: {
        size: { values: [{ provenance: "written", value: "md", count: 1 }, { provenance: "written", value: "sm", count: 1 }], dynamic: 0, omitted: 4 },
        icon: { values: [{ provenance: "reference", ref: "myIcon", count: 1 }], dynamic: 0, omitted: 5 },
        "...rest": { values: [], dynamic: 1, omitted: 5 },
      },
    });
    const uses = [
      resolvedAt(field, "src/App.tsx", 1, { props: { size: { tier: "written", value: "md" } } }),
      resolvedAt(field, "src/App.tsx", 2, { props: { size: { tier: "written", value: "sm" }, icon: { tier: "reference", ref: "myIcon" } } }),
      resolvedAt(field, "src/App.tsx", 3),
      resolvedAt(field, "src/App.tsx", 4, { props: { "...rest": { tier: "dynamic" } } }),
      resolvedAt(field, "src/App.tsx", 5, { trace: [{ kind: "hoc", callee: "withTheme", mayAddProps: true }] }),
      resolvedAt(field, "src/App.tsx", 6, { trace: [{ kind: "hoc", callee: "memo" }] }),
    ];
    const context = createProjectionContext(artifact({ repoId: "shop", components: [field], occurrences: uses }));
    const head = deriveComponentDetailHead(context, field.id);
    if (!head) throw new Error("no head");
    const index = usageIndex({ ...head, occurrences: context.occurrences.map(o => deriveOccurrenceRow(o, context.names)) });
    const chips = topProps(head, head.summary.footprint.callCount).top.flatMap(p => p.values.filter(v => v.kind === "default").map(v => [p.name, v.count]));
    const rows = chips.map(([name]) => {
      const picks = resolvePicks(index, [pick(name as string, "default")]);
      return [name, usageView(index, { find: "", area: null, picks, sort: DEFAULT_USAGE_SORT }).props.find(r => r.name === name)?.values.find(v => v.picked)?.count];
    });
    expect({ chips, rows }).toEqual({ chips: [["size", 3], ["icon", 3]], rows: [["size", 3], ["icon", 3]] });
  });
});

describe("value and call text", () => {
  it.each<[Parameters<typeof valueLabel>[0], string]>([
    [{ kind: "value", label: "large" }, "large"],
    [{ kind: "value", label: "" }, '""'],
    [{ kind: "value", label: "me-2 ms-2" }, '"me-2 ms-2"'],
    [{ kind: "dynamic", label: "" }, "Expression"],
    [{ kind: "unseen", label: "" }, "Unknown"],
    [{ kind: "unset", label: "" }, "Not set"],
  ])("valueLabel(%j) is %s", (value, text) => {
    expect(valueLabel(value)).toBe(text);
  });

  it.each<[OccurrencePropChip, string]>([
    [lit("size", "large"), 'size="large"'],
    [lit("isFullWidth", "true"), "isFullWidth"],
    [lit("disabled", "false"), "disabled={false}"],
    [ref("variant", "tone"), "variant={tone}"],
    [dyn("label"), "label={…}"],
    [dyn("...rest"), "{...rest}"],
  ])("callJsx(%j) is %s", (chip, text) => {
    expect(callJsx(chip)).toBe(text);
  });
});

const columnsFor = (given: UsageInput, picks: UsagePick[] = [], room = 1000) => valueColumns(usageIndex(given), picks, room, 7).map(c => c.prop);
function viewWith(given: UsageInput, filters: Partial<UsageFilters> = {}, columns: string[] = []): UsageView {
  return usageView(usageIndex(given), { find: "", area: null, picks: [], sort: DEFAULT_USAGE_SORT, ...filters }, columns);
}
const files = (v: UsageView) => v.sections.flatMap(s => s.files.map(f => `${f.lead}${f.base}`));
const owned = (id: string) => ({ owner: { componentId: id, displayName: id.toUpperCase() } });

describe("usageView call lines", () => {
  it("merges the rows at one place into one line listing every owner once, and still counts each row", () => {
    const v = viewWith(input([call("src/Pay.tsx", 6, [lit("size", "large")], owned("form")), call("src/Pay.tsx", 6, [lit("size", "large")], owned("dialog")), call("src/Pay.tsx", 6, [lit("size", "large")], owned("form")), call("src/Pay.tsx", 9, [], owned("form"))]));
    const file = v.sections[0]?.files[0];
    expect({ calls: file?.calls, lines: file?.lines.map(l => [l.line, l.owners.map(o => o.componentId), l.rows]) }).toEqual({ calls: 4, lines: [[6, ["form", "dialog"], 3], [9, ["form"], 1]] });
  });

  it("gives a call outside any component no owners", () => {
    expect(viewWith(input([call("src/config.tsx", 4)])).sections[0]?.files[0]?.lines[0]?.owners).toEqual([]);
  });

  it("lists a line's props most set in the scan first, then spreads, then its styling, events and attributes", () => {
    const given = input([call("src/a.tsx", 1, [lit("className", "x"), dyn("onClick"), dyn("...rest"), lit("tone", "red"), lit("size", "large")])], [prop("size", { written: [{ value: "large", count: 1 }] }), prop("className"), prop("onClick"), prop("tone", { written: [{ value: "red", count: 2 }] })], ["onClick"]);
    expect(viewWith(given).sections[0]?.files[0]?.lines[0]?.props.map(c => c.name)).toEqual(["tone", "size", "...rest", "className", "onClick"]);
  });

  it("names a file's owners once when every call line has the same ones", () => {
    const file = viewWith(input([call("src/Pay.tsx", 6, [], owned("form")), call("src/Pay.tsx", 6, [], owned("dialog")), call("src/Pay.tsx", 9, [], owned("dialog")), call("src/Pay.tsx", 9, [], owned("form"))])).sections[0]?.files[0];
    expect(file?.owners?.map(o => o.componentId)).toEqual(["form", "dialog"]);
  });

  it("marks a line's events and attributes quiet, and its props and spreads not", () => {
    const line = viewWith(input([call("src/a.tsx", 1, [dyn("onClick"), lit("data-state", "open"), lit("size", "large"), dyn("...rest")])], undefined, ["onClick"])).sections[0]?.files[0]?.lines[0];
    expect(Object.fromEntries(line?.props.map(c => [c.name, c.quiet]) ?? [])).toEqual({ onClick: true, "data-state": true, size: false, "...rest": false });
  });

  it.each<[string, Partial<OccurrenceRow>, string | null]>([
    ["a component passed to a function shows the function", { credit: { kind: "argument", callee: "makeControl", index: 0 } }, "makeControl"],
    ["a call through a helper shows the helper", { trace: [{ kind: "helper-call", callee: "renderRow" }] }, "renderRow"],
    ["a rendered call shows nothing", {}, null],
  ])("%s", (_title, extra, via) => {
    expect(viewWith(input([call("src/a.tsx", 1, [], extra)])).sections[0]?.files[0]?.lines[0]?.via).toBe(via);
  });
});

describe("usageView sort and grouping", () => {
  const calls = [call("src/c/Gamma.tsx", 1), call("src/b/Beta.tsx", 1, [lit("size", "small")]), call("src/a/Zeta.tsx", 1, [lit("size", "large")]), call("src/a/Zeta.tsx", 2, [lit("size", "large")])];

  it.each<[string, UsageFilters["sort"], string[], string[]]>([
    ["uses, highest first, then path", { key: "uses", dir: "desc" }, [], ["Zeta.tsx", "Beta.tsx", "Gamma.tsx"]],
    ["uses, lowest first", { key: "uses", dir: "asc" }, [], ["Beta.tsx", "Gamma.tsx", "Zeta.tsx"]],
    ["file name, A to Z", { key: "file", dir: "asc" }, [], ["Beta.tsx", "Gamma.tsx", "Zeta.tsx"]],
    ["a value column, highest first, files without it last", { key: "prop:size", dir: "desc" }, ["size"], ["Beta.tsx", "Zeta.tsx", "Gamma.tsx"]],
    ["a value column, lowest first, files without it last", { key: "prop:size", dir: "asc" }, ["size"], ["Zeta.tsx", "Beta.tsx", "Gamma.tsx"]],
  ])("sorts by %s", (_title, sort, columns, order) => {
    expect(files(viewWith(input(calls), { sort }, columns))).toEqual(order);
  });

  const byAs = [call("src/Span.tsx", 1, [lit("as", "span")]), call("src/Left.tsx", 1), spreads("src/Spread.tsx", 1), call("src/Block.tsx", 1, [lit("as", "block")])];
  it.each<[string, UsageInput, UsageFilters["sort"]["dir"], string[]]>([
    ["a default by its value, A to Z", input(byAs, [withLiteral("as", "div")]), "asc", ["Block.tsx", "Left.tsx", "Span.tsx", "Spread.tsx"]],
    ["a default by its value, Z to A, with Unknown still last", input(byAs, [withLiteral("as", "div")]), "desc", ["Span.tsx", "Left.tsx", "Block.tsx", "Spread.tsx"]],
    ["Unknown before Not set, Z to A", input(byAs), "desc", ["Span.tsx", "Block.tsx", "Spread.tsx", "Left.tsx"]],
  ])("sorts a value column's files: %s", (_title, given, dir, order) => {
    expect(files(viewWith(given, { sort: { key: "prop:as", dir } }, ["as"]))).toEqual(order);
  });

  it.each<[string, UsageFilters["sort"], UsageSortKey, UsageFilters["sort"]]>([
    ["flips the sorted column", { key: "file", dir: "asc" }, "file", { key: "file", dir: "desc" }],
    ["starts uses highest first", { key: "file", dir: "asc" }, "uses", { key: "uses", dir: "desc" }],
    ["starts the file name A to Z", { key: "uses", dir: "desc" }, "file", { key: "file", dir: "asc" }],
    ["starts a value column A to Z", { key: "uses", dir: "desc" }, "prop:size", { key: "prop:size", dir: "asc" }],
  ])("a header click %s", (_title, sort, key, next) => {
    expect(nextUsageSort(sort, key)).toEqual(next);
  });

  it.each<[string, string[], UsageFilters["sort"]]>([
    ["calls, highest first, while the sorted value column isn't shown", [], DEFAULT_USAGE_SORT],
    ["the value column's sort while it's shown", ["size"], { key: "prop:size", dir: "asc" }],
  ])("reports the sort applied: %s", (_title, columns, sort) => {
    expect(viewWith(input(calls), { sort: { key: "prop:size", dir: "asc" } }, columns).sort).toEqual(sort);
  });

  const many = (count: number) => Array.from({ length: count }, (_, i) => call(`src/${i % 2 ? "odd" : "even"}/File${i}.tsx`, 1));

  it.each<[string, OccurrenceRow[], Partial<UsageFilters>, boolean]>([
    ["groups by folder past 24 files in more than one folder", many(25), {}, true],
    ["keeps one list at 24 files", many(24), {}, false],
    ["keeps one list when sorted by anything but calls", many(25), { sort: { key: "file", dir: "asc" } }, false],
    ["keeps one list under a folder filter", many(50), { area: "src/odd" }, false],
    ["keeps one list when every file is in one folder", Array.from({ length: 25 }, (_, i) => call(`src/odd/File${i}.tsx`, 1)), {}, false],
  ])("%s", (_title, given, filters, grouped) => {
    expect(viewWith(input(given), filters).grouped).toBe(grouped);
  });
});

describe("usageView rows open", () => {
  const calls = [...Array.from({ length: 5 }, (_, i) => call(`src/a/F${i}.tsx`, 1)), call("src/b/G.tsx", 1)];
  it.each<[string, Partial<UsageFilters>, boolean]>([
    ["start open with 5 uses in view", { find: "src/a/" }, true],
    ["start closed with 6 uses in view", {}, false],
  ])("file rows %s", (_title, filters, open) => {
    expect(view(input(calls), filters).rowsOpen).toBe(open);
  });
});

describe("usageView file names", () => {
  it.each<[string, string[], Partial<UsageFilters>, string[]]>([
    ["a unique name shows no folder", ["src/a/Button.tsx", "src/b/Card.tsx"], { sort: { key: "file", dir: "asc" } }, ["Button.tsx", "Card.tsx"]],
    ["a generic name shows its parent folder", ["src/a/index.tsx"], {}, ["a/index.tsx"]],
    ["shared names show parent folders until they differ", ["src/a/x/Button.tsx", "src/b/x/Button.tsx"], { sort: { key: "file", dir: "asc" } }, ["a/x/Button.tsx", "b/x/Button.tsx"]],
    ["names are compared among the files in view", ["src/a/x/Button.tsx", "src/b/x/Button.tsx"], { find: "src/a/" }, ["Button.tsx"]],
  ])("%s", (_title, paths, filters, shown) => {
    expect(files(viewWith(input(paths.map(path => call(path, 1))), filters))).toEqual(shown);
  });
});

describe("value columns", () => {
  const six = (extra: OccurrencePropChip[] = []) => Array.from({ length: 6 }, (_, i) => call(`src/F${i}.tsx`, 1, [lit("size", i < 4 ? "large" : "small"), lit("tone", "red"), ref("label", "t"), lit("className", "x"), ...extra]));

  it.each<[string, OccurrenceRow[], UsagePick[], number, string[]]>([
    ["a prop needs a written value", six(), [], 1000, ["size", "tone"]],
    ["none at 5 uses or fewer", six().slice(0, 5), [], 1000, []],
    ["at most three, most set first", six().map((c, i) => ({ ...c, props: [...c.props, ...(i < 3 ? [lit("a", "1")] : []), lit("b", "1")] })), [], 1000, ["b", "size", "tone"]],
    ["orders props set on the same number of calls by name", Array.from({ length: 6 }, (_, i) => call(`src/F${i}.tsx`, 1, [lit("b", "1"), lit("a", "1")])), [], 1000, ["a", "b"]],
    ["a prop filtered to one value loses its column", six(), [pick("size", "value", "large")], 1000, ["tone"]],
    ["a prop filtered to two values keeps it", six(), [pick("size", "value", "large"), pick("size", "value", "small")], 1000, ["size", "tone"]],
    ["columns stop at the first that doesn't fit", six([lit("z", "1")]), [], 120, ["size"]],
    ["no room, no columns", six(), [], 0, []],
    ["a cell's +N widens its column", [call("src/F0.tsx", 1, [lit("size", "large"), lit("tone", "red")]), call("src/F0.tsx", 2, [lit("size", "small"), lit("tone", "red")]), ...Array.from({ length: 4 }, (_, i) => call(`src/F${i + 1}.tsx`, 1, [lit("size", "large"), lit("tone", "red")]))], [], 140, ["size"]],
  ])("%s", (_title, given, picks, room, shown) => {
    expect(columnsFor(input(given), picks, room)).toEqual(shown);
  });

  it.each<[string, OccurrenceRow[], UsagePick[], string[]]>([
    ["first, ahead of the props set more often", six(), [pick("tone", "default")], ["tone", "size"]],
    ["at 5 uses or fewer", six().slice(0, 5), [pick("tone", "default")], ["tone"]],
    ["with no written value", six().map(c => ({ ...c, props: c.props.filter(chip => chip.name !== "tone") })), [pick("tone", "default")], ["tone", "size"]],
    ["but not with a written value picked too, where it keeps its place", six(), [pick("tone", "default"), pick("tone", "value", "blue")], ["size", "tone"]],
  ])("a prop filtered to its default keeps a column: %s", (_title, given, picks, shown) => {
    expect(columnsFor(input(given, [prop("size", { status: "used" }), withLiteral("tone", "red")]), picks)).toEqual(shown);
  });

  it.each<[number, string[]]>([[100, []], [200, ["as"]]])("widens a column to the default's value its files show: at %ipx, %j", (room, shown) => {
    const calls = Array.from({ length: 6 }, (_, i) => call(`src/F${i}.tsx`, 1, i < 2 ? [lit("as", "x")] : []));
    expect(columnsFor(input(calls, [withLiteral("as", "a-very-long-default")]), [], room)).toEqual(shown);
  });

  it("gives no column to a name a component with complete declared props doesn't declare", () => {
    const calls = Array.from({ length: 6 }, (_, i) => call(`src/F${i}.tsx`, 1, [lit("size", "large"), lit("gap-3", "true")]));
    expect(columnsFor(input(calls, [prop("size", { status: "used" }), prop("gap-3", { status: "undeclared" })]))).toEqual(["size"]);
  });

  it("a file's cell lists its values most used first, with the rest as +N", () => {
    const v = viewWith(input([call("src/A.tsx", 1, [lit("size", "small")]), call("src/A.tsx", 2, [lit("size", "large")]), call("src/A.tsx", 3, [lit("size", "large")]), call("src/A.tsx", 4)]), {}, ["size"]);
    const cell = v.sections[0]?.files[0]?.cells.size;
    expect([cell?.values.map(x => [x.text, x.count]), cell?.more]).toEqual([[["large", 2], ["small", 1], ["–", 1]], 2]);
  });

  it("a file's cell reads an empty string and an expression by name, with a variable read as an expression", () => {
    const v = viewWith(input([call("src/A.tsx", 1, [lit("label", "")]), call("src/A.tsx", 2, [ref("label", "t")]), call("src/A.tsx", 3, [dyn("label")]), call("src/A.tsx", 4, [lit("label", "Pay")])]), {}, ["label"]);
    expect(v.sections[0]?.files[0]?.cells.label?.values.map(x => [x.text, x.count, x.label])).toEqual([["{…}", 2, "Expression"], ['""', 1, '"" (Empty string)'], ["Pay", 1, "Pay"]]);
  });

  it.each<[string, UsageInput, unknown]>([
    [
      "on the default's row, apart from a written default, then Unknown",
      input([call("src/A.tsx", 1, [lit("as", "span")]), call("src/A.tsx", 2), call("src/A.tsx", 3), spreads("src/A.tsx", 4), call("src/A.tsx", 5, [lit("as", "div")])], [withLiteral("as", "div")]),
      [["default", "div", "div (default)", 2], ["value", "span", "span", 1], ["value", "div", "div", 1], ["unseen", "Unknown", "Unknown", 1]],
    ],
    [
      "on Unknown, then Not set, after the values whatever their uses",
      input([call("src/A.tsx", 1, [lit("as", "a")]), call("src/A.tsx", 2), call("src/A.tsx", 3), spreads("src/A.tsx", 4)]),
      [["value", "a", "a", 1], ["unseen", "Unknown", "Unknown", 1], ["unset", "–", "Not set", 2]],
    ],
  ])("a file's cell counts the uses that leave the prop out as the column does: %s", (_title, given, rows) => {
    expect(viewWith(given, {}, ["as"]).sections[0]?.files[0]?.cells.as?.values.map(x => [x.kind, x.text, x.label, x.count])).toEqual(rows);
  });

  it("a file's cell is titled with each row's label and its uses", () => {
    const v = viewWith(input([call("src/A.tsx", 1, [lit("label", "Pay")]), call("src/A.tsx", 2, [lit("label", "Pay")]), call("src/A.tsx", 3, [lit("label", "")]), call("src/A.tsx", 4, [dyn("label")]), call("src/A.tsx", 5)]), {}, ["label"]);
    const cell = v.sections[0]?.files[0]?.cells.label;
    expect(cell && cellTitle(cell)).toBe('Pay: 2 uses\n"" (Empty string): 1 use\nExpression: 1 use\nNot set: 1 use');
  });

  it.each<[string, UsagePick[], boolean[]]>([
    ["marks no value without a filter", [], [false]],
    ["marks a value the filters pick", [pick("size", "value", "large"), pick("size", "value", "small")], [true]],
  ])("a file's cell %s", (_title, picks, picked) => {
    const v = viewWith(input([call("src/A.tsx", 1, [lit("size", "large")])]), { picks }, ["size"]);
    expect(v.sections[0]?.files[0]?.cells.size?.values.map(x => x.picked)).toEqual(picked);
  });

  it.each<[string, OccurrenceRow[], string[], string]>([
    ["a written value", [call("src/A.tsx", 1, [lit("size", "large")])], ["size"], 'size="large"'],
    ["a written true as the bare name", [call("src/A.tsx", 1, [lit("isFullWidth", "true")])], ["isFullWidth"], "isFullWidth"],
    ["a written false in braces", [call("src/A.tsx", 1, [lit("disabled", "false")])], ["disabled"], "disabled={false}"],
    ["an empty string in quotes", [call("src/A.tsx", 1, [lit("alt", "")])], ["alt"], 'alt=""'],
    ["the most used value", [call("src/A.tsx", 1, [lit("size", "small")]), call("src/A.tsx", 2, [lit("size", "large")]), call("src/A.tsx", 3, [lit("size", "large")])], ["size"], 'size="large"'],
    ["nothing for a most used expression", [call("src/A.tsx", 1, [dyn("label")])], ["label"], ""],
    ["nothing for a most used variable", [call("src/A.tsx", 1, [ref("label", "t")])], ["label"], ""],
    ["nothing for a prop the file doesn't set", [call("src/A.tsx", 1)], ["size"], ""],
    ["each prop in the order given, joined by spaces", [call("src/A.tsx", 1, [lit("tone", "red"), lit("size", "large")])], ["size", "tone"], 'size="large" tone="red"'],
  ])("a file's JSX line shows %s", (_title, given, lineProps, jsx) => {
    const v = usageView(usageIndex(input(given)), { find: "", area: null, picks: [], sort: DEFAULT_USAGE_SORT }, [], lineProps);
    expect(v.sections[0]?.files[0]?.jsx).toBe(jsx);
  });

  const written = [call("src/A.tsx", 1, [lit("size", "large")]), call("src/A.tsx", 2, [ref("size", "tone")]), call("src/A.tsx", 3, [dyn("size")]), call("src/A.tsx", 4, [lit("size", "")]), call("src/A.tsx", 5)];
  it("a call line's cell shows its value as written, an expression marked, and no text where the call doesn't set it", () => {
    const v = viewWith(input(written), {}, ["size"]);
    expect(v.sections[0]?.files[0]?.lines.map(l => l.cells.size)).toEqual([
      { text: "large", expression: false, picked: false },
      { text: "{tone}", expression: false, picked: false },
      { text: "{…}", expression: true, picked: false },
      { text: '""', expression: false, picked: false },
      { text: null, left: "Not set", picked: false },
    ]);
  });

  it("a call line's cell names the row a call that leaves the prop out counts on, with the default's value", () => {
    const v = viewWith(input([call("src/A.tsx", 1, [lit("as", "span")]), call("src/A.tsx", 2), spreads("src/A.tsx", 3), call("src/A.tsx", 4, [lit("as", "div")])], [withLiteral("as", "div")]), {}, ["as"]);
    expect(v.sections[0]?.files[0]?.lines.map(l => (l.cells.as?.text === null ? [l.cells.as.left, l.cells.as.value ?? null] : l.cells.as?.text))).toEqual(["span", ["div (default)", "div"], ["Unknown", null], "div"]);
  });

  it("a one-line file's call line has no cells, with two rows at that one place", () => {
    const v = viewWith(input([call("src/A.tsx", 6, [lit("size", "large")], owned("form")), call("src/A.tsx", 6, [lit("size", "large")], owned("dialog"))]), {}, ["size"]);
    expect(v.sections[0]?.files[0]?.lines.map(l => [l.rows, l.cells])).toEqual([[2, {}]]);
  });

  it("a call line's cell marks a variable a {…} filter picks", () => {
    const v = viewWith(input(written), { picks: [pick("size", "dynamic"), pick("size", "unset")] }, ["size"]);
    expect(v.sections[0]?.files[0]?.lines.map(l => l.cells.size?.picked ?? null)).toEqual([true, true, true]);
  });
});

describe("copy list", () => {
  it("lists each call site's line once, headed by the component, the counts and the filters", () => {
    const v = viewWith(input([call("src/Pay.tsx", 6, [], owned("form")), call("src/Pay.tsx", 6, [], owned("dialog")), call("src/Pay.tsx", 9)]), { picks: [pick("size", "unset")] });
    expect(copyListText({ sections: v.sections, displayName: "Button", repoId: "shop", deprecated: false, migrationStatus: { status: "active" }, byPackage: false, folderKey: null, filters: filterText([pick("size", "unset")], null, ""), href: "https://scout.test/x", urlFor: (path, line) => `https://git.test/${path}#L${line}` }))
      .toBe("Button in shop: 3 uses in 1 file\nFilters: size = Not set\n\n- src/Pay.tsx:6, 9 https://git.test/src/Pay.tsx#L6\n\nView in Scout: https://scout.test/x");
  });

  const name = (i: number) => `F${String(i).padStart(2, "0")}.tsx`;
  const filesIn = (dir: string, count: number) => Array.from({ length: count }, (_, i) => call(`${dir}${name(i)}`, 1));
  const listed = (dir: string, count: number) => Array.from({ length: count }, (_, i) => `- ${dir}${name(i)}:1`);
  const copy = (v: UsageView, extra: Partial<CopyListInput> = {}) =>
    copyListText({ sections: v.sections, displayName: "Button", repoId: "shop", deprecated: false, migrationStatus: { status: "active" }, byPackage: false, folderKey: null, filters: "", href: "https://scout.test/x", urlFor: () => null, ...extra });

  it("lists a grouped view folder by folder, most calls first, each headed by its full path", () => {
    const v = viewWith(input([...filesIn("apps/web/checkout/", 12), ...filesIn("apps/web/", 13)]));
    expect(copy(v)).toBe(["Button in shop: 25 uses in 25 files", "", "apps/web (13 files)", ...listed("apps/web/", 13), "", "apps/web/checkout (12 files)", ...listed("apps/web/checkout/", 12), "", "View in Scout: https://scout.test/x"].join("\n"));
  });

  it("names the folder in the header of a folder's own copy, without a heading line", () => {
    const v = viewWith(input([...filesIn("", 13), ...filesIn("src/", 12)]));
    expect(copy(v, { sections: v.sections.slice(0, 1), folderKey: "." })).toBe(["Button in shop, folder (repo root): 13 uses in 13 files", "", ...listed("", 13), "", "View in Scout: https://scout.test/x"].join("\n"));
  });

  it.each<[string, CopyListInput["migrationStatus"], boolean, string]>([
    ["superseded by an export", { status: "superseded", by: { packageName: "@example/ui", exportName: "Button" } }, false, "Deprecated. Migrate to @example/ui/Button."],
    ["superseded by a package", { status: "superseded", by: { packageName: "@example/ui" } }, false, "Deprecated. Migrate to @example/ui."],
    ["retired", { status: "retired", reason: "Use a link instead" }, false, "Retired: Use a link instead"],
    ["deprecated", { status: "active" }, true, "Deprecated."],
  ])("says under the header when the component is %s", (_title, migrationStatus, deprecated, line) => {
    expect(copy(viewWith(input([call("src/Pay.tsx", 6)])), { migrationStatus, deprecated })).toBe(`Button in shop: 1 use in 1 file\n${line}\n\n- src/Pay.tsx:6\n\nView in Scout: https://scout.test/x`);
  });

  it.each<[UsagePick[], string | null, string, string]>([
    [[pick("size", "value", "large"), pick("size", "value", "small")], null, "", "size = large or small"],
    [[pick("size", "value", "large"), pick("size", "dynamic"), pick("size", "unset")], null, "", "size = large, Expression or Not set"],
    [[], "src/a", "", "folder src/a"],
    [[], null, " Pay ", "search “pay”"],
    [[pick("size", "value", "large")], "src/a", "", "size = large; folder src/a"],
    [[{ ...pick("size", "default", "md"), literal: true }, pick("size", "unseen")], null, "", "size = md (default) or Unknown"],
    [[pick("icon", "default", "defaultIcon")], null, "", "icon = {defaultIcon} (default)"],
    [[pick("className", "value", "w-full"), pick("className", "value", "flex")], null, "", "className has w-full or flex"],
    [[pick("className", "value", "w-full"), pick("className", "unset")], null, "", "className = w-full or Not set"],
  ])("filterText(%j, %j, %j) is %s", (picks, area, find, text) => {
    expect(filterText(picks, area, find)).toBe(text);
  });

  it("reads a non-literal default aloud as the variable it names", () => {
    expect(filterText([pick("size", "value", "large"), pick("size", "default", "defaultSize")], null, "", valueSpeech)).toBe("size = large or defaultSize (default)");
  });

  it("groups the picks by prop in the order first picked, each value once", () => {
    expect(pickGroups([pick("size", "value", "large"), pick("variant", "dynamic"), pick("size", "unset"), pick("size", "value", "large")])).toEqual([
      { prop: "size", picks: [pick("size", "value", "large"), pick("size", "unset")] },
      { prop: "variant", picks: [pick("variant", "dynamic")] },
    ]);
  });
});
