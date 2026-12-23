import { plural } from "@scoutui/web-shared/client";
import type { ComparedScans } from "@/lib/compared-scans";
import type { FinishedMigration, FinishedMigrations } from "@/lib/finished-migrations";
import type { DeprecatedRise, NewDeprecatedUses } from "@/lib/new-deprecated-uses";
import type { NotificationReport } from "@/lib/notification-messages";
import { closingLinks, cut, type LinkedText, MAX_ROWS, newUsesFiles, useInstead } from "@/lib/notification-text";
import { signedCount } from "@/lib/scan-diff-view";
import { changesUrl, dashboardBase } from "@/lib/scan-links";

const MAX_DESCRIPTION = 4096;
const MAX_REPO = 200;
const MAX_NAME = 60;
const MAX_USE_INSTEAD = 200;

/** The dashboard's orange and green in dark mode. */
const ORANGE = 0xfc993b;
const GREEN = 0x1cc27c;

/** A migration's lines in a message, and its files with new uses: their names, or null when there are too many, and their count. */
type Entry = { lines: string[]; files: { names: string | null; count: LinkedText } | null };

/** `text` on one line and cut to `max` characters, with a backslash before each character Discord reads as Markdown, a mention or the start of a link. */
function plain(text: string, max: number): string {
  const characters = [...text.replaceAll(/\s+/g, " ")].map((character) => (/[\\*_~`|[\]<>:@#]/.test(character) ? `\\${character}` : character));
  if (characters.join("").length <= max) return characters.join("");
  let kept = "";
  for (const character of characters) {
    if (kept.length + character.length >= max) break;
    kept += character;
  }
  return `${kept}…`;
}

/** `text` linked to `url`, with `url` written so it can't end the link early. A link's text stays as it is, because Discord shows backslashes there. */
function maskedLink({ text, url }: LinkedText): string {
  return url ? `[${text}](${url.replaceAll("(", "%28").replaceAll(")", "%29")})` : plain(text, MAX_NAME);
}

/** A migration's name in bold, then what to use instead or why it was retired. */
function migrationLine(migration: DeprecatedRise | FinishedMigration): string {
  const instead = plain(useInstead(migration), MAX_USE_INSTEAD);
  return `**${plain(migration.displayName, MAX_NAME)}**${migration.status.status === "retired" ? ":" : " →"} ${instead}`;
}

/** The files with new uses of a migration's components, or null without any. */
function entryFiles(paths: string[], event: NewDeprecatedUses, migration: DeprecatedRise, dashboardUrl: string | null): Entry["files"] {
  if (paths.length === 0) return null;
  const { names, count } = newUsesFiles(paths, event, migration, dashboardUrl);
  return { names: names?.map(({ text, url }) => maskedLink({ text: cut(text, MAX_NAME), url })).join(", ") ?? null, count };
}

/**
 * The first ten of `entries`, then `closing`, within Discord's 4096 characters. Every entry's files start as their
 * count, linked when all the links fit, and become their names from the first entry on while those fit.
 */
function description(entries: Entry[], closing: string): string {
  const listed = entries.slice(0, MAX_ROWS);
  const write = (files: string[]) =>
    [...listed.map(({ lines }, index) => [...lines, files[index]].filter(Boolean).join("\n")), closing].filter(Boolean).join("\n\n");
  const fits = (files: string[]) => write(files).length <= MAX_DESCRIPTION;
  const linkedCounts = listed.map(({ files }) => (files ? maskedLink(files.count) : ""));
  let shown = fits(linkedCounts) ? linkedCounts : listed.map(({ files }) => files?.count.text ?? "");
  for (const [entry, { files }] of listed.entries()) {
    const names = files?.names;
    if (!names) continue;
    const named = shown.map((line, index) => (index === entry ? names : line));
    if (fits(named)) shown = named;
  }
  return write(shown);
}

/** A message with one embed: `title` and the repo's name, linked to the scan's changes, then `entries` and the closing links. */
function embedMessage(title: string, color: number, event: ComparedScans, entries: Entry[], dashboardUrl: string | null) {
  return {
    embeds: [{
      title: `${title} in ${plain(event.repoId, MAX_REPO)}`,
      ...(dashboardUrl ? { url: changesUrl(dashboardUrl, event) } : {}),
      description: description(entries, closingLinks(event, entries.length, dashboardUrl).map(maskedLink).join(" · ")),
      color,
    }],
    allowed_mentions: { parse: [] },
  };
}

function newDeprecatedUsesMessage(event: NewDeprecatedUses, files: ReadonlyMap<string, string[]>, dashboardUrl: string | null) {
  return embedMessage("New deprecated uses", ORANGE, event, event.migrations.map((migration) => ({
    lines: [migrationLine(migration), `${plural(migration.uses, "use")} (${signedCount(migration.rise)})`],
    files: entryFiles(files.get(migration.recordId) ?? [], event, migration, dashboardUrl),
  })), dashboardUrl);
}

function finishedMigrationsMessage(event: FinishedMigrations, dashboardUrl: string | null) {
  return embedMessage("Finished migrations", GREEN, event, event.migrations.map((migration) => ({
    lines: [migrationLine(migration), `${plural(migration.usesBefore, "use")} before`], files: null,
  })), dashboardUrl);
}

/**
 * The Discord message for `report`. It links to the scan's changes when `dashboardUrl` is set, and to its files and
 * commits when the repo has a remote.
 */
export function discordMessage(report: NotificationReport, dashboardUrl: string | null) {
  const baseUrl = dashboardBase(dashboardUrl);
  switch (report.message) {
    case "new-deprecated-uses":
      return newDeprecatedUsesMessage(report.uses, report.files, baseUrl);
    case "finished-migrations":
      return finishedMigrationsMessage(report.migrations, baseUrl);
  }
}

/** The Discord message for the example `report`, without links, under a line saying it's a test. */
export function discordTestMessage(report: NotificationReport) {
  return { content: "Test message with example data", ...discordMessage(report, null) };
}
