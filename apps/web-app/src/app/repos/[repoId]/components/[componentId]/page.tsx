import { notFound } from "next/navigation";
import { getStorage } from "@/lib/storage";
import { readModelPage, readModelTitle } from "@/lib/read-model-page";
import { ReadModelState, SkippedScansNotice } from "@/components/read-model-state";
import { parseGitRemote } from "@scoutui/scan-format/git-remote";
import { RememberPage } from "@/components/nav/remember-page";
import { ComponentDetailHeader } from "@/components/component-detail/component-detail-header";
import { ContextBar } from "@/components/nav/context-bar";
import { RemoteLink } from "@/components/repos/repo-detail-header";
import { RepoSections } from "@/components/repos/repo-tabs";
import { can } from "@/lib/access";
import { selectedRowHref } from "@/lib/component-facets";
import { identify } from "@/lib/identity";
import { UsageTab } from "@/components/component-detail/usage/usage-tab";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ repoId: string; componentId: string }>;
}) {
  const { repoId, componentId } = await params;
  const page = await readModelPage(getStorage(), snapshot => snapshot.getComponentDetailHead(
    decodeURIComponent(repoId),
    decodeURIComponent(componentId),
  ));
  if (page.state !== "ready") return { title: readModelTitle(page.state) };
  const detail = page.value;
  if (!detail) notFound();
  return { title: detail.displayName };
}

export default async function ComponentDetailPage({
  params,
}: {
  params: Promise<{ repoId: string; componentId: string }>;
}) {
  const { repoId: rawRepoId, componentId: rawComponentId } = await params;
  // repoIds can contain "/" (monorepo per-app ids); both params arrive %2F-encoded.
  const repoId = decodeURIComponent(rawRepoId);
  const componentId = decodeURIComponent(rawComponentId);

  const page = await readModelPage(getStorage(), async snapshot => {
    const head = await snapshot.getComponentDetailHead(repoId, componentId);
    if (!head) return null;
    const occurrences = await snapshot.getComponentUsage(repoId, componentId);
    const repo = await snapshot.getRepoHead(repoId);
    return { detail: { ...head, occurrences }, repo };
  });
  if (page.state !== "ready") return <ReadModelState {...page} subject={{ kind: "repo", name: repoId, children: <RepoSections repoId={repoId} within="components" /> }} />;
  if (!page.value) notFound();
  const { detail, repo } = page.value;
  if (!detail) notFound();

  // Repo remote + commit let occurrences deep-link to the exact source line.
  // Null when the repo has no browseable remote, and the path renders as text.
  const source = repo
    ? { remote: parseGitRemote(repo.gitRemote), commit: repo.commit }
    : null;

  const identity = await identify({ browser: true });

  return (
    <div className="space-y-6">
      <RememberPage type="component" id={componentId} name={detail.displayName} repoId={repoId} />
      <ContextBar kind="repo" name={repoId} isHeading={false} actions={<RemoteLink gitRemote={repo?.gitRemote ?? null} />}>
        <RepoSections
          repoId={repoId}
          within="components"
          isInside
          componentsHref={selectedRowHref(repoId, componentId)}
          canOpenSettings={can(identity, "upload", { repoId })}
        />
      </ContextBar>
      <ComponentDetailHeader detail={detail} />
      <SkippedScansNotice fallbacks={page.fallbacks} ownPage />
      <UsageTab detail={detail} source={source} />
    </div>
  );
}
