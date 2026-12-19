"use client"

import type * as React from "react"

import { cn } from "@/lib/utils"

/** With `flush`, its text starts and ends where the page's does, with a row's hover fill a cell's padding wider. */
function Table({
  className,
  containerClassName,
  containerRef,
  flush = false,
  ...props
}: React.ComponentProps<"table"> & {
  containerClassName?: string | undefined
  containerRef?: React.Ref<HTMLDivElement>
  flush?: boolean
}) {
  return (
    <div
      ref={containerRef}
      data-slot="table-container"
      // containerClassName opts a long list into a bounded scroll viewport
      // (e.g. max-h + overflow-y-auto). Paired with a sticky header, this caps
      // the page height while keeping every row in the DOM for browser find.
      className={cn(
        "relative w-full overflow-x-auto",
        flush && "-mx-3 w-auto overflow-x-clip [&_tbody]:before:block [&_tbody]:before:h-1 [&_th:first-child]:after:start-3 [&_th:last-child]:after:end-3 [&_tr[data-state=selected]]:[clip-path:inset(0_round_var(--radius-md))]",
        containerClassName,
      )}
    >
      <table
        data-slot="table"
        className={cn("w-full caption-bottom text-sm [&>tbody+tbody]:border-t", className)}
        {...props}
      />
    </div>
  )
}

function TableHeader({ className, ...props }: React.ComponentProps<"thead">) {
  return (
    <thead
      data-slot="table-header"
      className={cn(
        "bg-background [&_th]:relative [&_th]:after:absolute [&_th]:after:inset-x-0 [&_th]:after:bottom-0 [&_th]:after:h-px [&_th]:after:bg-border [&_tr]:hover:bg-transparent!",
        className,
      )}
      {...props}
    />
  )
}

function TableBody({ className, ...props }: React.ComponentProps<"tbody">) {
  return (
    <tbody
      data-slot="table-body"
      className={className}
      {...props}
    />
  )
}

function TableFooter({ className, ...props }: React.ComponentProps<"tfoot">) {
  return (
    <tfoot
      data-slot="table-footer"
      className={cn(
        "border-t bg-muted/50 font-medium [&>tr]:last:border-b-0",
        className
      )}
      {...props}
    />
  )
}

function TableRow({ className, ...props }: React.ComponentProps<"tr">) {
  return (
    <tr
      data-slot="table-row"
      className={cn(
        "transition-colors hover:bg-secondary dark:hover:bg-accent has-aria-expanded:bg-secondary dark:has-aria-expanded:bg-accent data-[state=selected]:selected",
        className
      )}
      {...props}
    />
  )
}

function TableHead({ className, ...props }: React.ComponentProps<"th">) {
  return (
    <th
      data-slot="table-head"
      className={cn(
        "h-9 px-3 text-left align-middle text-label whitespace-nowrap text-muted-foreground [&:has([role=checkbox])]:pr-0",
        className
      )}
      {...props}
    />
  )
}

function TableCell({ className, ...props }: React.ComponentProps<"td">) {
  return (
    <td
      data-slot="table-cell"
      className={cn(
        "px-3 py-2 align-middle whitespace-nowrap [&:has([role=checkbox])]:pr-0",
        className
      )}
      {...props}
    />
  )
}

/** The button in a row's name cell that a press anywhere on the row stands for. */
function TableRowButton({ className, ...props }: React.ComponentProps<"button">) {
  return (
    <button
      type="button"
      data-slot="table-row-button"
      className={cn("flex w-full min-w-0 cursor-pointer items-center gap-2 rounded-sm text-left", className)}
      {...props}
    />
  )
}

function TableCaption({
  className,
  ...props
}: React.ComponentProps<"caption">) {
  return (
    <caption
      data-slot="table-caption"
      className={cn("mt-4 text-sm text-muted-foreground", className)}
      {...props}
    />
  )
}

export {
  Table,
  TableHeader,
  TableBody,
  TableFooter,
  TableHead,
  TableRow,
  TableRowButton,
  TableCell,
  TableCaption,
}
