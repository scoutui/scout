"use client";
import { LoadError } from "@/components/ui/load-error";

export default function MigrationsError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <LoadError what="migrations" reset={reset} />;
}
