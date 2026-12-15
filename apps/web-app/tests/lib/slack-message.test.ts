import { describe, expect, it } from "vitest";
import type { DeprecatedRise, NewDeprecatedUses } from "@/lib/new-deprecated-uses";
import { newDeprecatedUsesMessage } from "@/lib/slack-message";

const DASHBOARD = "https://scout.acme.example";

function rise(displayName: string, over: Partial<DeprecatedRise> = {}): DeprecatedRise {
  return { componentId: displayName, displayName, packageName: "@acme/ui", uses: 2, rise: 2, status: { status: "retired", reason: "Unused" }, ...over };
}

function message(components: DeprecatedRise[], { repoId = "acme/web", dashboardUrl = DASHBOARD as string | null } = {}) {
  const event: NewDeprecatedUses = { repoId, gitRemote: null, scanId: "after", commit: "b", baselineScanId: "before", baselineCommit: "a", components };
  const { text, blocks } = newDeprecatedUsesMessage(event, dashboardUrl);
  const [heading, table, context] = blocks;
  return { text, heading: heading?.text?.text, rows: table?.rows?.slice(1) ?? [], context: context?.elements?.[0]?.text, blocks: blocks.length };
}

const numbered = (count: number) => Array.from({ length: count }, (_, index) => rise(`Legacy${index}`));

describe("the Slack message for new deprecated uses", () => {
  it.each([
    [10, undefined],
    [11, "1 more component"],
    [13, "3 more components"],
  ])("lists at most ten of %i components and counts the rest", (count, more) => {
    const { rows, context } = message(numbered(count), { dashboardUrl: null });
    expect(rows).toHaveLength(10);
    expect(context).toBe(more);
  });

  it("puts the count of components left out before the link", () => {
    expect(message(numbered(11)).context).toMatch(/^1 more component · <https:.*\|View changes>$/);
  });

  it("has no context line with nothing left out and no dashboard URL", () => {
    expect(message(numbered(1), { dashboardUrl: null }).blocks).toBe(2);
  });

  it.each([
    [1, "Legacy0 +2"],
    [2, "Legacy0 +2 and Legacy1 +2"],
    [3, "Legacy0 +2, Legacy1 +2 and Legacy2 +2"],
  ])("names %i components in the notification text", (count, names) => {
    expect(message(numbered(count)).text).toBe(`New deprecated uses in acme/web: ${names}`);
  });

  it("escapes markup in mrkdwn text and leaves it as it is in table cells", () => {
    const { text, heading, rows } = message([rise("A<B>", { status: { status: "retired", reason: "Use <b> & <i>" } })], { repoId: "acme/r&d" });
    expect(text).toBe("New deprecated uses in acme/r&amp;d: A&lt;B&gt; +2");
    expect(heading).toBe("*New deprecated uses in acme/r&amp;d*");
    expect(JSON.stringify(rows[0]?.[0])).toContain('"A<B>"');
    expect(rows[0]?.[3]).toEqual({ type: "raw_text", text: "Retired: Use <b> & <i>" });
  });

  it.each<[string, DeprecatedRise["status"], string]>([
    ["a replacement in the same package", { status: "superseded", by: { packageName: "@acme/ui", exportName: "Button" } }, "Button"],
    ["a whole package", { status: "superseded", by: { packageName: "@acme/next" } }, "@acme/next"],
    ["a reason longer than 200 characters", { status: "retired", reason: "x".repeat(300) }, `Retired: ${"x".repeat(190)}…`],
  ])("says what to use instead for %s", (_name, status, expected) => {
    expect(message([rise("LegacyButton", { status })]).rows[0]?.[3]).toEqual({ type: "raw_text", text: expected });
  });
});
