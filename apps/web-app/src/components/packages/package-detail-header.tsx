
import Link from "next/link";
import { AlertTriangle } from "lucide-react";
import type { MigrationStatus, PackageDetail, Tag } from "@scoutui/web-shared";
import { friendlyKind, plural } from "@scoutui/web-shared/client";
import { kindLabel } from "@/lib/component-facets";
import { TagChips } from "@/components/tags/tag-chip";
import { QuickTag } from "@/components/tags/quick-tag";
import { formatShortDay } from "@/lib/dashboard-format";
import { formatAbsoluteUtc } from "@/lib/format-absolute";
import { packageRecordsHref } from "@/lib/governance-map";
import { versionRangeLabel } from "@/lib/version-order";
import { PageHeader } from "@/components/ui/page-header";
import { MigrationLine } from "@/components/governance/migration-line";

const LINK = "text-foreground underline decoration-border underline-offset-3 hover:decoration-current";

export function PackageDetailHeader({
  detail,
  allTags = [],
  canEdit,
  migrationStatus,
  records = null,
  showUses = false,
}: {
  detail: PackageDetail;
  allTags?: Tag[];
  canEdit: boolean;
  migrationStatus: MigrationStatus;
  /** What the package's lifecycle records have left, linked to them, or null when it has none. */
  records?: string | null;
  /** Counts the package's uses here, for a page with no chart of them. */
  showUses?: boolean;
}) {
  // A package is single-framework, so derive it once from its components and
  // show it here instead of repeating a uniform "Kind" column on every row.
  const frameworks = [...new Set(detail.components.map(c => c.kind))]
    .map(kind => kindLabel(friendlyKind(kind)))
    .join(" · ");

  const versions = versionRangeLabel(detail.versionRange);
  const [only] = detail.cells;

  return (
    <PageHeader
      crumbs={[{ href: "/packages", label: "Packages" }]}
      title={detail.packageName}
      chips={detail.tags?.length || canEdit ? (
        <span className="flex items-center gap-1.5">
          {detail.tags?.length ? <TagChips tags={detail.tags} max={4} /> : null}
          {canEdit ? <QuickTag packageName={detail.packageName} allTags={allTags} /> : null}
        </span>
      ) : null}
      meta={
        <>
          {frameworks ? <span>{frameworks}</span> : null}
          {detail.consumerCount === 1 && only ? (
            <>
              <Link href={`/repos/${encodeURIComponent(only.repoId)}`} className={LINK}>{only.repoId}</Link>
              <span title={formatAbsoluteUtc(only.committedAt)}>{formatShortDay(only.committedAt)}</span>
            </>
          ) : (
            <span>{plural(detail.consumerCount, "repo")}</span>
          )}
          {versions ? <span className="font-mono tabular-nums" title={plural(detail.distinctVersionCount, "version")}>{versions}</span> : null}
          <span>{plural(detail.componentCount, "component")} in use</span>
          {showUses ? <span>{plural(detail.totalOccurrences, "use")}</span> : null}
        </>
      }
      warnings={
        <>
          {detail.deprecatedCount > 0 ? (
            <span className="inline-flex items-center gap-1.5 text-xs text-status-warn-text">
              <AlertTriangle aria-hidden className="size-3.5 shrink-0" />
              <span className="font-medium tabular-nums">{detail.deprecatedCount.toLocaleString()}</span>
              deprecated in use
            </span>
          ) : null}
          {records ? <Link href={packageRecordsHref(detail.packageName)} className={LINK}>{records}</Link> : null}
          <MigrationLine status={migrationStatus} className="text-xs" />
        </>
      }
    />
  );
}
