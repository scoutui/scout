"use client";
import { type ReactNode, useId } from "react";
import { cn } from "@/lib/utils";

/**
 * A choice of one from a few options on one line, as radios in a filled track. Name it with `aria-label`, or with
 * `aria-labelledby` when its label is on screen. It's as wide as its options; `w-full` in `className` stretches them to equal widths.
 */
export function Switcher<T extends string>({
  value,
  onValueChange,
  options,
  className,
  ...aria
}: {
  value: T;
  onValueChange: (value: T) => void;
  options: ReadonlyArray<{ value: T; label: string; icon?: ReactNode; disabled?: boolean; title?: string }>;
  className?: string | undefined;
  "aria-label"?: string | undefined;
  "aria-labelledby"?: string | undefined;
  "aria-describedby"?: string | undefined;
}) {
  const name = useId();
  return (
    <div {...aria} role="radiogroup" className={cn("flex w-fit flex-wrap gap-0.5 rounded-md bg-secondary p-0.5", className)}>
      {options.map((o) => (
        <label
          key={o.value}
          title={o.title}
          className="relative inline-flex h-7 flex-1 cursor-pointer items-center justify-center gap-1 rounded-sm border border-transparent px-2 not-has-[svg]:sm:px-2.5 has-[svg]:px-1.5 text-xs font-medium whitespace-nowrap text-muted-foreground transition-colors hover:text-foreground has-checked:border-control has-checked:bg-background has-checked:text-foreground has-disabled:pointer-events-none has-disabled:opacity-50 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring [&_svg]:size-3.5 [&_svg]:shrink-0"
        >
          <input
            type="radio"
            name={name}
            value={o.value}
            checked={value === o.value}
            disabled={o.disabled}
            onChange={() => onValueChange(o.value)}
            className="sr-only"
          />
          {o.icon}
          {o.label}
        </label>
      ))}
    </div>
  );
}
