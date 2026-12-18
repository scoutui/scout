import { Fragment } from "react";
import { redirect } from "next/navigation";
import { Notifications } from "@/components/settings/notifications";
import { PeopleTable } from "@/components/settings/people-table";
import { SettingsTabs } from "@/components/settings/settings-tabs";
import { EmptyState } from "@/components/ui/empty-state";
import { getPool } from "@/db/client";
import { can, ROLE_NAMES, type Role } from "@/lib/access";
import { formatAbsoluteUtc } from "@/lib/format-absolute";
import { identify } from "@/lib/identity";
import { listDestinations } from "@/lib/notification-destinations";
import { listPeople, listRoleChanges, type RoleChange } from "@/lib/people";
import { relativeTime } from "@/lib/relative-time";
import { listRemovals, type Removal } from "@/lib/scan-removal";
import { getStorage } from "@/lib/storage";
import { PageHeader } from "@/components/ui/page-header";

export const dynamic = "force-dynamic";
export const metadata = { title: "Settings" };

const ARTICLE: Record<Role, string> = { viewer: "a", editor: "an", admin: "an" };

const AUDIT_LOG_LENGTH = 20;

const ROLE_SUMMARY: ReadonlyArray<readonly [Role, string]> = [
  ["viewer", "Repos, packages, migrations and shared charts"],
  ["editor", "Also uploads scans, makes charts, edits migrations and tags"],
  ["admin", "Also manages people, notifications, every chart, scans and repos"],
];

function changeLine({ actorEmail, subjectEmail, toRole }: RoleChange): string {
  if (toRole === null) return `${actorEmail} removed ${subjectEmail}`;
  return `${actorEmail} made ${subjectEmail} ${ARTICLE[toRole]} ${ROLE_NAMES[toRole]}`;
}

function removalLine({ actorEmail, repoId, commitSha }: Removal): string {
  if (commitSha === null) return `${actorEmail} deleted ${repoId}`;
  return `${actorEmail} removed a scan of ${repoId} (${commitSha.slice(0, 7)})`;
}

export default async function SettingsPage() {
  const identity = await identify({ browser: true });
  if (identity?.kind === "guest") redirect("/repos");
  if (identity?.kind !== "person" || !can(identity, "manage-people")) {
    return <EmptyState titleAs="h1" title="Only Admins can see settings. Ask an Admin for access." />;
  }
  const [people, changes, removals, destinations, repoIds] = await Promise.all([
    listPeople(identity.userId), listRoleChanges(AUDIT_LOG_LENGTH), listRemovals(getPool(), AUDIT_LOG_LENGTH), listDestinations(),
    getStorage().listRepoIds(),
  ]);
  const auditLog = [
    ...changes.map((change) => ({ id: change.id, at: change.changedAt, line: changeLine(change) })),
    ...removals.map((removal) => ({ id: removal.id, at: removal.removedAt, line: removalLine(removal) })),
  ].sort((a, b) => b.at.localeCompare(a.at)).slice(0, AUDIT_LOG_LENGTH);

  return (
    <div className="max-w-190 space-y-6">
      <PageHeader title="Settings" />
      <SettingsTabs
        sendFailed={destinations.some(({ failedAt }) => failedAt !== null)}
        people={
          <div className="space-y-3">
            <dl className="grid max-w-prose grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1">
              {ROLE_SUMMARY.map(([role, summary]) => (
                <Fragment key={role}>
                  <dt className="font-medium">{ROLE_NAMES[role]}</dt>
                  <dd className="text-muted-foreground">{summary}</dd>
                </Fragment>
              ))}
            </dl>
            <PeopleTable people={people} />
            <p className="max-w-prose text-muted-foreground">Removing someone signs them out everywhere.</p>
          </div>
        }
        notifications={<Notifications destinations={destinations} repoIds={repoIds} />}
        auditLog={auditLog.length === 0 ? (
          <p className="text-muted-foreground">No changes</p>
        ) : (
          <ul className="space-y-2">
            {auditLog.map((entry) => (
              <li key={entry.id} className="wrap-anywhere">
                {entry.line}
                <span className="text-muted-foreground">
                  {" · "}
                  <span title={formatAbsoluteUtc(entry.at)} className="whitespace-nowrap">{relativeTime(entry.at)}</span>
                </span>
              </li>
            ))}
          </ul>
        )}
      />
    </div>
  );
}
