import type { GovernanceTracking } from "@scoutui/web-shared";
import { deltaDirection, formatChange, formatPct, formatReposAdded } from "@/lib/dashboard-format";
import { cn } from "@/lib/utils";

/**
 * A tracking entry's numbers on one line: "40% migrated · 24 left · 6 fewer since 14 Sep · 1 repo added". `change` is
 * the change in uses left since `since`, the first day on the chart it describes; with no change, or one with no
 * reading, the line ends at the uses left.
 */
export function TrackingReadout({
  entry,
  change,
  since,
}: {
  entry: GovernanceTracking;
  change: { delta: number | null; reposAdded?: number } | null;
  since: string;
}) {
  const delta = change?.delta ?? null;
  const direction = deltaDirection(delta);
  const reposAdded = delta === null ? null : formatReposAdded(change?.reposAdded ?? 0);
  return (
    <p className="text-sm tabular-nums text-muted-foreground">
      {entry.kind === "migration" ? (
        <>
          <span className="font-medium text-foreground">{entry.progress === null ? "—" : formatPct(entry.progress)}</span> migrated ·{" "}
        </>
      ) : null}
      <span className="font-medium text-foreground">{entry.remaining.toLocaleString()}</span> left
      {delta === null ? null : (
        <>
          {" · "}
          <span className={cn(direction === "backward" ? "font-medium text-status-err" : direction === "forward" ? "font-medium text-status-ok" : undefined)}>
            {formatChange(delta)}
          </span>{" "}
          since {since}
        </>
      )}
      {reposAdded ? ` · ${reposAdded}` : null}
    </p>
  );
}
