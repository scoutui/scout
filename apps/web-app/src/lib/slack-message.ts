import { plural } from "@scoutui/web-shared/client";
import type { ComparedScans } from "@/lib/compared-scans";
import type { FinishedMigrations } from "@/lib/finished-migrations";
import type { DeprecatedRise, NewDeprecatedUses } from "@/lib/new-deprecated-uses";
import type { NotificationReport } from "@/lib/notification-messages";
import { closingLinks, cut, type LinkedText, MAX_ROWS, newUsesFiles, useInstead } from "@/lib/notification-text";
import { signedCount } from "@/lib/scan-diff-view";
import { dashboardBase } from "@/lib/scan-links";

const MAX_NAMED = 3;
const MAX_USE_INSTEAD = 200;
const MAX_NAME = 60;

/** `text` with the characters Slack's mrkdwn reads as markup written as entities. */
function escapeMrkdwn(text: string): string {
  return text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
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

function linkText({ text, url }: LinkedText) {
  return url ? { type: "link", url, text } : { type: "text", text };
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

/** A line with how many migrations the table leaves out, then links to the scan's changes and commits; nothing when there's none of them. */
function contextBlocks(event: ComparedScans, migrations: number, dashboardUrl: string | null) {
  const text = closingLinks(event, migrations, dashboardUrl).map(({ text, url }) => (url ? mrkdwnLink(url, text) : text)).join(" · ");
  return text ? [{ type: "context", elements: [{ type: "mrkdwn", text }] }] : [];
}

/** The names of the files with new uses of a migration's components on a line each, or how many there are. */
function filesCell(paths: string[], event: NewDeprecatedUses, migration: DeprecatedRise, dashboardUrl: string | null) {
  const { names, count } = newUsesFiles(paths, event, migration, dashboardUrl);
  if (names === null) return richText([linkText(count)]);
  return richText(names.flatMap(({ text, url }, index) => [
    ...(index > 0 ? [{ type: "text", text: "\n" }] : []),
    linkText({ text: cut(text, MAX_NAME), url }),
  ]));
}

/** A collapsed table of the files with new uses of each listed migration's components, or nothing when none has any. */
function filesBlocks(event: NewDeprecatedUses, files: ReadonlyMap<string, string[]>, dashboardUrl: string | null) {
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
        ["Name", "Files"].map(rawText),
        ...rows.map(({ migration, paths }) => [nameCell(migration), filesCell(paths, event, migration, dashboardUrl)]),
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
  return {
    text: escapeMrkdwn(`New deprecated uses in ${repoId}: ${namedList(migrations.map(({ displayName, rise }) => `${displayName} ${signedCount(rise)}`))}`),
    blocks: [
      heading(`New deprecated uses in ${repoId}`),
      {
        type: "table",
        column_settings: [{ align: "left" }, { align: "right" }, { align: "left", is_wrapped: true }],
        rows: [
          ["Name", "Uses", "Use instead"].map(rawText),
          ...migrations.slice(0, MAX_ROWS).map(migration => [
            nameCell(migration),
            rawText(`${migration.uses.toLocaleString()} (${signedCount(migration.rise)})`),
            rawText(cut(useInstead(migration), MAX_USE_INSTEAD)),
          ]),
        ],
      },
      ...filesBlocks(event, files, baseUrl),
      ...contextBlocks(event, migrations.length, baseUrl),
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
          ["Name", "Uses before", "Use instead"].map(rawText),
          ...migrations.slice(0, MAX_ROWS).map(migration => [
            nameCell(migration),
            rawText(migration.usesBefore.toLocaleString()),
            rawText(cut(useInstead(migration), MAX_USE_INSTEAD)),
          ]),
        ],
      },
      ...contextBlocks(event, migrations.length, dashboardBase(dashboardUrl)),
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

/** The Slack message for the example `report`, without links, under a line saying it's a test. */
export function slackTestMessage(report: NotificationReport) {
  const { blocks, ...example } = slackMessage(report, null);
  const heading = { type: "context", elements: [{ type: "mrkdwn", text: "Test message with example data" }] };
  return { ...example, text: "Test message from Scout", blocks: [heading, ...blocks] };
}
