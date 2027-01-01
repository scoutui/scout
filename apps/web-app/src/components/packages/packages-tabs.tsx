"use client";
import type { ReactNode } from "react";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { useQuerySyncedState } from "@/lib/use-query-synced-state";

type PackagesTab = "packages" | "tags";

const parseTab = (q: string): PackagesTab => (q === "tags" ? "tags" : "packages");
const serializeTab = (tab: PackagesTab) => (tab === "packages" ? "" : tab);

/** For what a panel starts with: beside the tabs, which sit at the start of its first row from `sm`. */
export const BESIDE_TABS = "sm:ps-42";

export function PackagesTabs({ packages, tags }: { packages: ReactNode; tags: ReactNode }) {
  const [tab, setTab] = useQuerySyncedState(parseTab, serializeTab, "tab");

  return (
    <Tabs value={tab} onValueChange={(v) => setTab(v as PackagesTab)} className="relative -mt-2 sm:-mt-3">
      <TabsList isSwitch className="z-1 w-full sm:absolute sm:start-0 sm:top-0 sm:w-38">
        <TabsTrigger value="packages">Packages</TabsTrigger>
        <TabsTrigger value="tags">Tags</TabsTrigger>
      </TabsList>
      {/* Panels are not Tab stops: their focusable content (search, links) handles focus. */}
      <TabsContent value="packages" tabIndex={-1} className="max-sm:pt-2">{packages}</TabsContent>
      <TabsContent value="tags" tabIndex={-1} className="max-sm:pt-2">{tags}</TabsContent>
    </Tabs>
  );
}
