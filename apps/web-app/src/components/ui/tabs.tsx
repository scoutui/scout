"use client"

import { Tabs as TabsPrimitive } from "@base-ui/react/tabs"

import { cn } from "@/lib/utils"

function Tabs({
  className,
  orientation = "horizontal",
  ...props
}: TabsPrimitive.Root.Props) {
  return (
    <TabsPrimitive.Root
      data-slot="tabs"
      data-orientation={orientation}
      className={cn(
        "flex gap-2 data-horizontal:flex-col",
        className
      )}
      {...props}
    />
  )
}

/** `isSwitch` gives the tabs `LinkSwitcher`'s look, for a row they share with other controls. */
function TabsList({ className, isSwitch = false, ...props }: TabsPrimitive.List.Props & { isSwitch?: boolean }) {
  return (
    <TabsPrimitive.List
      data-slot="tabs-list"
      className={cn(
        "inline-flex items-center text-muted-foreground",
        isSwitch
          ? "hover-runner gap-0.5 rounded-md bg-secondary p-0.5 after:inset-y-0.5 after:rounded-sm after:border after:border-current-page/55 *:m-0 *:h-7 *:flex-1 *:rounded-sm *:border *:px-2.5 *:py-0 *:not-data-active:hover:border-transparent not-supports-[anchor-scope:all]:*:not-data-active:hover:border-current-page/55 *:data-active:border-current-page *:data-active:bg-current-page-tint"
          : "w-full justify-start gap-4 border-b sm:gap-5",
        className
      )}
      {...props}
    />
  )
}

function TabsTrigger({ className, ...props }: TabsPrimitive.Tab.Props) {
  return (
    <TabsPrimitive.Tab
      data-slot="tabs-trigger"
      className={cn(
        "relative -mb-px inline-flex shrink-0 items-center justify-center gap-1.5 border-b-2 border-transparent py-3 text-sm whitespace-nowrap text-muted-foreground transition-all not-data-active:hover:border-border hover:text-foreground active:text-foreground disabled:pointer-events-none disabled:opacity-50 aria-disabled:pointer-events-none aria-disabled:opacity-50 data-active:border-foreground data-active:font-medium data-active:text-foreground [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
        className
      )}
      {...props}
    />
  )
}

function TabsContent({ className, ...props }: TabsPrimitive.Panel.Props) {
  return (
    <TabsPrimitive.Panel
      data-slot="tabs-content"
      className={cn("flex-1 text-sm outline-none", className)}
      {...props}
    />
  )
}

export { Tabs, TabsList, TabsTrigger, TabsContent }
