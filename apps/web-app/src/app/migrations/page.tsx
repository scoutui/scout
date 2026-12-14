import { getPool } from "@/db/client";
import { getStorage } from "@/lib/storage";
import { chartResultsNotice } from "@/lib/read-model-progress";
import { progressLabel } from "@/lib/governance-map";
import { ChartResultsState } from "@/components/read-model-state";
import { GovernanceManager } from "@/components/governance/governance-manager";
import { can } from "@/lib/access";
import { identify } from "@/lib/identity";

export const dynamic = "force-dynamic";
export const metadata = { title: "Migrations" };

export default async function MigrationsPage() {
  const canEdit = can(await identify({ browser: true }), "edit");
  const { records, authors, registry, tracking } = await getStorage().withReadSnapshot(async snapshot => ({
    records: await snapshot.listGovernance(),
    authors: canEdit ? await snapshot.listGovernanceAuthors() : {},
    registry: await snapshot.getStoredRegistry(),
    tracking: await snapshot.getStoredTracking({ kind: "all" }),
  }));
  const sources = registry?.sources ?? [];
  const editedSinceResults = new Set(
    registry ? records.filter((r) => new Date(r.updatedAt) > new Date(registry.snapshotAt)).map((r) => r.id) : [],
  );
  const stats = Object.fromEntries(Object.entries(registry?.stats ?? {}).filter(([id]) => !editedSinceResults.has(id)));
  const notice = await chartResultsNotice(getPool(), registry !== null);

  const countOf = (s: "active" | "complete" | "unseen") =>
    Object.values(stats).filter((x) => x.status === s).length;
  const active = countOf("active");
  const complete = countOf("complete");
  const unseen = countOf("unseen");

  return (
    <GovernanceManager
      canEdit={canEdit}
      records={records}
      sources={sources}
      stats={stats}
      tracking={tracking ?? []}
      summary={registry ? progressLabel({ inProgress: active, complete, unseen }) : null}
      authors={authors}
      notice={notice ? <ChartResultsState notice={notice} besideNumbers={registry !== null} /> : null}
      sourcesUnavailable={registry ? null : (notice?.unavailable?.state ?? "preparing")}
    />
  );
}
