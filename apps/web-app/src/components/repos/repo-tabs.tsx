"use client";
import type { ReactNode } from "react";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { useQuerySyncedState } from "@/lib/use-query-synced-state";
import { usePlatformShown } from "@/lib/platform-components";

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
  platformCount = 0,
  migrationCount,
}: {
  components: ReactNode;
  migrations: ReactNode;
  componentCount?: number | null;
  /** How many of `componentCount` are platform components, which the count leaves out while they are hidden. */
  platformCount?: number;
  migrationCount?: number | null;
}) {
  const [tab, setTab] = useQuerySyncedState(parseTab, serializeTab, "tab");
  const [platformShown] = usePlatformShown();
  const shownCount = componentCount === null || componentCount === undefined || platformShown ? componentCount : componentCount - platformCount;

  return (
    <Tabs value={tab} onValueChange={(v) => setTab(v as RepoTab)}>
      <TabsList>
        <TabsTrigger value="components">Components<Count n={shownCount} /></TabsTrigger>
        <TabsTrigger value="migrations">Migrations<Count n={migrationCount} /></TabsTrigger>
      </TabsList>
      {/* Panels are not Tab stops: their focusable content (search, links) handles focus. */}
      <TabsContent value="components" tabIndex={-1}>{components}</TabsContent>
      <TabsContent value="migrations" tabIndex={-1}>{migrations}</TabsContent>
    </Tabs>
  );
}
