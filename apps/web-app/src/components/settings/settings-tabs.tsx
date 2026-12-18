"use client";
import type { ReactNode } from "react";
import { AlertTriangle } from "lucide-react";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { useQuerySyncedState } from "@/lib/use-query-synced-state";

type SettingsTab = "people" | "notifications" | "audit-log";

const parseTab = (q: string): SettingsTab => (q === "notifications" || q === "audit-log" ? q : "people");
const serializeTab = (tab: SettingsTab) => (tab === "people" ? "" : tab);

/** The Settings page's tabs. `sendFailed` marks Notifications when a channel's or webhook's last message couldn't be sent. */
export function SettingsTabs({ people, notifications, auditLog, sendFailed }: {
  people: ReactNode; notifications: ReactNode; auditLog: ReactNode; sendFailed: boolean;
}) {
  const [tab, setTab] = useQuerySyncedState(parseTab, serializeTab, "tab");

  return (
    <Tabs value={tab} onValueChange={(v) => setTab(v as SettingsTab)}>
      <TabsList variant="line" aria-label="Settings">
        <TabsTrigger value="people">People</TabsTrigger>
        <TabsTrigger value="notifications">
          Notifications
          {sendFailed ? <AlertTriangle role="img" aria-label="Couldn't send a message" className="size-3.5 text-destructive" /> : null}
        </TabsTrigger>
        <TabsTrigger value="audit-log">Audit log</TabsTrigger>
      </TabsList>
      {/* Only the audit log is a Tab stop: the other panels' buttons handle focus. */}
      <TabsContent value="people" tabIndex={-1} className="pt-4">{people}</TabsContent>
      <TabsContent value="notifications" tabIndex={-1} className="pt-4">{notifications}</TabsContent>
      <TabsContent value="audit-log" tabIndex={0} className="pt-4">{auditLog}</TabsContent>
    </Tabs>
  );
}
