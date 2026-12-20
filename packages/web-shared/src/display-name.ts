import { sameComponentName } from "@scoutui/scan-format";
import type { ComponentScope } from "./dto.js";

/** An occurrence's written name when it names the component differently from `displayName` (`sameComponentName`). */
export function shownWrittenName(writtenName: string | undefined, displayName: string): string | undefined {
  return writtenName !== undefined && !sameComponentName(writtenName, displayName) ? writtenName : undefined;
}

/** The dotted name files most often write a repo's own component as, such as `Menu.Item` for `Item`. Undefined for an installed package's component. */
export function dottedName(component: { scope: ComponentScope; writtenNames?: readonly string[] | undefined }): string | undefined {
  return component.scope === "local" ? component.writtenNames?.find(name => name.includes(".")) : undefined;
}
