import { notFound } from "next/navigation";
import { getStorage } from "@/lib/storage";
import { readModelPage, readModelTitle } from "@/lib/read-model-page";
import { ReadModelState, SkippedScansNotice } from "@/components/read-model-state";
import { RememberPage } from "@/components/nav/remember-page";
import { CrossRepoHeader } from "@/components/components-tab/cross-repo-header";
import { CrossRepoUsedInTable } from "@/components/components-tab/cross-repo-used-in-table";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ componentId: string }> }) {
  const { componentId } = await params;
  const page = await readModelPage(getStorage(), snapshot => snapshot.getCrossRepoComponent(decodeURIComponent(componentId)));
  if (page.state !== "ready") return { title: readModelTitle(page.state) };
  const detail = page.value;
  if (!detail) notFound();
  return { title: detail.displayName };
}

export default async function CrossRepoComponentPage({
  params,
}: {
  params: Promise<{ componentId: string }>;
}) {
  const { componentId } = await params;
  const page = await readModelPage(getStorage(), snapshot => snapshot.getCrossRepoComponent(decodeURIComponent(componentId)));
  if (page.state !== "ready") return <ReadModelState {...page} />;
  const detail = page.value;
  if (!detail) notFound();

  return (
    <div className="space-y-6">
      <RememberPage type="component" id={detail.componentId} name={detail.displayName} />
      <CrossRepoHeader detail={detail} />
      <SkippedScansNotice fallbacks={page.fallbacks} />
      <section aria-labelledby="used-in">
        <h2 id="used-in" className="text-base font-semibold">Used in</h2>
        <CrossRepoUsedInTable componentId={detail.componentId} usages={detail.usages} />
      </section>
    </div>
  );
}
