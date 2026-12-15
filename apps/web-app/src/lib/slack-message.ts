import { parseGitRemote, type ParsedRemote } from "@scoutui/scan-format/git-remote";
import { plural } from "@scoutui/web-shared/client";
import { componentHref } from "@/lib/component-href";
import { successorLabel } from "@/lib/governance-map";
import type { DeprecatedRise, NewDeprecatedUses } from "@/lib/new-deprecated-uses";
import { hrefWithQuery } from "@/lib/query-string";
import { signedCount } from "@/lib/scan-diff-view";
import { repoScanUrl } from "@/lib/scan-jobs";
import { compareCommitsUrl, sourceFileUrl } from "@/lib/source-link";

const MAX_ROWS = 10;
const MAX_NAMED = 3;
const MAX_USE_INSTEAD = 200;
const MAX_FILES = 10;
const MAX_NAME = 60;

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

function richText(elements: object[]) {
  return { type: "rich_text", elements: [{ type: "rich_text_section", elements }] };
}

function nameCell({ displayName }: DeprecatedRise) {
  return richText([{ type: "text", text: cut(displayName, MAX_NAME), style: { bold: true } }]);
}

function linkText(text: string, url: string | null) {
  return url ? { type: "link", url, text } : { type: "text", text };
}

function useInstead({ status, packageName }: DeprecatedRise): string {
  if (status.status === "retired") return `Retired: ${status.reason}`;
  const successor = successorLabel(status.by);
  return successor.packageName === null || successor.packageName === packageName ? successor.name : `${successor.name} (${successor.packageName})`;
}

function summary(components: DeprecatedRise[]): string {
  const named = components.map(({ displayName, rise }) => `${displayName} ${signedCount(rise)}`);
  return new Intl.ListFormat("en-GB").format(named.length > MAX_NAMED ? [...named.slice(0, MAX_NAMED), `${named.length - MAX_NAMED} more`] : named);
}

/** A mrkdwn link to `url` labelled `label`, with `url` written so it can't end the link early. */
function mrkdwnLink(url: string, label: string): string {
  return `<${escapeMrkdwn(url).replaceAll("|", "%7C")}|${label}>`;
}

function changesUrl(dashboardUrl: string, { repoId, scanId }: NewDeprecatedUses): string {
  return hrefWithQuery(`${dashboardUrl}${repoScanUrl(repoId)}`, [["scan", scanId], ["changed", "true"], ["deprecated", "true"]]);
}

/** Each file's name, linked to the file at the scan's commit; more than ten files are a count, linked to the component's page. */
function filesCell(
  paths: string[], { repoId, commit }: NewDeprecatedUses, { componentId }: DeprecatedRise, remote: ParsedRemote | null, dashboardUrl: string | null,
) {
  if (paths.length > MAX_FILES) {
    return richText([linkText(plural(paths.length, "file"), dashboardUrl ? `${dashboardUrl}${componentHref(repoId, componentId)}` : null)]);
  }
  return richText(paths.flatMap((path, index) => [
    ...(index > 0 ? [{ type: "text", text: "\n" }] : []),
    linkText(cut(path.slice(path.lastIndexOf("/") + 1), MAX_NAME), sourceFileUrl(remote, commit, path)),
  ]));
}

/** A collapsed table of the files with new uses of each listed component, or nothing when none has any. */
function filesBlocks(
  event: NewDeprecatedUses, files: ReadonlyMap<string, string[]>, remote: ParsedRemote | null, dashboardUrl: string | null,
) {
  const rows = event.components.slice(0, MAX_ROWS).flatMap(component => {
    const paths = files.get(component.componentId) ?? [];
    return paths.length > 0 ? [{ component, paths }] : [];
  });
  if (rows.length === 0) return [];
  return [{
    type: "container",
    title: { type: "plain_text", text: `${plural(new Set(rows.flatMap(({ paths }) => paths)).size, "file")} with new uses` },
    is_collapsible: true,
    default_collapsed: true,
    width: "standard",
    child_blocks: [{
      type: "table",
      column_settings: [{ align: "left" }, { align: "left", is_wrapped: true }],
      rows: [
        ["Component", "Files"].map(rawText),
        ...rows.map(({ component, paths }) => [nameCell(component), filesCell(paths, event, component, remote, dashboardUrl)]),
      ],
    }],
  }];
}

/**
 * The Slack message for the deprecated uses a scan added, with `files`, by component id, where each listed component's
 * uses went up. It links to the scan's changes when `dashboardUrl` is set, and to its commits when the repo has a remote.
 */
export function newDeprecatedUsesMessage(event: NewDeprecatedUses, files: ReadonlyMap<string, string[]>, dashboardUrl: string | null) {
  const { repoId, components } = event;
  const baseUrl = dashboardUrl?.replace(/\/+$/, "") || null;
  const remote = parseGitRemote(event.gitRemote);
  const commitsUrl = compareCommitsUrl(remote, event.baselineCommit, event.commit);
  const left = components.length - MAX_ROWS;
  const context = [
    ...(left > 0 ? [`${left} more ${left === 1 ? "component" : "components"}`] : []),
    ...(baseUrl ? [mrkdwnLink(changesUrl(baseUrl, event), "View changes")] : []),
    ...(commitsUrl ? [mrkdwnLink(commitsUrl, "View commits")] : []),
  ];
  return {
    text: escapeMrkdwn(`New deprecated uses in ${repoId}: ${summary(components)}`),
    blocks: [
      { type: "section", text: { type: "mrkdwn", text: `*New deprecated uses in ${escapeMrkdwn(repoId)}*`, verbatim: true } },
      {
        type: "table",
        column_settings: [{ align: "left" }, { align: "right" }, { align: "right" }, { align: "left", is_wrapped: true }],
        rows: [
          ["Component", "New", "Uses", "Use instead"].map(rawText),
          ...components.slice(0, MAX_ROWS).map(component => [
            nameCell(component),
            rawText(signedCount(component.rise)),
            rawText(component.uses.toLocaleString()),
            rawText(cut(useInstead(component), MAX_USE_INSTEAD)),
          ]),
        ],
      },
      ...filesBlocks(event, files, remote, baseUrl),
      ...(context.length > 0 ? [{ type: "context", elements: [{ type: "mrkdwn", text: context.join(" · ") }] }] : []),
    ],
    unfurl_links: false,
    unfurl_media: false,
  };
}
