// @vitest-environment jsdom
import { useState } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { SearchInput } from "@/components/ui/search-input";

function Field() {
  const [value, setValue] = useState("");
  return <SearchInput aria-label="Find" value={value} onValueChange={setValue} shortcut="/" />;
}

describe("SearchInput", () => {
  it("shows its key while empty, and a clear button that puts focus back in the field once it has text", () => {
    render(<Field />);
    const field = screen.getByRole("textbox", { name: "Find" });
    expect(screen.getByText("/")).toBeInTheDocument();
    fireEvent.change(field, { target: { value: "size" } });
    expect(screen.queryByText("/")).toBeNull();
    const clear = screen.getByRole("button", { name: "Clear search" });
    clear.focus();
    fireEvent.click(clear);
    expect(field).toHaveFocus();
    expect(field).toHaveValue("");
  });
});
