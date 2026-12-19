import { Fragment } from "react";
import { redirect } from "next/navigation";
import { AuditLog } from "@/components/settings/audit-log";
import { Notifications } from "@/components/settings/notifications";
import { PeopleTable } from "@/components/settings/people-table";
import { SettingsTabs } from "@/components/settings/settings-tabs";
import { EmptyState } from "@/components/ui/empty-state";
import { can, ROLE_NAMES, type Role, SETTINGS_REFUSAL } from "@/lib/access";
import { readAuditLog } from "@/lib/audit-log";
import { identify } from "@/lib/identity";
import { listDestinations } from "@/lib/notification-destinations";
import { listPeople } from "@/lib/people";
import { getStorage } from "@/lib/storage";
import { PageHeader } from "@/components/ui/page-header";

export const dynamic = "force-dynamic";
export const metadata = { title: "Settings" };

const ROLE_SUMMARY: ReadonlyArray<readonly [Role, string]> = [
  ["viewer", "Repos, packages, migrations and shared charts"],
  ["editor", "Also uploads scans, makes charts, edits migrations and tags"],
  ["admin", "Also manages people, notifications, every chart, scans and repos"],
];

export default async function SettingsPage() {
  const identity = await identify({ browser: true });
  if (identity?.kind === "guest") redirect("/repos");
  if (identity?.kind !== "person" || !can(identity, "manage-people")) {
    return <EmptyState titleAs="h1" title={SETTINGS_REFUSAL} />;
  }
  const [people, auditLog, destinations, repoIds] = await Promise.all([
    listPeople(identity.userId), readAuditLog(0), listDestinations(), getStorage().listRepoIds(),
  ]);

  const now = new Date();

  return (
    <div className="max-w-240 space-y-6">
      <PageHeader title="Settings" />
      <SettingsTabs
        sendFailed={destinations.some(({ failedAt }) => failedAt !== null)}
        people={
          <div className="space-y-6">
            <dl className="grid max-w-prose grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1">
              {ROLE_SUMMARY.map(([role, summary]) => (
                <Fragment key={role}>
                  <dt className="font-medium">{ROLE_NAMES[role]}</dt>
                  <dd className="text-muted-foreground">{summary}</dd>
                </Fragment>
              ))}
            </dl>
            <div className="space-y-3">
              <PeopleTable people={people} now={now} />
              <p className="max-w-prose text-muted-foreground">Removing someone signs them out everywhere.</p>
            </div>
          </div>
        }
        notifications={<Notifications destinations={destinations} repoIds={repoIds} now={now} />}
        auditLog={<AuditLog key={auditLog.entries[0]?.id} latest={auditLog} />}
      />
    </div>
  );
}
