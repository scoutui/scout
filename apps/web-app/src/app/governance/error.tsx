"use client";
import { LoadError } from "@/components/ui/load-error";

export default function GovernanceError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <LoadError what="Governance" reset={reset} />;
}
