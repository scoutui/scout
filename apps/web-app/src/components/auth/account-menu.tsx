"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Moon, Sun } from "lucide-react";
import { signOut } from "next-auth/react";
import { can, type Identity, type Person, ROLE_NAMES } from "@/lib/access";
import { cn } from "@/lib/utils";
import { Button, buttonVariants } from "@/components/ui/button";
import { CURRENT_PAGE, isUnder } from "@/components/nav/top-tabs";
import { type Theme, useTheme } from "@/components/theme/theme-provider";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuLinkItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

const THEMES: { value: Theme; label: string }[] = [
  { value: "system", label: "System" },
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
];

function initials({ name, email }: Person): string {
  const words = name?.trim().split(/\s+/).filter(Boolean) ?? [];
  const letters = words.length > 0 ? words.slice(0, 2).map(word => word[0]).join("") : email.slice(0, 1);
  return letters.toUpperCase();
}

/** Switches between light and dark. Landing on the system's own theme goes back to following it. */
function ThemeButton() {
  const { setTheme } = useTheme();
  function flip() {
    const dark = !document.documentElement.classList.contains("dark");
    const systemDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
    setTheme(dark === systemDark ? "system" : dark ? "dark" : "light");
  }
  return (
    <Button variant="ghost" size="icon" aria-label="Switch between light and dark" onClick={flip} className="text-muted-foreground">
      <Sun aria-hidden className="dark:hidden" />
      <Moon aria-hidden className="hidden dark:block" />
    </Button>
  );
}

/** A signed-in person's menu, or a guest's theme button. */
export function AccountMenu({ identity }: { identity: Identity | null }) {
  const { theme, setTheme } = useTheme();
  const onSettings = isUnder(usePathname(), "/settings");
  if (identity?.kind === "guest") return <ThemeButton />;
  if (identity?.kind !== "person") return null;
  const person = identity;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label="Account"
        className={cn(buttonVariants({ variant: "outline", size: "icon" }), "text-xs")}
      >
        {initials(person)}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64">
        <DropdownMenuGroup>
          <DropdownMenuLabel className="text-sm">
            {person.name ? <p className="font-medium wrap-anywhere">{person.name}</p> : null}
            <p className="text-muted-foreground wrap-anywhere">{person.email}</p>
            <p className="text-muted-foreground">{ROLE_NAMES[person.role]}</p>
          </DropdownMenuLabel>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          <DropdownMenuLabel className="text-label text-muted-foreground">Theme</DropdownMenuLabel>
          <DropdownMenuRadioGroup value={theme} onValueChange={(value: Theme) => setTheme(value)}>
            {THEMES.map((t) => (
              <DropdownMenuRadioItem key={t.value} value={t.value} closeOnClick={false}>
                {t.label}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          {can(person, "manage-people") ? (
            <DropdownMenuLinkItem
              closeOnClick
              render={<Link href="/settings" aria-current={onSettings ? "page" : undefined} />}
              className={cn(onSettings && CURRENT_PAGE)}
            >
              Settings
            </DropdownMenuLinkItem>
          ) : null}
          <DropdownMenuItem onClick={() => signOut({ callbackUrl: "/login" })}>Sign out</DropdownMenuItem>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
