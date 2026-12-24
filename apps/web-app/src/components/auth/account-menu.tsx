"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { LogOut, Settings } from "lucide-react";
import { signOut } from "next-auth/react";
import { can, type Identity, type Person } from "@/lib/access";
import { cn } from "@/lib/utils";
import { Button, buttonVariants } from "@/components/ui/button";
import { HoverLabel } from "@/components/ui/hover-label";
import { CURRENT_PAGE, isUnder } from "@/components/nav/top-tabs";
import { DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuLinkItem, DropdownMenuSeparator } from "@/components/ui/dropdown-menu";

const leave = () => signOut({ callbackUrl: "/login" });

function initials({ name, email }: Person): string {
  const words = name?.trim().split(/\s+/).filter(Boolean) ?? [];
  const letters = words.length > 0 ? words.slice(0, 2).map(word => word[0]).join("") : email.slice(0, 1);
  return letters.toUpperCase();
}

const AVATAR_COLORS = ["avatar-violet", "avatar-blue", "avatar-berry", "avatar-orchid"] as const;

/** Looks random from person to person, but each person always gets the same colour. */
export function avatarColor(email: string) {
  // FNV-1a, using the high bits, which mix best.
  let hash = 0x811c9dc5;
  for (const char of email.toLowerCase()) hash = Math.imul(hash ^ char.charCodeAt(0), 0x01000193);
  return AVATAR_COLORS[((hash >>> 8) ^ (hash >>> 20)) % AVATAR_COLORS.length] ?? AVATAR_COLORS[0];
}

/** The top bar's Settings link, for Admins, and the avatar that signs its person out. On a phone, `AccountItems` has both. */
export function AccountButtons({ identity }: { identity: Identity | null }) {
  const onSettings = isUnder(usePathname(), "/settings");
  if (identity?.kind !== "person") return null;
  return (
    <div className="flex items-center gap-1 max-sm:hidden sm:gap-2">
      {can(identity, "manage-people") ? (
        <Link
          href="/settings"
          aria-label="Settings"
          aria-current={onSettings ? "page" : undefined}
          className={cn(
            buttonVariants({ variant: "ghost", size: "icon" }),
            "group/label relative text-muted-foreground hover:text-current-page focus-visible:text-current-page",
            onSettings && "bg-current-page-tint text-current-page",
          )}
        >
          <Settings aria-hidden className="gear-turn" />
          <HoverLabel align="end">Settings</HoverLabel>
        </Link>
      ) : null}
      <SignOutAvatar person={identity} />
    </div>
  );
}

/** Initials that turn into a sign-out icon on hover. A touch screen has no hover, so there the first tap shows it and the second signs out. */
function SignOutAvatar({ person }: { person: Person }) {
  const [armed, setArmed] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!armed) return;
    const disarm = (e: PointerEvent) => {
      if (!button.current?.contains(e.target as Node)) setArmed(false);
    };
    document.addEventListener("pointerdown", disarm);
    return () => document.removeEventListener("pointerdown", disarm);
  }, [armed]);
  const label = `Sign out ${person.name ?? person.email}`;
  return (
    <Button
      ref={button}
      variant="avatar"
      size="icon"
      aria-label={label}
      data-armed={armed || undefined}
      onClick={() => (armed || !window.matchMedia("(hover: none)").matches ? leave() : setArmed(true))}
      className={cn(avatarColor(person.email), "group/label relative cursor-pointer")}
    >
      <span aria-hidden className="avatar-to-exit">
        <span>{initials(person)}</span>
        <LogOut />
      </span>
      <HoverLabel align="end">{label}</HoverLabel>
    </Button>
  );
}

/** The same two actions as rows for the phone's pages menu, under the email they belong to. */
export function AccountItems({ identity }: { identity: Identity | null }) {
  const onSettings = isUnder(usePathname(), "/settings");
  if (identity?.kind !== "person") return null;
  return (
    <>
      <DropdownMenuSeparator />
      <DropdownMenuGroup>
        <DropdownMenuLabel className="text-label wrap-anywhere text-muted-foreground">{identity.email}</DropdownMenuLabel>
        {can(identity, "manage-people") ? (
          <DropdownMenuLinkItem
            closeOnClick
            render={<Link href="/settings" aria-current={onSettings ? "page" : undefined} />}
            className={cn(onSettings && CURRENT_PAGE)}
          >
            <Settings aria-hidden className="size-4 text-muted-foreground" />
            Settings
          </DropdownMenuLinkItem>
        ) : null}
        <DropdownMenuItem onClick={leave}>
          <LogOut aria-hidden className="size-4 text-muted-foreground" />
          Sign out
        </DropdownMenuItem>
      </DropdownMenuGroup>
    </>
  );
}
