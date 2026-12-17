"use client";

import { CircleX } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";

/** What a route's error boundary shows: what couldn't load, and a button that renders the route again. */
export function LoadError({ what, reset }: { what: string; reset: () => void }) {
  return (
    <EmptyState
      titleAs="h1"
      icon={<CircleX className="size-6 text-status-err" />}
      title={`Couldn't load ${what}.`}
      action={
        <Button variant="ghost" size="sm" onClick={reset}>
          Try again
        </Button>
      }
    />
  );
}
