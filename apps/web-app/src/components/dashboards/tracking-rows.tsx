import type { GovernanceTracking } from "@scoutui/web-shared";
import { deltaDirection, formatChange, formatPct, formatReposAdded } from "@/lib/dashboard-format";
import { cn } from "@/lib/utils";

/**
 * A tracking entry's numbers on one line, spaced apart: "40% migrated", "24 left", "6 fewer since 14 Sep" and "1 repo added". `change` is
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
    <p className="flex flex-wrap gap-x-4 text-sm tabular-nums text-muted-foreground">
      {entry.kind === "migration" ? (
        <span>
          <span className="font-medium text-foreground">{entry.progress === null ? "—" : formatPct(entry.progress)}</span> migrated
        </span>
      ) : null}
      <span>
        <span className="font-medium text-foreground">{entry.remaining.toLocaleString()}</span> left
      </span>
      {delta === null ? null : (
        <span>
          <span className={cn(direction === "backward" ? "font-medium text-status-err" : direction === "forward" ? "font-medium text-status-ok" : undefined)}>
            {formatChange(delta)}
          </span>{" "}
          since {since}
        </span>
      )}
      {reposAdded ? <span>{reposAdded}</span> : null}
    </p>
  );
}
