"use client";
import { LoadError } from "@/components/ui/load-error";

export default function ComponentDetailError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <LoadError what="this component" reset={reset} />;
}
