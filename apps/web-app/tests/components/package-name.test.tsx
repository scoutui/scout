// @vitest-environment jsdom
import { describe, it, expect } from "vitest";
import { render } from "@testing-library/react";
import { PackageName } from "@/components/package-name";

describe("PackageName", () => {
  it("where the name doesn't fit, cuts the scope before its slash at a whole character down to its start, and the rest only once it alone doesn't fit", () => {
    const { container } = render(<PackageName name="@documenso/remix" />);
    expect(container.textContent).toBe("@documenso/remix");
    const parts = [...(container.firstElementChild?.children ?? [])] as HTMLElement[];
    expect(parts.map((part) => [part.textContent, part.className.includes("truncate"), part.style.minWidth, part.style.maxWidth])).toEqual([
      ["@documenso", true, "calc(6ch + 0.1px)", "calc(round(down, 100% - min(6ch + 0.5px, 100% - 6ch) + 0.25px, 1ch) + 0.1px)"],
      ["/remix", true, "min(6ch + 0.5px, 100% - 6ch)", ""],
    ]);
    expect(parts[0]).toHaveClass("text-muted-foreground");
  });

  it("never cuts a scope shorter than the start it keeps", () => {
    const { container } = render(<PackageName name="@acme/very-long-package-name" />);
    expect((container.firstElementChild?.firstElementChild as HTMLElement).style.minWidth).toBe("calc(5ch + 0.1px)");
  });

  it("with wrap, always shows the whole name, in parts that break after the scope", () => {
    const { container } = render(<PackageName name="@documenso/remix" wrap />);
    expect(container.textContent).toBe("@documenso/remix");
    const parts = container.querySelectorAll(".inline-block");
    expect([...parts].map((part) => part.textContent)).toEqual(["@documenso/", "remix"]);
    expect(parts[0]?.firstElementChild).toHaveTextContent(/^@documenso$/);
    expect(parts[0]?.firstElementChild).toHaveClass("text-muted-foreground");
    expect(container.innerHTML).not.toContain("truncate");
  });

  it("with wrap, shows an unscoped name as it is", () => {
    const { container } = render(<PackageName name="lucide-react" wrap />);
    expect(container.textContent).toBe("lucide-react");
    expect(container.querySelector(".inline-block")).toBeNull();
  });
});
