import { successorLabel } from "@/lib/governance-map";
import type { DeprecatedRise, NewDeprecatedUses } from "@/lib/new-deprecated-uses";
import { hrefWithQuery } from "@/lib/query-string";
import { signedCount } from "@/lib/scan-diff-view";
import { repoScanUrl } from "@/lib/scan-jobs";

const MAX_ROWS = 10;
const MAX_NAMED = 3;
const MAX_USE_INSTEAD = 200;

/** `text` with the characters Slack's mrkdwn reads as markup written as entities. */
function escapeMrkdwn(text: string): string {
  return text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}

function cut(text: string, max: number): string {
  const characters = [...text];
  return characters.length > max ? `${characters.slice(0, max - 1).join("")}…` : text;
}

function rawText(text: string) {
  return { type: "raw_text", text };
}

function boldText(text: string) {
  return { type: "rich_text", elements: [{ type: "rich_text_section", elements: [{ type: "text", text, style: { bold: true } }] }] };
}

function useInstead({ status, packageName }: DeprecatedRise): string {
  if (status.status === "retired") return `Retired: ${status.reason}`;
  const successor = successorLabel(status.by);
  return successor.packageName === null || successor.packageName === packageName ? successor.name : `${successor.name} (${successor.packageName})`;
}

function listed(parts: string[]): string {
  return parts.length < 2 ? parts.join("") : `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}`;
}

function summary(components: DeprecatedRise[]): string {
  const named = components.map(({ displayName, rise }) => `${displayName} ${signedCount(rise)}`);
  return listed(named.length > MAX_NAMED ? [...named.slice(0, MAX_NAMED), `${named.length - MAX_NAMED} more`] : named);
}

function changesUrl(dashboardUrl: string, { repoId, scanId }: NewDeprecatedUses): string {
  return hrefWithQuery(`${dashboardUrl.replace(/\/+$/, "")}${repoScanUrl(repoId)}`, [["scan", scanId], ["changed", "true"], ["deprecated", "true"]]);
}

/** The Slack message for the deprecated uses a scan added. It links to the scan's changes when `dashboardUrl` is set. */
export function newDeprecatedUsesMessage(event: NewDeprecatedUses, dashboardUrl: string | null) {
  const { repoId, components } = event;
  const left = components.length - MAX_ROWS;
  const context = [
    ...(left > 0 ? [`${left} more ${left === 1 ? "component" : "components"}`] : []),
    ...(dashboardUrl ? [`<${escapeMrkdwn(changesUrl(dashboardUrl, event))}|View changes>`] : []),
  ];
  return {
    text: escapeMrkdwn(`New deprecated uses in ${repoId}: ${summary(components)}`),
    blocks: [
      { type: "section", text: { type: "mrkdwn", text: `*New deprecated uses in ${escapeMrkdwn(repoId)}*` } },
      {
        type: "table",
        column_settings: [{ align: "left" }, { align: "right" }, { align: "right" }, { align: "left", is_wrapped: true }],
        rows: [
          ["Component", "New", "Uses", "Use instead"].map(rawText),
          ...components.slice(0, MAX_ROWS).map(component => [
            boldText(component.displayName),
            rawText(signedCount(component.rise)),
            rawText(component.uses.toLocaleString()),
            rawText(cut(useInstead(component), MAX_USE_INSTEAD)),
          ]),
        ],
      },
      ...(context.length > 0 ? [{ type: "context", elements: [{ type: "mrkdwn", text: context.join(" · ") }] }] : []),
    ],
    unfurl_links: false,
    unfurl_media: false,
  };
}
