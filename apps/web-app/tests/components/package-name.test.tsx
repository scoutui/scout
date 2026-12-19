// @vitest-environment jsdom
import { describe, it, expect } from "vitest";
import { render } from "@testing-library/react";
import { PackageName } from "@/components/package-name";

describe("PackageName", () => {
  it("where the name doesn't fit, cuts the scope before its slash down to its start, and the rest only once it alone doesn't fit", () => {
    const { container } = render(<PackageName name="@documenso/remix" />);
    expect(container.textContent).toBe("@documenso/remix");
    const [scope, rest] = [...(container.firstElementChild?.children ?? [])];
    expect(scope).toHaveTextContent(/^@documenso$/);
    expect(scope).toHaveClass("truncate-reveal", "min-w-[3em]", "text-muted-foreground");
    expect(scope).not.toHaveClass("shrink-0");
    expect(rest).toHaveTextContent(/^\/remix$/);
    expect(rest).toHaveClass("truncate-reveal", "shrink-0", "max-w-[calc(100%-3em)]");
  });

  it("never cuts a scope of a few characters", () => {
    const { container } = render(<PackageName name="@acme/very-long-package-name" />);
    const [scope, rest] = [...(container.firstElementChild?.children ?? [])];
    expect(scope).toHaveClass("shrink-0");
    expect(scope).not.toHaveAttribute("style");
    expect(rest).not.toHaveClass("shrink-0");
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
