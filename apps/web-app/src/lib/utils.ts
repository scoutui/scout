import { clsx, type ClassValue } from "clsx"
import { extendTailwindMerge } from "tailwind-merge"

// The custom typography utilities (globals.css) are font-size classes. Without
// this, tailwind-merge classifies `text-label` / `text-code` as text colors and
// silently drops them whenever a real color (text-foreground, …) appears in the
// same cn() call. `pin-under-top-bar` sets `position`, so it replaces
// `relative` the way `sticky` does.
const twMerge = extendTailwindMerge({
  extend: { classGroups: { "font-size": ["text-label", "text-code"], position: ["pin-under-top-bar"] } },
})

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}
