import { describe, expect, it } from "vitest";
import type { FinishedMigration } from "@/lib/finished-migrations";
import type { DeprecatedRise, NewDeprecatedUses } from "@/lib/new-deprecated-uses";
import { finishedMigrationsMessage, newDeprecatedUsesMessage } from "@/lib/slack-message";

const DASHBOARD = "https://scout.acme.example";
const REMOTE = "git@github.com:acme/web.git";

type Block = { type: string; text?: { text: string }; title?: { text: string }; rows?: unknown[][]; elements?: { text: string }[]; child_blocks?: Block[] };
type Options = { repoId?: string; dashboardUrl?: string | null; gitRemote?: string | null; files?: Record<string, string[]> };

function rise(displayName: string, over: Partial<DeprecatedRise> = {}): DeprecatedRise {
  return {
    recordId: displayName, displayName, packageName: "@acme/ui", uses: 2, rise: 2, topComponentId: displayName,
    status: { status: "retired", reason: "Unused" }, ...over,
  };
}

function message(migrations: DeprecatedRise[], { repoId = "acme/web", dashboardUrl = DASHBOARD, gitRemote = null, files = {} }: Options = {}) {
  const event: NewDeprecatedUses = { repoId, gitRemote, scanId: "after", commit: "b", baselineScanId: "before", baselineCommit: "a", migrations };
  const { text, blocks }: { text: string; blocks: Block[] } = newDeprecatedUsesMessage(event, new Map(Object.entries(files)), dashboardUrl);
  const [heading, table] = blocks;
  const container = blocks.find(({ type }) => type === "container");
  return {
    text, heading: heading?.text?.text, rows: table?.rows?.slice(1) ?? [], context: blocks.find(({ type }) => type === "context")?.elements?.[0]?.text,
    blocks: blocks.length, filesTitle: container?.title?.text, fileRows: container?.child_blocks?.[0]?.rows?.slice(1) ?? [],
  };
}

/** A rich text cell's text, with each link written `[text](url)`. */
function cellText(cell: unknown): string {
  const [section] = (cell as { elements: { elements: { text: string; url?: string }[] }[] }).elements;
  return (section?.elements ?? []).map(({ text, url }) => (url ? `[${text}](${url})` : text)).join("");
}

/** The number of characters in the `text` of every cell in the message's tables. */
function tableText(value: unknown): number {
  if (typeof value !== "object" || value === null) return 0;
  return Object.entries(value).reduce((sum, [key, item]) => sum + (key === "text" && typeof item === "string" ? [...item].length : tableText(item)), 0);
}

const numbered = (count: number) => Array.from({ length: count }, (_, index) => rise(`Legacy${index}`));

