import { AlertTriangle } from "lucide-react";
import type { MigrationStatus, PackageDetail, Tag } from "@scoutui/web-shared";
import { friendlyKind, plural } from "@scoutui/web-shared/client";
import { kindLabel } from "@/lib/component-facets";
import { TagChips } from "@/components/tags/tag-chip";
import { QuickTag } from "@/components/tags/quick-tag";
import { formatChange, formatDelta, formatShortDay } from "@/lib/dashboard-format";
import { formatAbsoluteUtc } from "@/lib/format-absolute";
import { packageRecordsHref } from "@/lib/governance-map";
import { versionRangeLabel } from "@/lib/version-order";
import { ContextBar } from "@/components/nav/context-bar";
import { TextLink } from "@/components/ui/text-link";
import { MigrationLine } from "@/components/governance/migration-line";

/** The package page's bar: its name, its uses now and their change, its facts, and the lines under them. */
export function PackageDetailHeader({
  detail,
  allTags = [],
  canEdit,
  migrationStatus,
  records = null,
  uses = null,
}: {
  detail: PackageDetail;
  allTags?: Tag[];
  canEdit: boolean;
  migrationStatus: MigrationStatus;
  /** What the package's lifecycle records have left, linked to them, or null when it has none. */
  records?: string | null;
  /** The uses as charted, with their change since the first day, or null without a history. */
  uses?: { now: number; change: number; since: string } | null;
}) {
  // A package is single-framework, so derive it once from its components and
  // show it here instead of repeating a uniform "Kind" column on every row.
  const frameworks = [...new Set(detail.components.map(c => c.kind))]
    .map(kind => kindLabel(friendlyKind(kind)))
    .join(" · ");

  const versions = versionRangeLabel(detail.versionRange);
  const [only] = detail.cells;
  const now = uses?.now ?? detail.totalOccurrences;

  return (
    <ContextBar
      kind="package"
      name={detail.packageName}
      notes={
        <>
          {detail.tags?.length || canEdit ? (
            <span className="flex items-center gap-1.5 empty:hidden">
              {detail.tags?.length ? <TagChips tags={detail.tags} max={4} /> : null}
              {canEdit ? <QuickTag packageName={detail.packageName} allTags={allTags} /> : null}
            </span>
          ) : null}
          {detail.consumerCount === 1 && only ? (
            <>
              <TextLink href={`/repos/${encodeURIComponent(only.repoId)}`}>{only.repoId}</TextLink>
              <span title={formatAbsoluteUtc(only.committedAt)}>{formatShortDay(only.committedAt)}</span>
            </>
          ) : (
            <span>{plural(detail.consumerCount, "repo")}</span>
          )}
          <span>{plural(detail.componentCount, "component")} in use</span>
          {detail.deprecatedCount > 0 ? (
            <span className="inline-flex items-center gap-1.5 text-status-warn-text">
              <AlertTriangle aria-hidden className="size-3.5 shrink-0" />
              <span className="font-medium tabular-nums">{detail.deprecatedCount.toLocaleString()}</span>
              deprecated in use
            </span>
          ) : null}
          {records ? <TextLink href={packageRecordsHref(detail.packageName)}>{records}</TextLink> : null}
          <MigrationLine status={migrationStatus} className="text-xs" />
        </>
      }
    >
      {/* The facts sit here, not in the bar's actions, so that on a phone they wrap below the name instead of squeezing it. */}
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1 py-2 text-xs text-muted-foreground tabular-nums">
        <span>
          <span className="text-sm font-semibold text-foreground">{now.toLocaleString()}</span> {now === 1 ? "use" : "uses"}
        </span>
        {uses ? (
          <span>
            {uses.change === 0 ? "no change" : (
              <>
                <span aria-hidden>{formatDelta(uses.change, "count")}</span>
                <span className="sr-only">{formatChange(uses.change)}</span>
              </>
            )}{" "}
            since {formatShortDay(uses.since)}
          </span>
        ) : null}
        <span className="flex min-w-0 flex-wrap items-center gap-x-3 md:ms-auto">
          {frameworks ? <span>{frameworks}</span> : null}
          {versions ? (
            <span title={plural(detail.distinctVersionCount, "version")}>
              {detail.distinctVersionCount === 1 ? "All on " : null}
              <span className="font-mono">{versions}</span>
            </span>
          ) : null}
        </span>
      </div>
    </ContextBar>
  );
}
