"use client";
import { Info } from "lucide-react";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

/**
 * An info button, named `label`, that shows a short note. Hover, keyboard focus or a press opens the note; a second
 * press keeps it open, and Esc, a press outside or moving focus away closes it. A note that holds a link is `interactive`,
 * so it isn't announced as a tooltip.
 */
export function InfoNote({ label, interactive = false, children }: { label: string; interactive?: boolean; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  /** Set when Esc closes the note, and cleared when the button loses focus or the pointer. While set, focusing the button doesn't open the note. */
  const escaped = useRef(false);
  useEffect(() => {
    if (!open) return;
    /** Closes the note on Esc before anything else on the page sees the key. */
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.stopPropagation();
      escaped.current = true;
      setOpen(false);
    };
    document.addEventListener("keydown", onKeyDown, true);
    return () => document.removeEventListener("keydown", onKeyDown, true);
  }, [open]);
  return (
    <Popover
      open={open}
      onOpenChange={(next, details) => {
        if (!next && details.reason === "trigger-press") return details.cancel();
        setOpen(next);
      }}
    >
      <PopoverTrigger
        openOnHover
        aria-label={label}
        aria-haspopup={interactive ? "dialog" : "false"}
        onFocus={(event) => {
          if (!escaped.current && event.currentTarget.matches(":focus-visible")) setOpen(true);
        }}
        onBlur={() => {
          escaped.current = false;
        }}
        onMouseLeave={() => {
          escaped.current = false;
        }}
        className="relative inline-flex size-4 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors after:absolute after:-inset-1 hover:text-foreground aria-expanded:text-foreground"
      >
        <Info aria-hidden className="size-3.5" />
      </PopoverTrigger>
      <PopoverContent {...(interactive ? {} : { role: "tooltip" })} initialFocus={false} align="start" className="w-auto max-w-64 gap-1 px-2.5 py-2 text-xs">
        {children}
      </PopoverContent>
    </Popover>
  );
}
