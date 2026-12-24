"use client";
import { Moon, Sun } from "lucide-react";
import { useTheme } from "@/components/theme/theme-provider";
import { Button } from "@/components/ui/button";
import { HoverLabel } from "@/components/ui/hover-label";

/** Switches between light and dark. Landing on the system's own theme goes back to following it. */
export function ThemeButton() {
  const { setTheme } = useTheme();
  function flip() {
    const dark = !document.documentElement.classList.contains("dark");
    const systemDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
    setTheme(dark === systemDark ? "system" : dark ? "dark" : "light");
  }
  return (
    <Button variant="ghost" size="icon" aria-label="Switch between light and dark" onClick={flip} className="group/label relative cursor-pointer text-muted-foreground hover:text-current-page focus-visible:text-current-page">
      <span aria-hidden className="sun-and-moon">
        <Sun />
        <Moon />
      </span>
      <HoverLabel align="end">
        <span className="dark:hidden">Dark mode</span>
        <span className="hidden dark:inline">Light mode</span>
      </HoverLabel>
    </Button>
  );
}
