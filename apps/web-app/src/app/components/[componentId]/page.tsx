import { notFound, redirect } from "next/navigation";
import { plural } from "@scoutui/web-shared/client";
import { getStorage } from "@/lib/storage";
import { readModelPage, readModelTitle } from "@/lib/read-model-page";
import { ReadModelState, SkippedScansNotice } from "@/components/read-model-state";
import { RememberPage } from "@/components/nav/remember-page";
import { PackageConsumersTable } from "@/components/packages/package-consumers-table";
import { PageHeader } from "@/components/ui/page-header";
import { componentHref } from "@/lib/component-href";
import { componentAcrossReposHref } from "@/lib/package-facets";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ componentId: string }> };

async function read({ params }: Props) {
  const { componentId } = await params;
  return readModelPage(getStorage(), snapshot => snapshot.getCrossRepoComponent(decodeURIComponent(componentId)));
}

export async function generateMetadata(props: Props) {
  const page = await read(props);
  if (page.state !== "ready") return { title: readModelTitle(page.state) };
  if (!page.value) notFound();
  return { title: page.value.displayName };
}

/**
 * Sends a component's address to its page in the one repo that has it, or to its row on its package's page. Repos can
 * link a tag to different packages, or to none: it goes to the package of the repo with the most uses that links it,
 * and a tag no repo links has no package page, so its repos are listed here.
 */
export default async function ComponentAddressPage(props: Props) {
  const page = await read(props);
  if (page.state !== "ready") return <ReadModelState {...page} />;
  const detail = page.value;
  if (!detail) notFound();
  const { componentId, displayName, usages } = detail;
  const [only, ...others] = usages;
  if (only && others.length === 0) redirect(componentHref(only.repoId, componentId));
  const packageName = usages.find(u => u.packageName !== null)?.packageName ?? null;
  if (packageName !== null) redirect(componentAcrossReposHref({ componentId, packageName }));

  return (
    <div className="space-y-6">
      <RememberPage type="component" id={componentId} name={displayName} />
      <PageHeader
        crumbs={[{ href: "/packages", label: "Packages" }]}
        title={displayName}
        meta={<><span>No package</span><span>{plural(usages.length, "repo")}</span><span>{plural(detail.totalOccurrences, "use")}</span></>}
      />
      <SkippedScansNotice fallbacks={page.fallbacks} />
      <section aria-label="Used in">
        <h2 className="text-base font-semibold">Used in</h2>
        <PackageConsumersTable cells={usages} of={{ componentId }} />
      </section>
    </div>
  );
}
