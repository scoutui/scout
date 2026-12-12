"use client";
import { LoadError } from "@/components/ui/load-error";

export default function PackagesError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <LoadError what="packages" reset={reset} />;
}
