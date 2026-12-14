"use client";
import type { ReactNode } from "react";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { useQuerySyncedState } from "@/lib/use-query-synced-state";

type PackagesTab = "packages" | "tags";

const parseTab = (q: string): PackagesTab => (q === "tags" ? "tags" : "packages");
const serializeTab = (tab: PackagesTab) => (tab === "packages" ? "" : tab);

export function PackagesTabs({ packages, tags }: { packages: ReactNode; tags: ReactNode }) {
  const [tab, setTab] = useQuerySyncedState(parseTab, serializeTab, "tab");

  return (
    <Tabs value={tab} onValueChange={(v) => setTab(v as PackagesTab)}>
      <TabsList variant="line">
        <TabsTrigger value="packages">Packages</TabsTrigger>
        <TabsTrigger value="tags">Tags</TabsTrigger>
      </TabsList>
      {/* Panels are not Tab stops: their focusable content (search, links) handles focus. */}
      <TabsContent value="packages" tabIndex={-1} className="pt-4">{packages}</TabsContent>
      <TabsContent value="tags" tabIndex={-1} className="pt-4">{tags}</TabsContent>
    </Tabs>
  );
}
