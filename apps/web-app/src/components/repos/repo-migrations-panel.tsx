import Link from "next/link";
import { SearchX } from "lucide-react";
import { PAGE_ICONS } from "@/components/nav/page-icons";
import type { GovernanceRecord, GovernanceTracking } from "@scoutui/web-shared";
import { ReadModelState } from "@/components/read-model-state";
import type { ReadModelUnavailable } from "@/lib/read-model-state";
import { EmptyState } from "@/components/ui/empty-state";
import { RepoMigrationTable } from "@/components/governance/migration-table";

export function RepoMigrationsPanel({ repoId, records, tracking, notice, canEdit }: {
  repoId: string;
  records: GovernanceRecord[];
  tracking: GovernanceTracking[] | null;
  notice: ReadModelUnavailable | null;
  canEdit: boolean;
}) {
  const entries = tracking ?? [];
  const [only] = entries;
  const unused = entries.length > 0 && entries.every((t) => t.coverage.total === 0);

  return (
    <div className="space-y-8">
      {notice === null && entries.length === 0 ? (
        <EmptyState
          icon={<PAGE_ICONS.migration className="size-6" />}
          title="No migrations or retirements tracked yet."
          description={canEdit ? "Mark a component as replaced or retired on the Migrations page to track its progress here." : undefined}
          action={
            canEdit ? (
              <Link href="/migrations" className="text-sm text-foreground underline-offset-4 hover:underline">
                Open Migrations
              </Link>
            ) : undefined
          }
        />
      ) : (
        <>
          {notice ? <ReadModelState {...notice} embedded besideNumbers={entries.length > 0} /> : null}
          {unused ? (
            <EmptyState
              icon={<SearchX className="size-6" />}
              title={`No scan of this repo has found a use of ${entries.length === 1 && only ? only.fromLabel : "a replaced component"}, so there's nothing to migrate.`}
            />
          ) : tracking ? (
            <RepoMigrationTable repoId={repoId} records={records} tracking={tracking} />
          ) : null}
        </>
      )}
    </div>
  );
}
