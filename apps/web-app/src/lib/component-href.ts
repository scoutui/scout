import { hrefWithQuery } from "@/lib/query-string";

/** A component's page for one repo, which opens on its Usage tab, with `params` (such as `area` or `sel`) set. */
export function componentHref(repoId: string, componentId: string, params: Array<[string, string]> = []): string {
  return hrefWithQuery(`/repos/${encodeURIComponent(repoId)}/components/${encodeURIComponent(componentId)}`, params);
}
