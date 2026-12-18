import { parseGitRemote } from "@scoutui/scan-format/git-remote";
import { plural } from "@scoutui/web-shared/client";
import type { ComparedScans } from "@/lib/compared-scans";
import { componentHref } from "@/lib/component-href";
import { successorLabel } from "@/lib/governance-map";
import type { DeprecatedRise } from "@/lib/new-deprecated-uses";
import { changesUrl } from "@/lib/scan-links";
import { compareCommitsUrl, sourceFileUrl } from "@/lib/source-link";

/** How many migrations a chat message lists. */
export const MAX_ROWS = 10;
const MAX_FILES = 10;

/** `text` cut to `max` characters, with an ellipsis when some are left out. */
export function cut(text: string, max: number): string {
  const characters = [...text];
  return characters.length > max ? `${characters.slice(0, max - 1).join("")}…` : text;
}

/** Text to show in a message, linked to `url` unless it's null. */
export type LinkedText = { text: string; url: string | null };

/** What to use instead of a deprecated component, with its package when that's another one, or why it was retired. */
export function useInstead({ status, packageName }: Pick<DeprecatedRise, "status" | "packageName">): string {
  if (status.status === "retired") return `Retired: ${status.reason}`;
  const successor = successorLabel(status.by);
  return successor.packageName === null || successor.packageName === packageName ? successor.name : `${successor.name} (${successor.packageName})`;
}

/**
 * The files at `paths` with new uses of a migration's components: each one's name, linked to the file at the scan's
 * commit, or null when there are more than ten, and their count, linked to the page of the component whose uses rose most.
 */
export function newUsesFiles(
  paths: string[], { repoId, commit, gitRemote }: ComparedScans, { topComponentId }: DeprecatedRise, dashboardUrl: string | null,
): { names: LinkedText[] | null; count: LinkedText } {
  const remote = parseGitRemote(gitRemote);
  return {
    names: paths.length > MAX_FILES ? null : paths.map((path) => ({ text: path.slice(path.lastIndexOf("/") + 1), url: sourceFileUrl(remote, commit, path) })),
    count: { text: plural(paths.length, "file"), url: dashboardUrl ? `${dashboardUrl}${componentHref(repoId, topComponentId)}` : null },
  };
}

/**
 * What a chat message about `migrations` migrations ends with: how many it leaves out, then links to the scan's changes
 * and commits. Empty when there's none of them.
 */
export function closingLinks(event: ComparedScans, migrations: number, dashboardUrl: string | null): LinkedText[] {
  const commitsUrl = compareCommitsUrl(parseGitRemote(event.gitRemote), event.baselineCommit, event.commit);
  const left = migrations - MAX_ROWS;
  return [
    ...(left > 0 ? [{ text: `${left} more ${left === 1 ? "migration" : "migrations"}`, url: null }] : []),
    ...(dashboardUrl ? [{ text: "View changes", url: changesUrl(dashboardUrl, event) }] : []),
    ...(commitsUrl ? [{ text: "View commits", url: commitsUrl }] : []),
  ];
}
