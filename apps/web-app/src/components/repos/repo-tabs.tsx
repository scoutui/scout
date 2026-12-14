"use client";
import type { ReactNode } from "react";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { useQuerySyncedState } from "@/lib/use-query-synced-state";

export type RepoTab = "components" | "migrations";

// `adoption` was the Migrations tab's earlier name; links that use it still open it.
const parseTab = (q: string): RepoTab => (q === "migrations" || q === "adoption" ? "migrations" : "components");
const serializeTab = (tab: RepoTab) => (tab === "components" ? "" : tab);

function Count({ n }: { n: number | null | undefined }) {
  if (n === null || n === undefined) return null;
  return <span className="text-xs tabular-nums text-muted-foreground">{n.toLocaleString()}</span>;
}

export function RepoTabs({
  components,
  migrations,
  componentCount,
  migrationCount,
}: {
  components: ReactNode;
  migrations: ReactNode;
  componentCount?: number | null;
  migrationCount?: number | null;
}) {
  const [tab, setTab] = useQuerySyncedState(parseTab, serializeTab, "tab");

  return (
    <Tabs value={tab} onValueChange={(v) => setTab(v as RepoTab)}>
      <TabsList variant="line">
        <TabsTrigger value="components">Components<Count n={componentCount} /></TabsTrigger>
        <TabsTrigger value="migrations">Migrations<Count n={migrationCount} /></TabsTrigger>
      </TabsList>
      {/* Panels are not Tab stops: their focusable content (search, links) handles focus. */}
      <TabsContent value="components" tabIndex={-1}>{components}</TabsContent>
      <TabsContent value="migrations" tabIndex={-1}>{migrations}</TabsContent>
    </Tabs>
  );
}
