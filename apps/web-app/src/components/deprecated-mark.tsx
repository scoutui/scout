import { AlertTriangle } from "lucide-react";
import { Badge } from "@/components/ui/badge";

/**
 * A deprecated component's marker in a table row or a render tree chip: the
 * warning glyph in `--status-warn` right after the name, with the word for
 * screen readers.
 */
export function DeprecatedMark() {
  return (
    <span className="inline-flex shrink-0 text-status-warn">
      <AlertTriangle aria-hidden className="size-3.5" />
      <span className="sr-only">deprecated</span>
    </span>
  );
}

/** The Deprecated badge beside a component's name at the top of its page, in one repo or across repos. */
export function DeprecatedBadge() {
  return (
    <Badge variant="warning">
      <AlertTriangle aria-hidden />
      Deprecated
    </Badge>
  );
}
