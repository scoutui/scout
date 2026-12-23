import type { ComponentProps } from "react";
import Link from "next/link";
import { cn } from "@/lib/utils";

/** A link in a line of text, underlined so it reads as one. */
export function TextLink({ className, ...props }: ComponentProps<typeof Link>) {
  return <Link className={cn("rounded-sm text-foreground underline decoration-border underline-offset-3 hover:decoration-current", className)} {...props} />;
}
