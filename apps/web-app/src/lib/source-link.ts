import type { ParsedRemote } from "@scoutui/scan-format/git-remote";

/** Repo source-location context for deep-linking occurrences to their call site. */
export type SourceRef = { remote: ParsedRemote | null; commit: string };

/** Whose URL shapes a remote's links take: GitHub's for a host that isn't GitLab or Bitbucket. */
function providerOf(remote: ParsedRemote): "github" | "gitlab" | "bitbucket" {
  const host = remote.host.toLowerCase();
  if (host.includes("gitlab")) return "gitlab";
  return host.includes("bitbucket") ? "bitbucket" : "github";
}

/**
 * Build a browseable URL to a specific file + line at a specific commit, from a
 * parsed git remote. Provider-aware: GitHub (and GitHub Enterprise) use
 * `/blob/<ref>/<path>#L<n>`, GitLab uses `/-/blob/`, Bitbucket uses `/src/` with
 * a `#lines-<n>` anchor. Unknown hosts fall back to the GitHub shape, which is
 * by far the most common and what self-hosted GHE serves.
 *
 * Returns null when there's no remote or no commit to pin to, and the caller
 * renders the path as plain text.
 *
 * `filePath` is repo-relative, as every provider's blob URL expects.
 */
export function sourceFileUrl(
  remote: ParsedRemote | null,
  commit: string | null | undefined,
  filePath: string,
  line?: number,
): string | null {
  if (!remote || !commit) return null;

  const encodedPath = filePath
    .split("/")
    .map(encodeURIComponent)
    .join("/");
  const provider = providerOf(remote);

  if (provider === "gitlab") {
    const anchor = line ? `#L${line}` : "";
    return `${remote.href}/-/blob/${commit}/${encodedPath}${anchor}`;
  }
  if (provider === "bitbucket") {
    const anchor = line ? `#lines-${line}` : "";
    return `${remote.href}/src/${commit}/${encodedPath}${anchor}`;
  }
  // GitHub / GitHub Enterprise / unknown.
  const anchor = line ? `#L${line}` : "";
  return `${remote.href}/blob/${commit}/${encodedPath}${anchor}`;
}

/** A browseable URL comparing two commits, with the same host rules as `sourceFileUrl`. Null when there's no remote. */
export function compareCommitsUrl(remote: ParsedRemote | null, older: string, newer: string): string | null {
  if (!remote) return null;
  const from = encodeURIComponent(older);
  const to = encodeURIComponent(newer);
  const provider = providerOf(remote);
  if (provider === "gitlab") return `${remote.href}/-/compare/${from}...${to}`;
  if (provider === "bitbucket") return `${remote.href}/branches/compare/${to}%0D${from}`;
  return `${remote.href}/compare/${from}...${to}`;
}
