// @vitest-environment jsdom
import { describe, it, expect } from "vitest";
import { render } from "@testing-library/react";
import { CohortSwatch } from "@/components/dashboards/cohort-swatch";

describe("CohortSwatch", () => {
  it("a deprecated-role series keys with the warning triangle in the series colour, not a filled square", () => {
    const props = { color: "#e07a10", role: "deprecated" as const };
    const { container } = render(<CohortSwatch {...props} />);
    const svg = container.querySelector("svg");
    expect(svg).not.toBeNull();
    expect(svg?.getAttribute("aria-hidden")).toBe("true");
    expect((svg as SVGElement).style.color).toBe("rgb(224, 122, 16)");
    expect(container.querySelector("span:not(.sr-only)")).toBeNull();
    expect(container.textContent).toBe("deprecated");
  });

  it("every other series keys with a square in its colour", () => {
    const { container } = render(<CohortSwatch {...{ color: "#009598", role: "successor" as const }} />);
    expect(container.querySelector("rect")?.getAttribute("fill")).toBe("#009598");
    expect(container.textContent).toBe("");
  });
});
