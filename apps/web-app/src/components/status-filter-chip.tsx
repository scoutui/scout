"use client";
import { type LucideIcon, X } from "lucide-react";
import { cn } from "@/lib/utils";

// The tone colours only the pressed state; idle chips all share one outline.
// Pressed keeps the idle font weight, since bolder text would widen the chip
// and shift the controls after it.
const PRESSED = {
  warn: "border-status-warn-border bg-status-warn-tint text-status-warn-text",
  neutral: "selected text-foreground",
} as const;

/**
 * A status toggle (deprecated in use, moved since the last scan) in a table's
 * toolbar: icon, word and count, with `aria-pressed`. In a filter bar it is
 * `quiet`: plain text while off, and a removable chip while on.
 * The owner decides whether the chip exists; the chip itself always renders.
 */
export function StatusFilterChip({
  icon: Icon,
  tone,
  label,
  count,
  total,
  maxCount,
  active,
  onToggle,
  className,
  quiet = false,
  idleText,
  activeText,
  shortText,
  name,
}: {
  icon?: LucideIcon | undefined;
  tone: "warn" | "neutral";
  label: string;
  count: number;
  total?: number | undefined;
  /** The largest count the chip can show; the count text is padded to its width. */
  maxCount?: number | undefined;
  active: boolean;
  onToggle: () => void;
  className?: string | undefined;
  quiet?: boolean;
  /** A quiet toggle's words while off, such as "1 deprecated". */
  idleText?: string | undefined;
  /** A quiet toggle's words while on, such as "Deprecated". */
  activeText?: string | undefined;
  /** Shorter words while off, for where a filter bar shares its row. */
  shortText?: string | undefined;
  /** Finds the button again after it moves. */
  name?: string | undefined;
}) {
  const shown = count.toLocaleString();
  return (
    <button
      type="button"
      aria-pressed={active}
      data-status={name}
      title={quiet && active ? "Remove filter" : quiet && shortText ? idleText : undefined}
      disabled={count <= 0 && !active}
      onClick={onToggle}
      className={cn(
        "inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md border px-2.5 text-xs transition-colors active:translate-y-px disabled:pointer-events-none disabled:opacity-50",
        !quiet && (active ? PRESSED[tone] : "border-border text-muted-foreground hover:bg-muted hover:text-foreground"),
        quiet && active && "selected text-foreground",
        quiet && !active && "border-transparent hover:bg-muted",
        quiet && !active && (tone === "warn" ? "text-status-warn-text" : "text-muted-foreground hover:text-foreground"),
        className,
      )}
    >
      {quiet && active ? (
        <>
          {activeText ?? label}
          <X aria-hidden className="size-3.5 text-muted-foreground" />
        </>
      ) : (
        <>
          {Icon ? <Icon aria-hidden className="size-3.5" /> : null}
          {quiet ? (
            <span className="tabular-nums">
              {shortText ? (
                <>
                  <span className="xl:sr-only">{idleText}</span>
                  <span aria-hidden className="max-xl:hidden">{shortText}</span>
                </>
              ) : (idleText ?? `${shown} ${label}`)}
            </span>
          ) : (
            <>
              {label}
              <span
                className="tabular-nums"
                style={maxCount === undefined ? undefined : { paddingRight: `${maxCount.toLocaleString().length - shown.length}ch` }}
              >
                {shown}
                {total !== undefined ? ` of ${total.toLocaleString()}` : null}
              </span>
            </>
          )}
        </>
      )}
    </button>
  );
}
