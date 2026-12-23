// @vitest-environment jsdom
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { Switcher } from "@/components/ui/switcher";

describe("Switcher", () => {
  it("checks the current option, and reports a pick", () => {
    const onValueChange = vi.fn();
    render(
      <Switcher
        aria-label="Metric"
        value="share"
        onValueChange={onValueChange}
        options={[{ value: "share", label: "% of uses" }, { value: "uses", label: "Uses" }]}
      />,
    );
    expect(screen.getByRole("radiogroup", { name: "Metric" })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "% of uses" })).toBeChecked();
    fireEvent.click(screen.getByRole("radio", { name: "Uses" }));
    expect(onValueChange).toHaveBeenCalledExactlyOnceWith("uses");
  });
});
