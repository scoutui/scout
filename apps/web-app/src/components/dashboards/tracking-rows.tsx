import type { GovernanceTracking } from "@scoutui/web-shared";
import { deltaDirection, formatChange, formatPct, formatReposAdded } from "@/lib/dashboard-format";
import { cn } from "@/lib/utils";

/**
 * A tracking entry's numbers on one line: "40% migrated · 24 left · 6 fewer in the last 30 days". `change` replaces
 * the stored 30-day change with one over another window, so the line matches a chart drawn over that window; it
 * leaves out the repos added, which only the stored change counts.
 */
export function TrackingReadout({ entry, change }: { entry: GovernanceTracking; change?: { delta: number | null; window: string } | undefined }) {
  const delta = change ? change.delta : entry.delta;
  const direction = deltaDirection(delta);
  const reposAdded = change ? null : formatReposAdded(entry.reposAdded);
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
          {change ? change.window : "in the last 30 days"}
        </>
      )}
      {reposAdded ? ` · ${reposAdded}` : null}
    </p>
  );
}
