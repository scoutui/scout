import { AlertTriangle, Clock } from "lucide-react";
import type { DashboardConfig } from "@scoutui/web-shared";
import { badgeVariants } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

/**
 * A dashboard's scope in plain text: the repoId for a repo scope, or All repos. A missing repo is a badge, with `badgeVariants` on a plain span (no hook) so it
 * renders in both server and client components.
 *
 * `missing` marks a repo scope with no scans: `"scans"` when the repo exists but has
 * none yet, `"repo"` when the repo itself is gone (a rename changes the repoId).
 */
export function DashboardScopeBadge({
  scope,
  missing,
}: {
  scope: DashboardConfig["scope"];
  missing?: "scans" | "repo" | undefined;
}) {
  if (scope.kind === "repo") {
    if (missing === "repo") {
      return (
        <span
          className={cn(badgeVariants({ variant: "warning" }), "max-w-full shrink font-normal")}
          title="There are no scans for this repo any more. It may have been renamed or deleted."
        >
          <AlertTriangle aria-hidden />
          <RepoId id={scope.repoId} /> <span className="shrink-0">· missing</span>
        </span>
      );
    }
    if (missing === "scans") {
      return (
        <span
          className={cn(badgeVariants({ variant: "secondary" }), "max-w-full shrink font-normal")}
          title="This repo has no scans yet. Its charts fill in after its first scan is uploaded."
        >
          <Clock aria-hidden />
          <RepoId id={scope.repoId} /> <span className="shrink-0">· no scans yet</span>
        </span>
      );
    }
  }
  return <span className="truncate text-muted-foreground" title={scope.kind === "repo" ? scope.repoId : undefined}>{scope.kind === "repo" ? scope.repoId : "All repos"}</span>;
}

function RepoId({ id }: { id: string }) {
  return (
    <span className="truncate" title={id}>
      {id}
    </span>
  );
}

/** Marks a saved chart with a series nothing can name any more: a component no scan holds, or a deleted tag. */
export function UnknownComponentsBadge() {
  return (
    <span className={cn(badgeVariants({ variant: "warning" }), "font-normal")}>
      <AlertTriangle aria-hidden />
      Some components can&apos;t be found
    </span>
  );
}
