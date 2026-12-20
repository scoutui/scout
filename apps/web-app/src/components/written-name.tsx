import type { ComponentRow } from "@scoutui/web-shared";
import { dottedName } from "@scoutui/web-shared/client";
import { writtenNameMatch } from "@/lib/component-facets";

/** A component's other name in grey, for under its own: the one `search` finds it by, or else its dotted name. */
export function WrittenName({ component, search = "" }: { component: Pick<ComponentRow, "displayName" | "scope" | "writtenNames">; search?: string | undefined }) {
  const dotted = dottedName(component);
  const name = writtenNameMatch(component, search) ?? dotted;
  if (name === undefined) return null;
  return (
    <span className="block min-w-0 truncate text-xs text-muted-foreground" title={`Files write ${component.displayName} as ${name}`}>
      <span className={name === dotted ? "sr-only" : undefined}>written as </span>
      {name}
    </span>
  );
}
