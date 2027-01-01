"use client";
import { LoadError } from "@/components/ui/load-error";

export default function SearchError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <LoadError what="search results" reset={reset} />;
}
