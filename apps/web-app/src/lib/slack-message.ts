import { parseGitRemote, type ParsedRemote } from "@scoutui/scan-format/git-remote";
import { plural } from "@scoutui/web-shared/client";
import { componentHref } from "@/lib/component-href";
import { successorLabel } from "@/lib/governance-map";
import type { ComparedScans } from "@/lib/compared-scans";
import type { FinishedMigrations } from "@/lib/finished-migrations";
import type { DeprecatedRise, NewDeprecatedUses } from "@/lib/new-deprecated-uses";
import type { NotificationReport } from "@/lib/notification-messages";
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

function nameCell({ displayName }: { displayName: string }) {
  return richText([{ type: "text", text: cut(displayName, MAX_NAME), style: { bold: true } }]);
}

function linkText(text: string, url: string | null) {
  return url ? { type: "link", url, text } : { type: "text", text };
}

function useInstead({ status, packageName }: Pick<DeprecatedRise, "status" | "packageName">): string {
  if (status.status === "retired") return `Retired: ${status.reason}`;
  const successor = successorLabel(status.by);
  return successor.packageName === null || successor.packageName === packageName ? successor.name : `${successor.name} (${successor.packageName})`;
}

/** The first three of `named` and a count of the rest, as a list in words. */
function namedList(named: string[]): string {
  return new Intl.ListFormat("en-GB").format(named.length > MAX_NAMED ? [...named.slice(0, MAX_NAMED), `${named.length - MAX_NAMED} more`] : named);
}

function heading(text: string) {
  return { type: "section", text: { type: "mrkdwn", text: `*${escapeMrkdwn(text)}*`, verbatim: true } };
}

/** A mrkdwn link to `url` labelled `label`, with `url` written so it can't end the link early. */
function mrkdwnLink(url: string, label: string): string {
  return `<${escapeMrkdwn(url).replaceAll("|", "%7C")}|${label}>`;
}

function changesUrl(dashboardUrl: string, { repoId, scanId }: ComparedScans): string {
  return hrefWithQuery(`${dashboardUrl}${repoScanUrl(repoId)}`, [["scan", scanId], ["changed", "true"], ["deprecated", "true"]]);
}

/** A line with how many `noun`s the table leaves out, then links to the scan's changes and commits; nothing when there's none of them. */
function contextBlocks(event: ComparedScans, remote: ParsedRemote | null, rows: number, noun: string, dashboardUrl: string | null) {
  const commitsUrl = compareCommitsUrl(remote, event.baselineCommit, event.commit);
  const left = rows - MAX_ROWS;
  const context = [
    ...(left > 0 ? [`${left} more ${left === 1 ? noun : `${noun}s`}`] : []),
    ...(dashboardUrl ? [mrkdwnLink(changesUrl(dashboardUrl, event), "View changes")] : []),
    ...(commitsUrl ? [mrkdwnLink(commitsUrl, "View commits")] : []),
  ];
  return context.length > 0 ? [{ type: "context", elements: [{ type: "mrkdwn", text: context.join(" · ") }] }] : [];
}

/** `dashboardUrl` without the slashes it ends with, or null when it isn't set. */
function dashboardBase(dashboardUrl: string | null): string | null {
  return dashboardUrl?.replace(/\/+$/, "") || null;
}

/**
 * Each file's name, linked to the file at the scan's commit; more than ten files are a count, linked to the page of the
 * migration's component whose uses rose most.
 */
function filesCell(
  paths: string[], { repoId, commit }: NewDeprecatedUses, { topComponentId }: DeprecatedRise, remote: ParsedRemote | null, dashboardUrl: string | null,
) {
  if (paths.length > MAX_FILES) {
    return richText([linkText(plural(paths.length, "file"), dashboardUrl ? `${dashboardUrl}${componentHref(repoId, topComponentId)}` : null)]);
  }
  return richText(paths.flatMap((path, index) => [
    ...(index > 0 ? [{ type: "text", text: "\n" }] : []),
    linkText(cut(path.slice(path.lastIndexOf("/") + 1), MAX_NAME), sourceFileUrl(remote, commit, path)),
  ]));
}

