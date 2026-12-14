// @vitest-environment jsdom
import { describe, it, expect } from "vitest";
import { render } from "@testing-library/react";
import { PackageName } from "@/components/package-name";

describe("PackageName", () => {
  it("shortens a scope that doesn't fit to @…", () => {
    const { container } = render(<PackageName name="@documenso/remix" />);
    expect(container.textContent).toBe("@documenso@…/remix");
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
