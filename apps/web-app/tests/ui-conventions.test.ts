import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

// Keeps the dashboard's look consistent by holding pages to the shared
// components in src/components/ui and the type scale in globals.css.

const SRC = new URL("../src/", import.meta.url).pathname;

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return sourceFiles(path);
    return entry.name.endsWith(".tsx") ? [relative(SRC, path)] : [];
  });
}

const files = sourceFiles(SRC).map((path) => ({ path, text: readFileSync(join(SRC, path), "utf8") }));
const outsideUi = files.filter((f) => !f.path.startsWith("components/ui/"));

/**
 * Holds each file outside components/ui to the number of matches `allowed`
 * gives it, or none. The counts can only go down: when you remove a match,
 * lower the file's number, and delete its line once it reaches 0.
 */
function expectCounts(pattern: RegExp, { list, allowed, found, use }: { list: string; allowed: Record<string, number>; found: string; use: string }) {
  const counts = new Map(outsideUi.map((f) => [f.path, f.text.match(pattern)?.length ?? 0]));
  for (const [path, n] of counts) {
    expect(n, `${path} has ${n} ${found}; ${use} instead`).toBeLessThanOrEqual(allowed[path] ?? 0);
  }
  for (const [path, n] of Object.entries(allowed)) {
    expect(counts.get(path) ?? 0, `${path} now has fewer ${found}; lower its count in ${list}`).toBe(n);
  }
}

/**
 * Most are intentionally custom (tree rows, a row link stretched over a table
 * row); the rest are waiting to move onto Button, SearchInput or another
 * shared component.
 */
const RAW_BUTTONS: Record<string, number> = {
  "app/login/device/submit-button.tsx": 1,
  "components/component-detail/usage/file-table.tsx": 2,
  "components/component-detail/usage/usage-column.tsx": 4,
  "components/component-detail/usage/usage-tab.tsx": 2,
  "components/component-detail/usage/usage-toolbar.tsx": 2,
  "components/dashboards/cohort-trend-chart.tsx": 1,
  "components/faceted-filter-bar.tsx": 4,
  "components/governance/governance-manager.tsx": 1,
  "components/governance/migration-table.tsx": 2,
  "components/grouped-search.tsx": 3,
  "components/repos/component-details-panel.tsx": 1,
  "components/repos/components-table.tsx": 1,
  "components/repos/filter-bar.tsx": 2,
  "components/status-filter-chip.tsx": 1,
  "components/tags/quick-tag.tsx": 1,
  "components/tags/tags-panel.tsx": 1,
};

/** Hidden inputs draw nothing, so they aren't counted. */
const RAW_FIELDS: Record<string, number> = {
  "components/component-detail/usage/usage-column.tsx": 1,
  "components/component-detail/usage/usage-toolbar.tsx": 1,
  "components/governance/governance-manager.tsx": 1,
  "components/grouped-search.tsx": 2,
  "components/settings/destination-dialog.tsx": 1,
  "components/tags/tag-manager.tsx": 1,
};

const RAW_TABLES: Record<string, number> = {
  "components/component-detail/usage/file-table.tsx": 1,
  "components/governance/migration-table.tsx": 1,
  "components/tags/tags-panel.tsx": 1,
};

const BASE_UI_IMPORTS: Record<string, number> = {
  "components/governance/governance-manager.tsx": 1,
  "components/nav/global-search.tsx": 1,
  "components/tags/tag-manager.tsx": 2,
};

/** Every corner class except `rounded-full` (dots, pills and bars) and `rounded-none`. */
const CORNERS: Record<string, number> = {
  "app/charts/loading.tsx": 2,
  "app/components/[componentId]/loading.tsx": 2,
  "app/login/device/page.tsx": 2,
  "app/login/device/submit-button.tsx": 1,
  "app/migrations/loading.tsx": 2,
  "app/packages/loading.tsx": 2,
  "app/repos/[repoId]/scans/page.tsx": 3,
  "app/repos/loading.tsx": 2,
  "components/collapsible-notice.tsx": 2,
  "components/component-detail/usage/file-table.tsx": 5,
  "components/component-detail/usage/usage-column.tsx": 4,
  "components/component-detail/usage/usage-tab.tsx": 1,
  "components/component-detail/usage/usage-toolbar.tsx": 6,
  "components/dashboards/left-out-series-notice.tsx": 1,
  "components/faceted-filter-bar.tsx": 3,
  "components/governance/governance-manager.tsx": 7,
  "components/governance/migration-table.tsx": 4,
  "components/grouped-search.tsx": 4,
  "components/nav/global-search.tsx": 3,
  "components/nav/skip-link.tsx": 1,
  "components/nav/top-tabs.tsx": 2,
  "components/read-model-state.tsx": 2,
  "components/repos/component-details-panel.tsx": 5,
  "components/repos/component-story.tsx": 5,
  "components/repos/filter-bar.tsx": 3,
  "components/repos/repo-detail-header.tsx": 1,
  "components/repos/repo-settings.tsx": 1,
  "components/repos/scan-findings.tsx": 1,
  "components/repos/scan-gaps.tsx": 1,
  "components/repos/scan-switcher.tsx": 3,
  "components/settings/connection-fields.tsx": 1,
  "components/settings/history-dialog.tsx": 1,
  "components/status-filter-chip.tsx": 1,
  "components/tags/tag-chip.tsx": 2,
  "components/tags/tag-manager.tsx": 1,
  "components/tags/tags-panel.tsx": 1,
};

