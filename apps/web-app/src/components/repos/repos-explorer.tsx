"use client";

import { useMemo } from "react";
import { ListFilter } from "lucide-react";
import type { RepoSummary } from "@scoutui/web-shared";
import { plural, repoDeltaMoved } from "@scoutui/web-shared/client";
import { SearchInput } from "@/components/ui/search-input";
import { StatusFilterChip } from "@/components/status-filter-chip";
import { ReposTable } from "@/components/repos/repos-table";
import { parseGitRemote } from "@scoutui/scan-format/git-remote";
import { useQueryParamsState } from "@/lib/use-query-synced-state";
import { parseRepoQuery, REPO_QUERY_PARAMS, serializeRepoQuery, type RepoQuery } from "@/lib/repo-query";
import { NoMatches } from "@/components/ui/no-matches";

/**
 * The repos page's search strip: a text search plus the `Changed since previous scan`
 * status chip. The server ships every row once and filtering runs here; the
 * query lives in the URL via useQueryParamsState and writes back through
 * history.replaceState, so a filtered view stays shareable.
 */
export function ReposExplorer({
  rows,
  now,
}: {
  rows: RepoSummary[];
  now: Date;
}) {
  const [query, setQuery] = useQueryParamsState<RepoQuery>(REPO_QUERY_PARAMS, parseRepoQuery, serializeRepoQuery);
  const text = query.text;
  const setText = (next: string) => setQuery({ ...query, text: next });

  const movedCount = useMemo(() => rows.filter(moved).length, [rows]);
  // A pasted ?changed=true with nothing moved narrows nothing: the chip is absent
  // at zero, so nothing on the page could clear it (the repo page ignores the
  // token on a first scan the same way).
  const changedActive = query.changed && movedCount > 0;
  const filtered = useMemo(() => {
    const byText = filterRepoRows(rows, text);
    return changedActive ? byText.filter(moved) : byText;
  }, [rows, text, changedActive]);
  const filtering = text.trim().length > 0 || changedActive;

  return (
    <div>
      {/* The narrowed count sits at the right edge (`ml-auto`), so its
          appearing only fills the free gap and never moves the chip. */}
      <div className="-mt-2 flex flex-wrap items-center gap-2 pb-3 sm:-mt-3">
        <SearchInput
          icon={ListFilter}
          aria-label="Filter repos by id, remote, or branch"
          value={text}
          onValueChange={setText}
          placeholder={`Filter ${plural(rows.length, "repo")}…`}
          className="w-full sm:w-60"
        />
        {/* Counts repos that moved; pressing it again clears it. */}
        {movedCount > 0 ? (
          <StatusFilterChip
            quiet
            className="max-sm:-ms-2.5"
            tone="neutral"
            label="Changed since previous scan"
            idleText={`${movedCount.toLocaleString()} changed since previous scan`}
            count={movedCount}
            active={changedActive}
            onToggle={() => setQuery({ ...query, changed: !changedActive })}
          />
        ) : null}
        {/* Only a narrowed count shows here: the total is in the
            placeholder. */}
        {filtering ? (
          <span className="ml-auto hidden shrink-0 text-xs text-muted-foreground tabular-nums sm:inline">
            <span className="font-medium text-foreground">{filtered.length.toLocaleString()}</span> of {rows.length.toLocaleString()}
          </span>
        ) : null}
      </div>
      {filtered.length === 0 ? (
        <NoMatches clearLabel="Clear search" onClear={() => setText("")}>
          No repos match <span className="font-mono">{text.trim()}</span>.
        </NoMatches>
      ) : (
        <ReposTable rows={filtered} now={now} />
      )}
    </div>
  );
}

function filterRepoRows(rows: RepoSummary[], text: string): RepoSummary[] {
  const needle = text.trim().toLowerCase();
  if (!needle) return rows;
  return rows.filter((r) => {
    const remote = parseGitRemote(r.gitRemote)?.display ?? r.gitRemote ?? "";
    return (
      r.repoId.toLowerCase().includes(needle) ||
      remote.toLowerCase().includes(needle) ||
      (r.branch ?? "").toLowerCase().includes(needle)
    );
  });
}

/** Moved since its previous scan: a component added, removed or changed, or the
 *  deprecated count moved. A first scan (no delta) never moved. */
function moved(r: RepoSummary): boolean {
  return r.delta !== null && repoDeltaMoved(r.delta);
}
