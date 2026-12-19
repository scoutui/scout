
import { notFound, redirect } from "next/navigation";
import { DeleteRepoSection, UploadTokenSection } from "@/components/repos/repo-settings";
import { getPool } from "@/db/client";
import { can } from "@/lib/access";
import { formatAbsoluteUtc } from "@/lib/format-absolute";
import { identify } from "@/lib/identity";
import { relativeTime } from "@/lib/relative-time";
import { repoSettings } from "@/lib/repo-upload-tokens";
import { PageHeader } from "@/components/ui/page-header";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ repoId: string }> }) {
  return { title: `Settings · ${decodeURIComponent((await params).repoId)}` };
}

export default async function RepoSettingsPage({ params }: { params: Promise<{ repoId: string }> }) {
  const repoId = decodeURIComponent((await params).repoId);
  const identity = await identify({ browser: true });
  if (!can(identity, "upload", { repoId })) redirect(`/repos/${encodeURIComponent(repoId)}`);
  const settings = await repoSettings(getPool(), repoId);
  if (!settings) notFound();
  const { token } = settings;
  const created = token ? { when: relativeTime(token.createdAt), at: formatAbsoluteUtc(token.createdAt), by: token.createdByEmail } : null;
  return (
    <div className="flex max-w-190 flex-col gap-10">
      <PageHeader crumbs={[{ href: "/repos", label: "Repos" }, { href: `/repos/${encodeURIComponent(repoId)}`, label: repoId }]} title="Settings" />
      <UploadTokenSection repoId={repoId} created={created} />
      {can(identity, "manage-repos", { repoId }) ? <DeleteRepoSection repoId={repoId} scanCount={settings.scanCount} hasToken={created !== null} /> : null}
    </div>
  );
}