const SPEEDS: Record<string, number> = {
  "components/collapsible-notice.tsx": 2,
  "components/component-detail/usage/file-table.tsx": 16,
  "components/component-detail/usage/usage-column.tsx": 10,
  "components/component-detail/usage/usage-toolbar.tsx": 6,
  "components/governance/migration-table.tsx": 6,
  "components/repos/scan-gaps.tsx": 2,
  "components/tags/tag-manager.tsx": 2,
  "components/tags/tags-panel.tsx": 4,
};

describe("UI conventions", () => {
  it("adds no raw <button> outside components/ui", () => {
    expectCounts(/<button\b/g, {
      list: "RAW_BUTTONS",
      allowed: RAW_BUTTONS,
      found: "raw <button>s",
      use: "use Button (or another component in components/ui)",
    });
  });

  it("adds no raw <input>, <select> or <textarea> outside components/ui", () => {
    expectCounts(/<(?:input|select|textarea)\b(?![^>]*type="hidden")/g, {
      list: "RAW_FIELDS",
      allowed: RAW_FIELDS,
      found: "raw fields",
      use: "use Input, SearchInput, Select, Checkbox or Switcher from components/ui",
    });
  });

  it("adds no raw <table> outside components/ui", () => {
    expectCounts(/<table\b/g, {
      list: "RAW_TABLES",
      allowed: RAW_TABLES,
      found: "raw <table>s",
      use: "use Table from components/ui/table",
    });
  });

  it("imports Base UI only in components/ui", () => {
    expectCounts(/["']@base-ui\/react\b/g, {
      list: "BASE_UI_IMPORTS",
      allowed: BASE_UI_IMPORTS,
      found: "direct @base-ui/react imports",
      use: "use the component in components/ui that wraps it",
    });
  });

  it("adds no corner classes outside components/ui", () => {
    expectCounts(/(?<![\w-])rounded(?!-(?:full|none)\b)(?![\w])/g, {
      list: "CORNERS",
      allowed: CORNERS,
      found: "corner classes",
      use: "use a component in components/ui or the panel class, which bring their own corners,",
    });
  });

  it("sets no transition speed or curve outside components/ui", () => {
    expectCounts(/(?<![\w-])(?:duration|ease)-(?=[\w[(])/g, {
      list: "SPEEDS",
      allowed: SPEEDS,
      found: "duration-* or ease-* classes",
      use: "use a bare transition-* class, which has the shared speed and curve,",
    });
  });

  it("sets no text below 12px through an arbitrary Tailwind size", () => {
    const tooSmall = files.flatMap((f) =>
      [...f.text.matchAll(/\btext-\[(\d+(?:\.\d+)?)(px|rem)\]/g)]
        .filter(([, n, unit]) => (unit === "px" ? Number(n) : Number(n) * 16) < 12)
        .map(([match]) => `${f.path}: ${match}`),
    );
    expect(tooSmall, "use text-xs (13px), the smallest size in the type scale").toEqual([]);
  });

  it("draws the separator dot with SeparatorDot rather than a local copy", () => {
    const copies = outsideUi.filter((f) => /<span aria-hidden className="[^"]*">·<\/span>/.test(f.text)).map((f) => f.path);
    expect(copies, "import SeparatorDot from components/ui/separator-dot").toEqual([]);
  });

  it("starts each page under app/ with PageHeader rather than its own <h1>", () => {
    // The login screens set their own wordmark heading.
    const exempt = (path: string) => path.startsWith("app/login/");
    const ownH1 = files
      .filter((f) => f.path.startsWith("app/") && !exempt(f.path) && /<h1\b/.test(f.text))
      .map((f) => f.path);
    expect(ownH1, "use PageHeader from components/ui/page-header").toEqual([]);
  });
});
