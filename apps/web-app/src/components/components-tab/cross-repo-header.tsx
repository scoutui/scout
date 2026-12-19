import type { CrossRepoComponentDetail } from "@scoutui/web-shared";
import { friendlyKind, plural } from "@scoutui/web-shared/client";
import { kindLabel, ORIGIN_LABEL } from "@/lib/component-facets";
import { DeprecatedBadge } from "@/components/deprecated-mark";
import { MigrationLine } from "@/components/governance/migration-line";
import { PageHeader } from "@/components/ui/page-header";
import { versionRangeLabel } from "@/lib/version-order";

export function CrossRepoHeader({ detail }: { detail: CrossRepoComponentDetail }) {
  const versions = versionRangeLabel(detail.versionRange);
  const repoNoun = detail.repoCount === 1 ? "repo" : "repos";

  return (
    <PageHeader
      crumbs={[{ href: "/packages", label: "Packages" }, ...(detail.packageName ? [{ href: `/packages/${encodeURIComponent(detail.packageName)}`, label: detail.packageName }] : [])]}
      title={detail.displayName}
      chips={detail.deprecatedAnywhere ? <DeprecatedBadge /> : null}
      meta={
        <>
          <span>{kindLabel(friendlyKind(detail.kind))}</span>
          {detail.scope === "local" ? <span>{ORIGIN_LABEL.local}</span> : null}
          <span className="tabular-nums">{detail.repoCount.toLocaleString()} {repoNoun}</span>
          {versions ? <span className="font-mono tabular-nums" title={plural(detail.distinctVersionCount, "version")}>{versions}</span> : null}
          <span className="tabular-nums">{plural(detail.totalOccurrences, "use")}</span>
        </>
      }
      warnings={<MigrationLine status={detail.migrationStatus} className="text-xs" />}
    />
  );
}
