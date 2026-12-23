import { componentHref } from "@/lib/component-href";
import { derivedChartHref } from "@/lib/derived-dashboards";

/** User-facing words for the kinds of detail page. */
export const PAGE_KIND_LABEL = {
  repo: "Repo", package: "Package", component: "Component", chart: "Chart", migration: "Migration", retirement: "Retirement",
} as const;

/** A detail page someone opened. `repoId` is set for a component opened in one repo, and left out for one across repos. */
export type RecentPage = { type: keyof typeof PAGE_KIND_LABEL; id: string; name: string; repoId?: string | undefined };

const STORAGE_KEY = "scout:recent-pages";
const MAX_KEPT = 6;

/** Whose pages this tab lists and adds to, or null until the top bar says. */
let owner: string | null = null;

export function recentHref({ type, id, repoId }: RecentPage): string {
  if (type === "repo") return `/repos/${encodeURIComponent(id)}`;
  if (type === "package") return `/packages/${encodeURIComponent(id)}`;
  if (type !== "component") return derivedChartHref(id, { kind: "all" });
  return repoId === undefined ? `/components/${encodeURIComponent(id)}` : componentHref(repoId, id);
}

function isRecentPage(value: unknown): value is RecentPage {
  const { type, id, name, repoId } = (value ?? {}) as Record<string, unknown>;
  return typeof type === "string" && Object.hasOwn(PAGE_KIND_LABEL, type) && typeof id === "string" && typeof name === "string"
    && (repoId === undefined || typeof repoId === "string");
}

/** The stored list and whose it is, or null when there is none, it's malformed or the browser blocks storage. */
function read(): { person: string; pages: RecentPage[] } | null {
  try {
    const { person, pages } = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "{}");
    return typeof person === "string" && Array.isArray(pages) && pages.every(isRecentPage) ? { person, pages } : null;
  } catch {
    return null;
  }
}

/** Stores the owner's list, or leaves what's stored when the browser blocks storage or has no room. */
function write(pages: RecentPage[]): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ person: owner, pages }));
  } catch {
    // The list stays as it was.
  }
}

/** Makes `person` the owner, and replaces a list that isn't theirs with an empty one. */
export function claimRecentPages(person: string): void {
  owner = person;
  if (read()?.person !== person) write([]);
}

/** The owner's pages, the last opened first. */
export function recentPages(): RecentPage[] {
  const stored = read();
  return stored && stored.person === owner ? stored.pages : [];
}

/** Puts `page` at the top of the owner's list. Does nothing while the stored list is someone else's, as it is once another tab has changed person. */
export function addRecentPage(page: RecentPage): void {
  if (read()?.person !== owner) return;
  const others = recentPages().filter((p) => recentHref(p) !== recentHref(page));
  write([page, ...others].slice(0, MAX_KEPT));
}

/** Takes the pages `isGone` picks out of the owner's list. */
export function dropRecentPages(isGone: (page: RecentPage) => boolean): void {
  const pages = recentPages();
  const left = pages.filter((page) => !isGone(page));
  if (left.length < pages.length) write(left);
}
