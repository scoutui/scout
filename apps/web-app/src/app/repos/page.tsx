import { FolderOpen } from "lucide-react";
import { getStorage } from "@/lib/storage";
import { readModelPage } from "@/lib/read-model-page";
import { ReadModelState, SkippedScansNotice } from "@/components/read-model-state";
import { EmptyState } from "@/components/ui/empty-state";
import { FirstScanCta } from "@/components/ui/first-scan-cta";
import { ReposExplorer } from "@/components/repos/repos-explorer";
import { PageHeader } from "@/components/ui/page-header";

export const dynamic = "force-dynamic"; // always re-read storage
export const metadata = { title: "Repos" };

export default async function ReposPage() {
  const page = await readModelPage(getStorage(), snapshot => snapshot.listRepos());
  if (page.state !== "ready") return <ReadModelState {...page} heading={{ title: "Repos" }} />;
  const rows = page.value;

  return (
    <div className="space-y-2">
      <PageHeader title="Repos" titleHidden />
      <SkippedScansNotice fallbacks={page.fallbacks} />
      {rows.length === 0 ? (
        <EmptyState
          icon={<FolderOpen className="size-6" />}
          title="No repos scanned yet."
          description="Repos appear here once a scan is uploaded."
          action={<FirstScanCta />}
        />
      ) : (
        /* No key needed: the explorer reads its search from the live URL
           through useQueryParamsState. */
        <ReposExplorer rows={rows} now={new Date()} />
      )}
    </div>
  );
}
