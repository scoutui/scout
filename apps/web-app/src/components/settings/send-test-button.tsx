"use client";
import { type ComponentProps, useEffect, useState } from "react";
import { AlertTriangle, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export type TestResult = "ok" | "failed";

/** The last test's result to show on Send test, cleared 3 seconds after it's set. */
export function useTestResult() {
  const [result, setResult] = useState<TestResult>();
  useEffect(() => {
    if (!result) return;
    const timer = setTimeout(() => setResult(undefined), 3000);
    return () => clearTimeout(timer);
  }, [result]);
  return [result, setResult] as const;
}

/** Send test, showing a green check or a red warning sign in place of its label while `result` is set. */
export function SendTestButton({ result, className, ...props }: Omit<ComponentProps<typeof Button>, "children"> & { result: TestResult | undefined }) {
  return (
    <Button variant="outline" size="sm" {...props} className={cn("relative", className)}>
      <span className={cn("transition-opacity", result && "opacity-0")}>Send test</span>
      {result ? (
        <span aria-hidden className="absolute inset-0 grid place-items-center">
          {result === "ok" ? <Check className="size-4 text-status-ok" /> : <AlertTriangle className="size-4 text-destructive" />}
        </span>
      ) : null}
    </Button>
  );
}
