import { Webhook } from "lucide-react";
import Image from "next/image";
import type { DestinationType } from "@/lib/notification-kinds";
import { cn } from "@/lib/utils";
import discordLogo from "./logos/discord.svg";
import slackLogo from "./logos/slack.svg";

const LOGOS = { slack: slackLogo, discord: discordLogo };

/** A destination type's mark: Slack's or Discord's own logo, or a grey webhook icon. */
export function DestinationIcon({ type, className }: { type: DestinationType; className?: string }) {
  if (type === "webhook") return <Webhook aria-hidden className={cn("size-4 shrink-0 text-muted-foreground", className)} />;
  return <Image src={LOGOS[type]} alt="" width={16} height={16} unoptimized className={cn("size-4 shrink-0 object-contain", className)} />;
}
