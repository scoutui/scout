"use client";
import { LoadError } from "@/components/ui/load-error";

export default function ChartsError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <LoadError what="charts" reset={reset} />;
}