describe("the Slack message for new deprecated uses", () => {
  it.each([
    [10, undefined],
    [11, "1 more migration"],
    [13, "3 more migrations"],
  ])("lists at most ten of %i migrations and counts the rest", (count, more) => {
    const { rows, context } = message(numbered(count), { dashboardUrl: null });
    expect(rows).toHaveLength(10);
    expect(context).toBe(more);
  });

  it("puts the count of migrations left out before the link", () => {
    expect(message(numbered(11)).context).toMatch(/^1 more migration · <https:.*\|View changes>$/);
  });

  it("has no context line with nothing left out and no dashboard URL", () => {
    expect(message(numbered(1), { dashboardUrl: null }).blocks).toBe(2);
  });

  const tenFiles = Array.from({ length: 10 }, (_, index) => `[Page${index}.tsx](https://github.com/acme/web/blob/b/src/pages/Page${index}.tsx)`).join("\n");
  it.each([
    [10, DASHBOARD, tenFiles],
    [11, DASHBOARD, `[11 files](${DASHBOARD}/repos/acme%2Fweb/components/legacy-0-next)`],
    [11, null, "11 files"],
  ])("names %i files with new uses, or counts them, linked to the component whose uses rose most, with dashboard URL %s", (count, dashboardUrl, expected) => {
    const files = { Legacy0: Array.from({ length: count }, (_, index) => `src/pages/Page${index}.tsx`) };
    const { fileRows } = message([rise("Legacy0", { topComponentId: "legacy-0-next" })], { dashboardUrl, gitRemote: REMOTE, files });
    expect(cellText(fileRows[0]?.[1])).toBe(expected);
  });

  it.each([
    [REMOTE, "[One.tsx](https://github.com/acme/web/blob/b/src/a/One.tsx)\n[Two.tsx](https://github.com/acme/web/blob/b/src/b/Two.tsx)", "<https://github.com/acme/web/compare/a...b|View commits>"],
    [null, "One.tsx\nTwo.tsx", expect.stringMatching(/\|View changes>$/)],
  ])("links each file and the commits when the repo's remote is %s", (gitRemote, names, last) => {
    const { fileRows, context } = message(numbered(1), { gitRemote, files: { Legacy0: ["src/a/One.tsx", "src/b/Two.tsx"] } });
    expect(cellText(fileRows[0]?.[1])).toBe(names);
    expect(context?.split(" · ").at(-1)).toEqual(last);
  });

  it("lists only the migrations with files and counts a file two of them share once", () => {
    const { filesTitle, fileRows } = message(numbered(3), { files: { Legacy0: ["src/App.tsx"], Legacy1: [], Legacy2: ["src/App.tsx", "src/Menu.tsx"] } });
    expect(filesTitle).toBe("2 files with new uses");
    expect(fileRows.map(([name]) => cellText(name))).toEqual(["Legacy0", "Legacy2"]);
  });

  it("lists ten migrations with their files and cuts names, so a message stays within Slack's 10,000 characters across tables", () => {
    const long = "x".repeat(200);
    const migrations = Array.from({ length: 11 }, (_, index) =>
      rise(`${index}${long}`, { uses: 1_000_000, rise: 1_000_000, status: { status: "retired", reason: long } }));
    const files = Object.fromEntries(migrations.map(({ recordId }) => [recordId, Array.from({ length: 10 }, (_, index) => `src/${index}${long}.tsx`)]));
    const event: NewDeprecatedUses = { repoId: "acme/web", gitRemote: REMOTE, scanId: "after", commit: "b", baselineScanId: "before", baselineCommit: "a", migrations };
    const blocks: Block[] = newDeprecatedUsesMessage(event, new Map(Object.entries(files)), DASHBOARD).blocks;
    const tables = [blocks[1], blocks.find(({ type }) => type === "container")?.child_blocks?.[0]];
    expect(tables.map(table => table?.rows?.length)).toEqual([11, 11]);
    expect(tableText(tables)).toBeLessThan(10_000);
  });

  it.each([
    [1, "Legacy0 +2"],
    [2, "Legacy0 +2 and Legacy1 +2"],
    [3, "Legacy0 +2, Legacy1 +2 and Legacy2 +2"],
  ])("names %i components in the notification text", (count, names) => {
    expect(message(numbered(count)).text).toBe(`New deprecated uses in acme/web: ${names}`);
  });

  it("escapes markup in mrkdwn text and leaves it as it is in table cells", () => {
    const { text, heading, rows, context } = message([rise("A<B>", { status: { status: "retired", reason: "Use <b> & <i>" } })], {
      repoId: "acme/r&d", gitRemote: "https://github.com/acme/r&d|x",
    });
    expect(text).toBe("New deprecated uses in acme/r&amp;d: A&lt;B&gt; +2");
    expect(heading).toBe("*New deprecated uses in acme/r&amp;d*");
    expect(JSON.stringify(rows[0]?.[0])).toContain('"A<B>"');
    expect(rows[0]?.[2]).toEqual({ type: "raw_text", text: "Retired: Use <b> & <i>" });
    expect(context).toMatch(/ · <https:\/\/github\.com\/acme\/r&amp;d%7Cx\/compare\/a\.\.\.b\|View commits>$/);
  });

  it.each<[string, DeprecatedRise["status"], string]>([
    ["a replacement in the same package", { status: "superseded", by: { packageName: "@acme/ui", exportName: "Button" } }, "Button"],
    ["a whole package", { status: "superseded", by: { packageName: "@acme/next" } }, "@acme/next"],
    ["a reason longer than 200 characters", { status: "retired", reason: "x".repeat(300) }, `Retired: ${"x".repeat(190)}…`],
  ])("says what to use instead for %s", (_name, status, expected) => {
    expect(message([rise("LegacyButton", { status })]).rows[0]?.[2]).toEqual({ type: "raw_text", text: expected });
  });
});

describe("the Slack message for finished migrations", () => {
  it.each([
    [11, "1 more migration"],
    [13, "3 more migrations"],
  ])("lists at most ten of %i migrations and counts the rest", (count, more) => {
    const migrations = Array.from({ length: count }, (_, index): FinishedMigration => ({
      recordId: `legacy-${index}`, displayName: `Legacy${index}`, packageName: "@acme/ui", usesBefore: 1, status: { status: "retired", reason: "Unused" },
    }));
    const event = { repoId: "acme/web", gitRemote: null, scanId: "after", commit: "b", baselineScanId: "before", baselineCommit: "a", migrations };
    const { blocks }: { blocks: Block[] } = finishedMigrationsMessage(event, null);
    expect(blocks[1]?.rows).toHaveLength(11);
    expect(blocks.at(-1)?.elements?.[0]?.text).toBe(more);
  });
});
