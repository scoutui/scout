"use client";
import { plural } from "@scoutui/web-shared/client";
import { Badge } from "@/components/ui/badge";
import { SwitchChip } from "@/components/ui/switch";

/**
 * The "Platform components" switch at the end of a list's filter row. It always says how many rows it leaves out
 * and their uses, so nothing disappears silently. The owner renders it only when the list has platform rows.
 */
export function PlatformSwitch({
  shown,
  onChange,
  count,
  uses,
}: {
  shown: boolean;
  onChange: (shown: boolean) => void;
  count: number;
  uses: number;
}) {
  return (
    <SwitchChip
      checked={shown}
      onCheckedChange={onChange}
      title="React Native primitives such as View and Text, which the lists treat like HTML elements"
    >
      <span className="font-medium text-foreground">Platform components</span>
      <span className="tabular-nums">
        {count.toLocaleString()} {shown ? "shown" : "hidden"} · {plural(uses, "use")}
      </span>
    </SwitchChip>
  );
}

/** The neutral tag beside a platform row's name. */
export function PlatformTag() {
  return (
    <Badge variant="outline" className="shrink-0 border-muted-foreground/70 text-muted-foreground" title="A platform's building block, like an HTML element">
      Platform
    </Badge>
  );
}
