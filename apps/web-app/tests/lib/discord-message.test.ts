import { describe, expect, it } from "vitest";
import { discordMessage } from "@/lib/discord-message";
import type { DeprecatedRise } from "@/lib/new-deprecated-uses";

const DASHBOARD = "https://scout.acme.example";
const REMOTE = "git@github.com:acme/web.git";
type Options = { repoId?: string; dashboardUrl?: string | null; gitRemote?: string | null; files?: Record<string, string[]> };

function rise(displayName: string, over: Partial<DeprecatedRise> = {}): DeprecatedRise {
  return {
    recordId: displayName, displayName, packageName: "@acme/ui", uses: 2, rise: 2, topComponentId: displayName,
    status: { status: "retired", reason: "Unused" }, ...over,
  };
}

/** The title of the message for `migrations` and each block of its description, which blank lines separate. */
function message(migrations: DeprecatedRise[], { repoId = "acme/web", dashboardUrl = null, gitRemote = null, files = {} }: Options = {}) {
  const uses = { repoId, gitRemote, scanId: "after", commit: "b".repeat(40), baselineScanId: "before", baselineCommit: "a".repeat(40), migrations };
  const [embed] = discordMessage({ message: "new-deprecated-uses", uses, files: new Map(Object.entries(files)) }, dashboardUrl).embeds;
  const { title, description } = embed ?? expect.unreachable("The message has no embed");
  return { title, description, blocks: description.split("\n\n") };
}

const numbered = (count: number) => Array.from({ length: count }, (_, index) => rise(`Legacy${index}`));
const paths = (count: number, name = "Page") => Array.from({ length: count }, (_, index) => `src/pages/${name}${index}.tsx`);

describe("the Discord message for new deprecated uses", () => {
  it.each([
    [10, 10, /^\*\*Legacy9\*\*/],
    [11, 11, /^1 more migration$/],
    [13, 11, /^3 more migrations$/],
  ])("lists at most ten of %i migrations and counts the rest", (count, blocks, last) => {
    const { blocks: shown } = message(numbered(count));
    expect(shown).toHaveLength(blocks);
    expect(shown.at(-1)).toMatch(last);
  });

  it("shows names, reasons and repos as they're written, without Markdown, mentions, emoji or links of their own", () => {
    const { title, blocks } = message([rise("unstable_*Button*", { status: { status: "retired", reason: "Ask <@1> or @everyone :tada:\n# see [docs](https://acme.example) `now` ~~or~~ ||later|| \\" } })], {
      repoId: "acme/my_web_app",
    });
    expect(title).toBe("New deprecated uses in acme/my\\_web\\_app");
    expect(blocks).toEqual([
      "**unstable\\_\\*Button\\***: Retired\\: Ask \\<\\@1\\> or \\@everyone \\:tada\\: \\# see \\[docs\\](https\\://acme.example) \\`now\\` \\~\\~or\\~\\~ \\|\\|later\\|\\| \\\\\n2 uses (+2)",
    ]);
  });

  const blob = `https://github.com/acme/web/blob/${"b".repeat(40)}/app`;
  it.each([
    ["linked, with no backslashes and a URL that can't end the link early", REMOTE, `[[id].tsx](${blob}/%28shop%29/%5Bid%5D.tsx), [_layout.tsx](${blob}/_layout.tsx)`],
    ["as plain text when the repo has no remote", null, "\\[id\\].tsx, \\_layout.tsx"],
  ])("shows each file's name %s", (_name, gitRemote, expected) => {
    const { blocks } = message([rise("LegacyButton")], { gitRemote, files: { LegacyButton: ["app/(shop)/[id].tsx", "app/_layout.tsx"] } });
    expect(blocks[0]?.split("\n")[2]).toBe(expected);
  });

  it.each([
    [10, DASHBOARD, "Page0.tsx, Page1.tsx, Page2.tsx, Page3.tsx, Page4.tsx, Page5.tsx, Page6.tsx, Page7.tsx, Page8.tsx, Page9.tsx"],
    [11, DASHBOARD, `[11 files](${DASHBOARD}/repos/acme%2Fweb/components/Legacy0)`],
    [11, null, "11 files"],
  ])("names %i files with new uses, or counts them, with dashboard URL %s", (count, dashboardUrl, expected) => {
    const { blocks } = message(numbered(1), { dashboardUrl, files: { Legacy0: paths(count) } });
    expect(blocks[0]?.split("\n")[2]).toBe(expected);
  });

  it("counts the files of the migrations whose file names don't fit in Discord's 4,096 characters, and keeps every migration", () => {
    const migrations = numbered(10);
    const files = Object.fromEntries(migrations.map(({ recordId }) => [recordId, paths(10)]));
    const { description, blocks } = message(migrations, { dashboardUrl: DASHBOARD, gitRemote: REMOTE, files });
    expect(description.length).toBeLessThanOrEqual(4096);
    const lines = blocks.slice(0, 10).map((block) => block.split("\n")[2]);
    const named = lines.filter((line) => line?.includes("[Page9.tsx](")).length;
    expect(named).toBeGreaterThan(0);
    expect(lines.slice(named)).toEqual(migrations.slice(named).map(({ topComponentId }) => `[10 files](${DASHBOARD}/repos/acme%2Fweb/components/${topComponentId})`));
  });

  it("stays within Discord's 256 and 4,096 characters however long the names, reasons and repo are", () => {
    const long = "*".repeat(300);
    const migrations = Array.from({ length: 11 }, (_, index) =>
      rise(`${index}${long}`, { uses: 1_000_000, rise: 1_000_000, status: { status: "retired", reason: long } }));
    const files = Object.fromEntries(migrations.map(({ recordId }) => [recordId, paths(10, long)]));
    const repoId = `acme/${"web_".repeat(60)}`;
    const { title, description, blocks } = message(migrations, { repoId, dashboardUrl: DASHBOARD, gitRemote: `git@github.com:${repoId}.git`, files });
    expect(title.length).toBeLessThanOrEqual(256);
    expect(description.length).toBeLessThanOrEqual(4096);
    expect(blocks).toHaveLength(11);
    expect(blocks[0]).toMatch(/^\*\*0(\\\*){29}…\*\*: Retired\\: (\\\*)+…\n1,000,000 uses \(\+1,000,000\)/);
    expect(blocks.slice(0, 10).every((block) => block.endsWith("10 files"))).toBe(true);
  });
});
