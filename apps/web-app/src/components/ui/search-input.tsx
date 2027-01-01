"use client";

import { type LucideIcon, Search, X } from "lucide-react";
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
  /** The key that focuses the field, shown at its end from `sm` while it's empty. */
  shortcut?: string | undefined;
  /** The glyph at the start: a magnifier unless the field filters what's on the page. */
  icon?: LucideIcon | undefined;
};

/**
 * A text field with a glyph at the start and, once it has a value, a
 * clear button at the end, which leaves focus in the field.
 */
export function SearchInput({ value, onValueChange, className, inputClassName, shortcut, icon: Icon = Search, ...props }: SearchInputProps) {
  return (
    <div className={cn("relative min-w-0", className)}>
      <Icon aria-hidden className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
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
          onClick={(e) => {
            onValueChange("");
            e.currentTarget.parentElement?.querySelector("input")?.focus();
          }}
          className="absolute end-1 top-1/2 inline-flex size-6 -translate-y-1/2 items-center justify-center rounded-sm text-muted-foreground transition-colors hover:text-foreground"
        >
          <X className="size-4" />
        </button>
      ) : shortcut ? (
        <kbd aria-hidden className="pointer-events-none absolute end-3 top-1/2 -translate-y-1/2 font-sans text-xs text-muted-foreground max-sm:hidden">
          {shortcut}
        </kbd>
      ) : null}
    </div>
  );
}