/** A collapsed table of the files with new uses of each listed migration's components, or nothing when none has any. */
function filesBlocks(
  event: NewDeprecatedUses, files: ReadonlyMap<string, string[]>, remote: ParsedRemote | null, dashboardUrl: string | null,
) {
  const rows = event.migrations.slice(0, MAX_ROWS).flatMap(migration => {
    const paths = files.get(migration.recordId) ?? [];
    return paths.length > 0 ? [{ migration, paths }] : [];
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
        ...rows.map(({ migration, paths }) => [nameCell(migration), filesCell(paths, event, migration, remote, dashboardUrl)]),
      ],
    }],
  }];
}

/**
 * The Slack message for the deprecated uses a scan added, with `files`, by record id, where the uses of each listed
 * migration's components went up. It links to the scan's changes when `dashboardUrl` is set, and to its commits when the
 * repo has a remote.
 */
export function newDeprecatedUsesMessage(event: NewDeprecatedUses, files: ReadonlyMap<string, string[]>, dashboardUrl: string | null) {
  const { repoId, migrations } = event;
  const baseUrl = dashboardBase(dashboardUrl);
  const remote = parseGitRemote(event.gitRemote);
  return {
    text: escapeMrkdwn(`New deprecated uses in ${repoId}: ${namedList(migrations.map(({ displayName, rise }) => `${displayName} ${signedCount(rise)}`))}`),
    blocks: [
      heading(`New deprecated uses in ${repoId}`),
      {
        type: "table",
        column_settings: [{ align: "left" }, { align: "right" }, { align: "right" }, { align: "left", is_wrapped: true }],
        rows: [
          ["Component", "New", "Uses", "Use instead"].map(rawText),
          ...migrations.slice(0, MAX_ROWS).map(migration => [
            nameCell(migration),
            rawText(signedCount(migration.rise)),
            rawText(migration.uses.toLocaleString()),
            rawText(cut(useInstead(migration), MAX_USE_INSTEAD)),
          ]),
        ],
      },
      ...filesBlocks(event, files, remote, baseUrl),
      ...contextBlocks(event, remote, migrations.length, "component", baseUrl),
    ],
    unfurl_links: false,
    unfurl_media: false,
  };
}

/**
 * The Slack message for the migrations a scan finished. It links to the scan's changes when `dashboardUrl` is set, and
 * to its commits when the repo has a remote.
 */
export function finishedMigrationsMessage(event: FinishedMigrations, dashboardUrl: string | null) {
  const { repoId, migrations } = event;
  return {
    text: escapeMrkdwn(`Finished migrations in ${repoId}: ${namedList(migrations.map(({ displayName }) => displayName))}`),
    blocks: [
      heading(`Finished migrations in ${repoId}`),
      {
        type: "table",
        column_settings: [{ align: "left" }, { align: "right" }, { align: "left", is_wrapped: true }],
        rows: [
          ["Component", "Uses before", "Use instead"].map(rawText),
          ...migrations.slice(0, MAX_ROWS).map(migration => [
            nameCell(migration),
            rawText(migration.usesBefore.toLocaleString()),
            rawText(cut(useInstead(migration), MAX_USE_INSTEAD)),
          ]),
        ],
      },
      ...contextBlocks(event, parseGitRemote(event.gitRemote), migrations.length, "migration", dashboardBase(dashboardUrl)),
    ],
    unfurl_links: false,
    unfurl_media: false,
  };
}

/** The Slack message for `report`. */
export function slackMessage(report: NotificationReport, dashboardUrl: string | null) {
  switch (report.message) {
    case "new-deprecated-uses":
      return newDeprecatedUsesMessage(report.uses, report.files, dashboardUrl);
    case "finished-migrations":
      return finishedMigrationsMessage(report.migrations, dashboardUrl);
  }
}
