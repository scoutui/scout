import { sameComponentName } from "@scoutui/scan-format";
import type { ComponentScope } from "./dto.js";

/** An occurrence's written name when it names the component differently from `displayName` (`sameComponentName`). */
export function shownWrittenName(writtenName: string | undefined, displayName: string): string | undefined {
  return writtenName !== undefined && !sameComponentName(writtenName, displayName) ? writtenName : undefined;
}

/**
 * A base component's own title as pages show it: AEM Core's "Content Fragment (v1)" reads "Content Fragment v1", and a
 * title without a version ("ContentAI Supported Search") takes the one its export names (`contentaisearch/v1`).
 */
export function baseTitle(title: string, exportName: string | null): string {
  const versioned = /^(.*\S)\s*\((v\d+)\)$/.exec(title.trim());
  if (versioned) return `${versioned[1]} ${versioned[2]}`;
  const version = exportName === null ? undefined : /\/(v\d+)$/.exec(exportName)?.[1];
  return version !== undefined && !title.trim().endsWith(version) ? `${title.trim()} ${version}` : title.trim();
}

/** The dotted name files most often write a repo's own component as, such as `Menu.Item` for `Item`. Undefined for an installed package's component. */
export function dottedName(component: { scope: ComponentScope; writtenNames?: readonly string[] | undefined }): string | undefined {
  return component.scope === "local" ? component.writtenNames?.find(name => name.includes(".")) : undefined;
}
