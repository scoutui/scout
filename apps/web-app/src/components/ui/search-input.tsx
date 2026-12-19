"use client";

import { Search, X } from "lucide-react";
import type * as React from "react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

type SearchInputProps = Omit<React.ComponentProps<"input">, "value" | "onChange" | "className"> & {
  value: string;
  onValueChange: (value: string) => void;
  /** Sizing for the wrapper, such as `flex-1 basis-48` or `max-w-md`. */
  className?: string | undefined;
  /** Extra classes for the text field itself. */
  inputClassName?: string | undefined;
};

/**
 * A text field with a search glyph at the start and, once it has a value, a
 * clear button at the end.
 */
export function SearchInput({ value, onValueChange, className, inputClassName, ...props }: SearchInputProps) {
  return (
    <div className={cn("relative min-w-0", className)}>
      <Search aria-hidden className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
      <Input
        {...props}
        value={value}
        onChange={(e) => onValueChange(e.target.value)}
        className={cn(
          "ps-9 text-ellipsis [&::-webkit-search-cancel-button]:hidden",
          value && "pe-9",
          inputClassName,
        )}
      />
      {value ? (
        <button
          type="button"
          aria-label="Clear search"
          onClick={() => onValueChange("")}
          className="absolute end-1 top-1/2 inline-flex size-6 -translate-y-1/2 items-center justify-center rounded-sm text-muted-foreground transition-colors hover:text-foreground"
        >
          <X className="size-4" />
        </button>
      ) : null}
    </div>
  );
}
