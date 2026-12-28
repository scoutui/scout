"use client"

import type { ReactNode } from "react"
import { Switch as SwitchPrimitive } from "@base-ui/react/switch"

import { cn } from "@/lib/utils"

/**
 * A switch drawn as a filter-row chip: the track and thumb, then its label and
 * any trailing text. Sized like the row's other h-8 controls.
 */
function SwitchChip({
  checked,
  onCheckedChange,
  children,
  className,
  title,
}: {
  checked: boolean
  onCheckedChange: (checked: boolean) => void
  children: ReactNode
  className?: string
  title?: string
}) {
  return (
    <SwitchPrimitive.Root
      data-slot="switch-chip"
      checked={checked}
      onCheckedChange={(next) => onCheckedChange(next)}
      nativeButton
      render={<button type="button" />}
      title={title}
      className={cn(
        "group/switch inline-flex h-8 shrink-0 items-center gap-2 rounded-md border border-border px-2.5 text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
        className
      )}
    >
      <span
        aria-hidden
        className="relative inline-block h-4 w-7 shrink-0 rounded-full bg-muted-foreground/30 transition-colors group-data-[checked]/switch:bg-foreground"
      >
        <SwitchPrimitive.Thumb className="absolute top-0.5 left-0 size-3 translate-x-0.5 rounded-full bg-background transition-transform data-[checked]:translate-x-3.5" />
      </span>
      {children}
    </SwitchPrimitive.Root>
  )
}

export { SwitchChip }
