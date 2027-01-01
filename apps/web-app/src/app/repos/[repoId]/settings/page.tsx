
import { notFound, redirect } from "next/navigation";
import { DeleteRepoSection, UploadTokenSection } from "@/components/repos/repo-settings";
import { getPool } from "@/db/client";
import { can } from "@/lib/access";
import { formatAbsoluteUtc } from "@/lib/format-absolute";
import { identify } from "@/lib/identity";
import { relativeTime } from "@/lib/relative-time";
import { repoSettings } from "@/lib/repo-upload-tokens";
import { ContextBar } from "@/components/nav/context-bar";
import { RepoSections } from "@/components/repos/repo-tabs";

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
    <div className="space-y-6">
      <ContextBar kind="repo" name={repoId}>
        <RepoSections repoId={repoId} within="settings" canOpenSettings />
      </ContextBar>
      <div className="flex max-w-190 flex-col gap-6">
        <UploadTokenSection repoId={repoId} created={created} />
        {can(identity, "manage-repos", { repoId }) ? <DeleteRepoSection repoId={repoId} scanCount={settings.scanCount} hasToken={created !== null} /> : null}
      </div>
    </div>
  );
}
