import { Search } from "lucide-react";
import type { StorageDriver } from "@scoutui/web-shared";
import { getStorage } from "@/lib/storage";
import { readModelPage } from "@/lib/read-model-page";
import { ReadModelState, SkippedScansNotice } from "@/components/read-model-state";
import { SearchResults } from "@/components/search/search-results";
import { matchingLists, repoHoldings, resultsTitle } from "@/components/search/results";
import { EmptyState } from "@/components/ui/empty-state";
import { FirstScanCta } from "@/components/ui/first-scan-cta";

export const dynamic = "force-dynamic";

type Props = { searchParams: Promise<{ q?: string | string[] }> };

const queryOf = async (searchParams: Props["searchParams"]) => ([(await searchParams).q ?? ""].flat()[0] ?? "").trim();

export async function generateMetadata({ searchParams }: Props) {
  return { title: resultsTitle(await queryOf(searchParams)) };
}

/** What the top bar's search finds for `query`, and which repos hold each of those components that several of them do. */
async function readMatches(snapshot: StorageDriver, query: string) {
  const all = { components: await snapshot.listComponents(), packages: await snapshot.listPackages() };
  const lists = matchingLists(all, query);
  const shared = lists.components.filter(c => c.repoId === null).map(c => c.componentId);
  return {
    ...lists,
    nothingScanned: all.components.length === 0 && all.packages.length === 0,
    holdings: repoHoldings(shared.length ? await snapshot.listScanDigests(undefined, { latestOnly: true, componentIds: shared }) : []),
  };
}

export default async function SearchPage({ searchParams }: Props) {
  const query = await queryOf(searchParams);
  // With no query there is nothing to list, so nothing is read. The page asks again once one is typed.
  if (!query) return (
    <div className="space-y-4">
      <SearchResults components={[]} packages={[]} holdings={{}} loadedQuery="" />
    </div>
  );
  const page = await readModelPage(getStorage(), snapshot => readMatches(snapshot, query));
  if (page.state !== "ready") return <ReadModelState {...page} heading={{ title: resultsTitle(query) }} />;
  const { components, packages, holdings, nothingScanned } = page.value;

  return (
    <div className="space-y-4">
      {nothingScanned ? (
        <EmptyState
          icon={<Search className="size-6" />}
          title="Nothing to search yet."
          titleAs="h1"
          description="Components and packages appear here once a scan is uploaded."
          action={<FirstScanCta />}
        />
      ) : (
        <SearchResults components={components} packages={packages} holdings={holdings} loadedQuery={query} />
      )}
      <SkippedScansNotice fallbacks={page.fallbacks} />
    </div>
  );
}
