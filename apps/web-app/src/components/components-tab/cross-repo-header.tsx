import type { CrossRepoComponentDetail } from "@scoutui/web-shared";
import { friendlyKind, plural } from "@scoutui/web-shared/client";
import { kindLabel, ORIGIN_LABEL } from "@/lib/component-facets";
import { DeprecatedBadge } from "@/components/deprecated-mark";
import { MigrationLine } from "@/components/governance/migration-line";
import { PageHeader } from "@/components/ui/page-header";
import { versionRangeLabel } from "@/lib/version-order";
import { SeparatorDot } from "@/components/ui/separator-dot";

export function CrossRepoHeader({ detail }: { detail: CrossRepoComponentDetail }) {
  const versions = versionRangeLabel(detail.versionRange);
  const repoNoun = detail.repoCount === 1 ? "repo" : "repos";

  return (
    <PageHeader
      back={detail.packageName ? { href: `/packages/${encodeURIComponent(detail.packageName)}`, label: detail.packageName, code: true } : undefined}
      detailPage
      title={detail.displayName}
      code
      chips={detail.deprecatedAnywhere ? <DeprecatedBadge /> : null}
      meta={
        <>
          <span>{kindLabel(friendlyKind(detail.kind))}</span>
          {detail.scope === "local" ? (<><SeparatorDot /><span>{ORIGIN_LABEL.local}</span></>) : null}
          <SeparatorDot />
          <span className="tabular-nums">{detail.repoCount.toLocaleString()} {repoNoun}</span>
          <SeparatorDot />
          {versions ? (<><span className="font-mono tabular-nums" title={plural(detail.distinctVersionCount, "version")}>{versions}</span><SeparatorDot /></>) : null}
          <span className="tabular-nums">{plural(detail.totalOccurrences, "use")}</span>
        </>
      }
      warnings={<MigrationLine status={detail.migrationStatus} className="text-xs" />}
    />
  );
}
