// @vitest-environment jsdom
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { Switcher } from "@/components/ui/switcher";

describe("Switcher", () => {
  it("checks the current option, reports a pick and leaves a disabled option out", () => {
    const onValueChange = vi.fn();
    render(
      <Switcher
        aria-label="Metric"
        value="share"
        onValueChange={onValueChange}
        options={[{ value: "share", label: "% of uses" }, { value: "uses", label: "Uses" }, { value: "files", label: "Files", disabled: true }]}
      />,
    );
    expect(screen.getByRole("radiogroup", { name: "Metric" })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "% of uses" })).toBeChecked();
    expect(screen.getByRole("radio", { name: "Files" })).toBeDisabled();
    fireEvent.click(screen.getByRole("radio", { name: "Uses" }));
    expect(onValueChange).toHaveBeenCalledExactlyOnceWith("uses");
  });
});
