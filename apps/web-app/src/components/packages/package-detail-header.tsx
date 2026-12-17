
import { AlertTriangle } from "lucide-react";
import type { MigrationStatus, PackageDetail, Tag } from "@scoutui/web-shared";
import { friendlyKind, plural } from "@scoutui/web-shared/client";
import { kindLabel } from "@/lib/component-facets";
import { TagChips } from "@/components/tags/tag-chip";
import { QuickTag } from "@/components/tags/quick-tag";
import { versionRangeLabel } from "@/lib/version-order";
import { SeparatorDot } from "@/components/ui/separator-dot";
import { PageHeader } from "@/components/ui/page-header";
import { MigrationLine } from "@/components/governance/migration-line";

export function PackageDetailHeader({
  detail,
  allTags = [],
  canEdit,
  migrationStatus,
}: {
  detail: PackageDetail;
  allTags?: Tag[];
  canEdit: boolean;
  migrationStatus: MigrationStatus;
}) {
  // A package is single-framework, so derive it once from its components and
  // show it here instead of repeating a uniform "Kind" column on every row.
  const frameworks = [...new Set(detail.components.map(c => c.kind))]
    .map(kind => kindLabel(friendlyKind(kind)))
    .join(" · ");

  const versions = versionRangeLabel(detail.versionRange);

  return (
    <PageHeader
      back={{ href: "/packages", label: "Packages" }}
      title={detail.packageName}
      code
      chips={detail.tags?.length || canEdit ? (
        <span className="flex items-center gap-1.5">
          {detail.tags?.length ? <TagChips tags={detail.tags} max={4} /> : null}
          {canEdit ? <QuickTag packageName={detail.packageName} allTags={allTags} /> : null}
        </span>
      ) : null}
      meta={
        <>
          {frameworks ? (<><span>{frameworks}</span><SeparatorDot /></>) : null}
          <span className="tabular-nums">{detail.consumerCount.toLocaleString()} {detail.consumerCount === 1 ? "repo" : "repos"}</span>
          <SeparatorDot />
          {versions ? (<><span className="font-mono tabular-nums" title={plural(detail.distinctVersionCount, "version")}>{versions}</span><SeparatorDot /></>) : null}
          <span className="tabular-nums">{detail.componentCount.toLocaleString()} components</span>
          <SeparatorDot />
          <span className="tabular-nums">{plural(detail.totalOccurrences, "use")}</span>
        </>
      }
      warnings={
        <>
          {detail.deprecatedCount > 0 ? (
            <span className="inline-flex items-center gap-1.5 text-xs text-status-warn-text">
              <AlertTriangle aria-hidden className="size-3.5 shrink-0" />
              <span className="font-medium tabular-nums">{detail.deprecatedCount.toLocaleString()}</span>
              {detail.deprecatedCount === 1 ? "deprecated component in use" : "deprecated components in use"}
            </span>
          ) : null}
          <MigrationLine status={migrationStatus} className="text-xs" />
        </>
      }
    />
  );
}
