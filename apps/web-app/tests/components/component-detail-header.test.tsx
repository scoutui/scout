// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import type { ComponentDetail } from "@scoutui/web-shared";
import { ComponentDetailHeader } from "@/components/component-detail/component-detail-header";

vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: vi.fn() }), usePathname: () => "/x" }));

function makeDetail(overrides?: Partial<ComponentDetail>): ComponentDetail {
  return {
    componentId: "c", repoId: "r", displayName: "Button", packageName: "@example/ui", publicEntry: "dist/button", claimedBy: [],
    scope: "external", kind: "react-component", version: null, deprecated: false, hasDeclaredApi: false, hasRest: false,
    migrationStatus: { status: "active" }, governedByRecordId: null, definedAt: null, props: [], events: [],
    composition: { renders: [], renderedBy: [], isRootCount: 0, isLeafCount: 0 }, occurrences: [],
    summary: { footprint: { callCount: 0, fileCount: 0, rendersCount: 0, renderedByCount: 0 }, apiUsage: { declaredCount: 0, usedCount: 0, neverUsedCount: 0, undeclaredCount: 0 }, provenance: { written: 0, reference: 0, dynamic: 0 } },
    ...overrides,
  };
}

/** The line under the name: kind, where it comes from, public entry and version, split by " | ". */
function identityLine(kind = "React"): string {
  return [...(screen.getByText(kind).closest("div")?.children ?? [])].map((fact) => fact.textContent).join(" | ");
}

describe("ComponentDetailHeader", () => {
  it("links back to the repo's components table with this component selected", () => {
    render(<ComponentDetailHeader detail={makeDetail({ repoId: "acme/web", componentId: "pkg:@example/ui#Button" })} />);
    expect(screen.getByRole("link", { name: "Components" })).toHaveAttribute("href", "/repos/acme%2Fweb?selected=pkg:@example/ui%23Button");
  });

  it("shows a package export's package and public entry", () => {
    render(<ComponentDetailHeader detail={makeDetail()} />);
    expect(identityLine()).toBe("React | From @example/ui | dist/button");
  });

  it("shows no entry for a package export at the package root", () => {
    render(<ComponentDetailHeader detail={makeDetail({ publicEntry: "" })} />);
    expect(identityLine()).toBe("React | From @example/ui");
  });

  it("renders no 'Used as', 'via' or manifest badge, whatever else the detail carries", () => {
    const detail = {
      ...makeDetail(),
      manifest: { source: "cem" },
      entryPackages: [{ package: "@example/wrapper", version: "1.0.0" }],
      realizations: [{ componentId: "w", displayName: "XButton", kind: "react-component", packageName: "@example/react", version: null, occurrenceCount: 1, fileCount: 1, fileTypes: [] }],
    } as unknown as ComponentDetail;
    render(<ComponentDetailHeader detail={detail} />);
    // The header still renders its real content from the same detail.
    expect(screen.getByRole("heading", { level: 1, name: "Button" })).toBeInTheDocument();
    expect(identityLine()).toBe("React | From @example/ui | dist/button");
    expect(screen.queryByText(/Used as/)).toBeNull();
    expect(screen.queryByText(/\bvia\b/)).toBeNull();
    expect(screen.queryByText(/manifest/)).toBeNull();
  });

  it("says a repository declaration is defined in its package in this repo, and where", () => {
    render(
      <ComponentDetailHeader
        detail={makeDetail({
          scope: "local",
          publicEntry: null,
          definedAt: { filePath: "src/components/Button.tsx", line: 4, column: 16 },
        })}
      />,
    );
    expect(identityLine()).toBe("React | Defined in @example/ui in this repo | src/components/Button.tsx:4:16");
    expect(document.querySelector(".font-mono:has(wbr)")?.innerHTML).toBe("src/<wbr>components/<wbr>Button.tsx:4:16");
  });

  it("names each claimant of a tag that several definitions claim", () => {
    const { unmount } = render(<ComponentDetailHeader detail={makeDetail({ packageName: null, publicEntry: null, kind: "custom-element", claimedBy: ["@example/ui", "src/badge.ts"] })} />);
    expect(identityLine("Web component")).toBe("Web component | From @example/ui or src/badge.ts");
    expect(screen.getByText("src/badge.ts")).toHaveClass("font-mono");
    expect(screen.getByText("@example/ui")).not.toHaveClass("font-mono");
    expect(screen.queryByText("—")).toBeNull();
    unmount();
    render(<ComponentDetailHeader detail={makeDetail({ scope: "local", packageName: null, publicEntry: null, kind: "custom-element", claimedBy: ["src/badge.ts", "src/old-badge.ts"] })} />);
    expect(identityLine("Web component")).toBe("Web component | Defined in src/badge.ts or src/old-badge.ts in this repo");
  });

  it("shows a dash for a component with no package, as the components table does", () => {
    render(<ComponentDetailHeader detail={makeDetail({ packageName: null, publicEntry: null, kind: "tag" })} />);
    expect(screen.getByText("—")).toHaveAttribute("title", "no import links this component to a package");
    expect(screen.queryByText(/no package/)).toBeNull();
  });

  it("names an unknown framework by its own name, never as React", () => {
    render(<ComponentDetailHeader detail={makeDetail({ kind: "svelte-component" })} />);
    expect(screen.getByText("Svelte")).toBeInTheDocument();
    expect(screen.queryByText("React")).toBeNull();
  });

  it("says where the component comes from in words, with no origin badge", () => {
    const { unmount } = render(<ComponentDetailHeader detail={makeDetail({ scope: "local", packageName: null, publicEntry: null })} />);
    expect(identityLine()).toBe("React | Defined in this repo");
    expect(screen.queryByText("Local")).toBeNull();
    unmount();
    render(<ComponentDetailHeader detail={makeDetail()} />);
    expect(identityLine()).toMatch(/^React \| From @example\/ui/);
    expect(screen.queryByText("External")).toBeNull();
  });

  it("names the replacement as plain text in one colour, linking neither to it nor to its record", () => {
    const superseded = makeDetail({ migrationStatus: { status: "superseded", by: { packageName: "@example/new-ui", exportName: "Button" } }, governedByRecordId: "g1" });
    render(<ComponentDetailHeader detail={superseded} />);
    expect(screen.getByText("Replaced by").closest("p")).toHaveClass("text-xs");
    expect(screen.getByText("Replaced by").closest("p")).not.toHaveClass("text-sm");
    expect(screen.getByText("@example")).not.toHaveClass("text-muted-foreground");
    expect(screen.getByTitle("@example/new-ui/Button").closest(".font-mono")).toBeNull();
    expect(screen.getByTitle("@example/new-ui/Button").querySelector(".font-mono")).toBeNull();
    expect(screen.getByTitle("@example/new-ui/Button").closest("a")).toBeNull();
    expect(screen.queryByRole("link", { name: /Replaced by|@example\/new-ui/ })).toBeNull();
    expect(document.querySelector("a[href^='/migrations']")).toBeNull();
  });

  it("puts the warning triangle in the deprecated pill", () => {
    render(<ComponentDetailHeader detail={makeDetail({ deprecated: true })} />);
    const pill = screen.getByText("Deprecated").closest("[data-slot=badge]");
    expect(pill?.querySelector("svg")).toBeInstanceOf(SVGElement);
  });
});
