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
 * clear button at the end. The value is monospace because people search for
 * identifiers; the placeholder stays in the sans face. `pe-8` keeps a long term
 * clear of the × instead of running underneath it.
 */
export function SearchInput({ value, onValueChange, className, inputClassName, ...props }: SearchInputProps) {
  return (
    <div className={cn("relative min-w-0", className)}>
      <Search aria-hidden className="pointer-events-none absolute start-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
      <Input
        {...props}
        value={value}
        onChange={(e) => onValueChange(e.target.value)}
        className={cn(
          "h-8 ps-8 pe-8 font-mono text-base placeholder:font-sans sm:text-xs [&::-webkit-search-cancel-button]:hidden",
          inputClassName,
        )}
      />
      {value ? (
        <button
          type="button"
          aria-label="Clear search"
          onClick={() => onValueChange("")}
          className="absolute end-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-muted-foreground transition-colors hover:text-foreground"
        >
          <X className="size-3.5" />
        </button>
      ) : null}
    </div>
  );
}
