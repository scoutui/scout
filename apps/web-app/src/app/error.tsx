"use client";
import { LoadError } from "@/components/ui/load-error";

export default function RootError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="mx-auto max-w-[1600px] px-6 py-16 sm:px-8 lg:px-10">
      <LoadError what="this page" reset={reset} />
    </div>
  );
}
