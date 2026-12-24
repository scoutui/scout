"use client";

import { Autocomplete } from "@base-ui/react/autocomplete";
import { ChevronsUpDown, Search } from "lucide-react";
import Link from "next/link";
import { type MouseEvent, type ReactNode, useRef, useState } from "react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

/** `label` is the row's accessible name, so that its parts aren't read with gaps between them. */
export type PickerOption = { href: string; name: string; label: string; current: boolean; content: ReactNode };

/** The list a picker offers, or what it says while it has none. */
export type PickerList = { options: PickerOption[] } | { message: string };

type SearchPickerProps = {
  /** The trigger's accessible name. */
  label: string;
  /** What the trigger shows before its arrows. */
  children: ReactNode;
  findLabel: string;
  /** What the count line counts, in the singular. */
  noun: string;
  list: PickerList;
  onOpen: () => void;
  className?: string | undefined;
};

/**
 * A name that opens a list to search and pick from. Arrow keys move through the rows while focus stays in the field,
 * Enter picks one, and Escape closes and gives focus back to the name. Rows are links, so a modified click opens a tab.
 */
export function SearchPicker({ label, children, findLabel, noun, list, onOpen, className }: SearchPickerProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const typed = query.trim();
  const options = "options" in list ? list.options.filter((o) => o.name.toLowerCase().includes(typed.toLowerCase())) : [];
  const status =
    "message" in list ? list.message
    : options.length === 0 && typed !== "" ? `No matches for “${typed}”`
    : `${options.length.toLocaleString()} ${noun}${options.length === 1 ? "" : "s"}`;

  function change(next: boolean) {
    setOpen(next);
    if (!next) return;
    setQuery("");
    onOpen();
  }

  /** A plain press closes the list. On the current row it goes nowhere, so the page keeps its filters. */
  function pick(e: MouseEvent, option: PickerOption) {
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    if (option.current) e.preventDefault();
    setOpen(false);
  }

  return (
    <Popover open={open} onOpenChange={change}>
      <PopoverTrigger aria-label={label} className={cn("flex max-w-full min-w-0 items-center gap-2.5 rounded-md text-start", className)}>
        {children}
        <ChevronsUpDown aria-hidden className="size-4 shrink-0 text-muted-foreground" />
      </PopoverTrigger>
      <PopoverContent align="start" initialFocus={input} aria-label={findLabel} className="w-88 max-w-[calc(100vw-2rem)] gap-0 p-0 font-normal">
        <Autocomplete.Root open inline mode="none" autoHighlight="always" keepHighlight items={options} value={query} onValueChange={setQuery}>
          <div className="flex items-center gap-2 border-b px-3">
            <Search aria-hidden strokeWidth={1.75} className="size-4 shrink-0 text-muted-foreground" />
            <Autocomplete.Input
              ref={input}
              aria-label={findLabel}
              aria-expanded={options.length > 0}
              placeholder={`${findLabel}…`}
              className="h-10 min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted-foreground sm:text-sm"
            />
          </div>
          <Autocomplete.Status className="px-3 pt-2 pb-1 text-xs text-muted-foreground tabular-nums wrap-anywhere last:pb-2">{status}</Autocomplete.Status>
          {options.length > 0 ? (
            <Autocomplete.List aria-label="Results" className="max-h-[min(20rem,50dvh)] overflow-y-auto overscroll-contain px-1 pb-1 outline-none">
              {(option: PickerOption) => (
                <Autocomplete.Item
                  key={option.href}
                  value={option}
                  tabIndex={-1}
                  aria-label={option.label}
                  aria-current={option.current ? "true" : undefined}
                  render={<Link href={option.href} prefetch={false}>{option.content}</Link>}
                  onClick={(e) => {
                    e.preventBaseUIHandler();
                    pick(e, option);
                  }}
                  className={cn(
                    "flex min-h-8 items-center gap-2 rounded-sm px-2 py-1.5 text-sm outline-none data-highlighted:focus-current data-highlighted:bg-muted",
                    option.current && "selected",
                  )}
                />
              )}
            </Autocomplete.List>
          ) : null}
        </Autocomplete.Root>
      </PopoverContent>
    </Popover>
  );
}
