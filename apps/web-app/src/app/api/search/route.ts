import { NextResponse } from "next/server";
import { can } from "@/lib/access";
import { currentStats, rowName, successorLabel } from "@/lib/governance-map";
import { identify } from "@/lib/identity";
import type { SavedLists } from "@/lib/identity-search";
import { getStorage } from "@/lib/storage";

/** The saved charts and migration records the person asking can see, as the top bar's search lists them. */
export async function GET() {
  const { dashboards, governance, registry } = await getStorage().withReadSnapshot(async snapshot => ({
    dashboards: await snapshot.listDashboards(),
    governance: await snapshot.listGovernance(),
    registry: await snapshot.getStoredRegistry(),
  }));
  const identity = await identify({ browser: true });
  const stats = currentStats(governance, registry);
  const lists: SavedLists = {
    charts: dashboards
      .filter((dashboard) => can(identity, "view", { chart: dashboard }))
      .map(({ id, name, config }) => ({ id, name, chartType: config.chartType })),
    records: (can(identity, "view") ? governance : []).map((record) => ({
      id: record.id,
      name: rowName(record),
      packageName: record.targetExport === null ? null : record.targetPackage,
      replacement: record.disposition.kind === "superseded" ? successorLabel(record.disposition.by) : null,
      trackingId: stats[record.id]?.trackingId ?? null,
    })),
  };
  return NextResponse.json(lists);
}
