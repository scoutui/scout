import { parseGitRemote } from "@scoutui/scan-format/git-remote";
import type { ComparedScans } from "@/lib/compared-scans";
import type { FinishedMigration } from "@/lib/finished-migrations";
import type { DeprecatedRise } from "@/lib/new-deprecated-uses";
import type { NotificationReport } from "@/lib/notification-messages";
import { changesUrl, dashboardBase } from "@/lib/scan-links";
import { compareCommitsUrl } from "@/lib/source-link";

const MAX_FILES = 100;

function identity({ recordId, displayName, packageName }: DeprecatedRise | FinishedMigration) {
  return { id: recordId, package: packageName, name: displayName === packageName ? null : displayName };
}

function outcome({ status }: DeprecatedRise | FinishedMigration) {
  if (status.status === "retired") return { status: status.status, reason: status.reason };
  return { status: status.status, replacement: { package: status.by.packageName, name: status.by.exportName ?? null } };
}

/** The first 100 of a migration's files with new uses and how many there are, or null for both when they couldn't be read. */
function changedFiles(paths: string[] | undefined) {
  return { files: paths?.slice(0, MAX_FILES) ?? null, fileCount: paths?.length ?? null };
}

function scanData(scans: ComparedScans, dashboardUrl: string | null) {
  const baseUrl = dashboardBase(dashboardUrl);
  return {
    repo: scans.repoId,
    commit: scans.commit,
    previousCommit: scans.baselineCommit,
    changesUrl: baseUrl && changesUrl(baseUrl, scans),
    commitsUrl: compareCommitsUrl(parseGitRemote(scans.gitRemote), scans.baselineCommit, scans.commit),
  };
}

function event(report: NotificationReport, dashboardUrl: string | null) {
  switch (report.message) {
    case "new-deprecated-uses":
      return {
        type: "deprecated_uses.increased",
        data: {
          ...scanData(report.uses, dashboardUrl),
          migrations: report.uses.migrations.map((migration) => ({
            ...identity(migration), uses: migration.uses, newUses: migration.rise, ...changedFiles(report.files.get(migration.recordId)), ...outcome(migration),
          })),
        },
      };
    case "finished-migrations":
      return {
        type: "migrations.finished",
        data: {
          ...scanData(report.migrations, dashboardUrl),
          migrations: report.migrations.migrations.map((migration) => ({ ...identity(migration), usesBefore: migration.usesBefore, ...outcome(migration) })),
        },
      };
  }
}

/**
 * What a webhook is sent for `report`, about something that happened at `at`. `changesUrl` is null without a
 * `dashboardUrl`, and `commitsUrl` when the repo has no remote. A test message has `test: true`.
 */
export function webhookPayload(report: NotificationReport, { at, test, dashboardUrl }: { at: Date; test: boolean; dashboardUrl: string | null }) {
  const { type, data } = event(report, dashboardUrl);
  return { type, timestamp: at.toISOString(), ...(test ? { test } : {}), data };
}
