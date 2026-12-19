import { notFound } from "next/navigation";
import { resolveGovernance, resolveTags } from "@scoutui/web-shared";
import { getStorage } from "@/lib/storage";
import { readModelPage } from "@/lib/read-model-page";
import { ReadModelState, SkippedScansNotice } from "@/components/read-model-state";
import { RememberPage } from "@/components/nav/remember-page";
import { PackageDetailHeader } from "@/components/packages/package-detail-header";
import { PackageConsumersTable } from "@/components/packages/package-consumers-table";
import { PackageComponentsTable } from "@/components/packages/package-components-table";
import { can } from "@/lib/access";
import { identify } from "@/lib/identity";
import { cn } from "@/lib/utils";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ packageName: string }> }) {
  const { packageName } = await params;
  const decoded = decodeURIComponent(packageName);
  const page = await readModelPage(getStorage(), snapshot => snapshot.getPackage(decoded));
  if (page.state !== "ready") return { title: decoded };
  const detail = page.value;
  if (!detail) notFound();
  return { title: decoded };
}

export default async function PackageDetailPage({
  params,
}: {
  params: Promise<{ packageName: string }>;
}) {
  const { packageName } = await params;
  // Next.js keeps `%2F` encoded in a single dynamic segment, so a scoped package
  // like `@example/ui` arrives as `%40example%2Fui`: decode before lookup.
  const page = await readModelPage(getStorage(), async snapshot => ({
    pkg: await snapshot.getPackage(decodeURIComponent(packageName)),
    tags: await snapshot.listTags(),
    governance: await snapshot.listGovernance(),
  }));
  if (page.state !== "ready") return (
    <ReadModelState {...page}
      heading={{ title: decodeURIComponent(packageName), crumbs: [{ href: "/packages", label: "Packages" }] }} />
  );
  const { pkg, tags, governance } = page.value;
  const detail = pkg ? { ...pkg, tags: resolveTags(pkg.packageName, tags) } : pkg;
  if (!detail) notFound();

  const decodedName = decodeURIComponent(packageName);
  const canEdit = can(await identify({ browser: true }), "edit");

  return (
    <div className="space-y-6">
      <RememberPage type="package" id={decodedName} name={decodedName} />
      <PackageDetailHeader
        detail={detail}
        allTags={tags}
        canEdit={canEdit}
        migrationStatus={resolveGovernance({ packageName: decodedName, name: null }, governance)}
      />
      <SkippedScansNotice fallbacks={page.fallbacks} />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_29rem]">
        <Section title="Used in" className="lg:order-last lg:border-l lg:pl-6">
          <PackageConsumersTable cells={detail.cells} packageName={detail.packageName} />
        </Section>
        <Section title="Components">
          {/* No key needed: the table reads its filters from the live URL through
              useQueryParamsState. */}
          <PackageComponentsTable components={detail.components} />
        </Section>
      </div>
    </div>
  );
}

function Section({ title, className, children }: { title: string; className?: string; children: React.ReactNode }) {
  return (
    <section aria-label={title} className={cn("min-w-0", className)}>
      <h2 className="text-base font-semibold">{title}</h2>
      {children}
    </section>
  );
}
