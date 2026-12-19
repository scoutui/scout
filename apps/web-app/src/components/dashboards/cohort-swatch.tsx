import { AlertTriangle } from "lucide-react";
import type { CohortRole } from "@scoutui/web-shared";

/**
 * A series' colour key: a small square, or for a deprecated series the warning
 * triangle, with the word in an `sr-only` span as `DeprecatedMark` does. Both
 * leave the text after them at the same place.
 */
export function CohortSwatch({ color, role }: { color: string; role?: CohortRole | undefined }) {
  if (role === "deprecated") {
    return (
      <>
        <AlertTriangle aria-hidden className="-me-1 size-3 shrink-0" style={{ color }} />
        <span className="sr-only">deprecated</span>
      </>
    );
  }
  return (
    <svg aria-hidden="true" viewBox="0 0 8 8" className="size-2 shrink-0">
      <rect width="8" height="8" rx="2" fill={color} />
    </svg>
  );
}
