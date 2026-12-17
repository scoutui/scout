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
 * Files that still render a raw `<button>`, and how many. Most are
 * intentionally custom (canvas nodes, tree rows, a row link stretched over a
 * table row); the rest are waiting to move onto Button, SearchInput or another
 * shared component. The count can only go down: when you remove one, lower the
 * number here, and delete the line once it reaches 0.
 */
const RAW_BUTTONS: Record<string, number> = {
  "app/login/device/submit-button.tsx": 1,
  "components/component-detail/composition/flow-canvas.tsx": 8,
  "components/component-detail/detail-tabs.tsx": 1,
  "components/component-detail/usage/file-table.tsx": 2,
  "components/component-detail/usage/usage-column.tsx": 4,
  "components/component-detail/usage/usage-tab.tsx": 2,
  "components/component-detail/usage/usage-toolbar.tsx": 2,
  "components/dashboards/cohort-share-bar.tsx": 1,
  "components/dashboards/cohort-trend-chart.tsx": 2,
  "components/dashboards/trend-legend-table.tsx": 2,
  "components/faceted-filter-bar.tsx": 4,
  "components/governance/governance-manager.tsx": 1,
  "components/governance/migration-table.tsx": 2,
  "components/grouped-search.tsx": 3,
  "components/nav/top-tabs.tsx": 1,
  "components/repos/component-details-panel.tsx": 1,
  "components/repos/components-table.tsx": 1,
  "components/repos/filter-bar.tsx": 2,
  "components/status-filter-chip.tsx": 1,
  "components/tags/quick-tag.tsx": 1,
  "components/tags/tags-panel.tsx": 1,
};

describe("UI conventions", () => {
  it("adds no raw <button> outside components/ui", () => {
    const counts = Object.fromEntries(
      outsideUi.map((f) => [f.path, (f.text.match(/<button\b/g) ?? []).length] as const).filter(([, n]) => n > 0),
    );
    for (const [path, n] of Object.entries(counts)) {
      expect(n, `${path} renders ${n} raw <button>s; use Button (or another component in components/ui) instead`).toBeLessThanOrEqual(RAW_BUTTONS[path] ?? 0);
    }
    for (const [path, allowed] of Object.entries(RAW_BUTTONS)) {
      expect(counts[path] ?? 0, `${path} now renders fewer raw <button>s; lower its count in RAW_BUTTONS`).toBe(allowed);
    }
  });

  it("sets no text below 12px through an arbitrary Tailwind size", () => {
    const tooSmall = files.flatMap((f) =>
      [...f.text.matchAll(/\btext-\[(\d+(?:\.\d+)?)(px|rem)\]/g)]
        .filter(([, n, unit]) => (unit === "px" ? Number(n) : Number(n) * 16) < 12)
        .map(([match]) => `${f.path}: ${match}`),
    );
    expect(tooSmall, "use text-xs (13px) or text-label (12px), the smallest sizes in the type scale").toEqual([]);
  });

  it("draws the separator dot with SeparatorDot rather than a local copy", () => {
    const copies = outsideUi.filter((f) => /<span aria-hidden className="[^"]*">·<\/span>/.test(f.text)).map((f) => f.path);
    expect(copies, "import SeparatorDot from components/ui/separator-dot").toEqual([]);
  });

  it("starts each page under app/ with PageHeader rather than its own <h1>", () => {
    // The login screens set their own wordmark heading. A saved chart's header
    // holds a description, a progress readout and the chart's menu inside the
    // export context, so it hasn't moved onto PageHeader yet.
    const exempt = (path: string) => path.startsWith("app/login/") || path === "app/charts/[dashboardId]/page.tsx";
    const ownH1 = files
      .filter((f) => f.path.startsWith("app/") && !exempt(f.path) && /<h1\b/.test(f.text))
      .map((f) => f.path);
    expect(ownH1, "use PageHeader from components/ui/page-header").toEqual([]);
  });
});
