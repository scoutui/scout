import { Fragment } from "react";
import type { ComponentDetail } from "@scoutui/web-shared";
import { friendlyKind } from "@scoutui/web-shared/client";
import { DeprecatedBadge } from "@/components/deprecated-mark";
import { MigrationLine } from "@/components/governance/migration-line";
import { PageHeader } from "@/components/ui/page-header";
import { kindLabel, NO_PACKAGE_TITLE, ORIGIN_DESCRIPTION, selectedRowHref } from "@/lib/component-facets";
import { SeparatorDot } from "@/components/ui/separator-dot";

/** Each file or package that claims the component, in monospace, joined by "or". */
function Claimants({ names }: { names: string[] }) {
  return names.map((claimant, i) => (
    <Fragment key={claimant}>
      {i > 0 ? " or " : null}
      <span className="font-mono">{claimant}</span>
    </Fragment>
  ));
}

export function ComponentDetailHeader({ detail }: { detail: ComponentDetail }) {
  return (
    <PageHeader
      // Back to the repo's components table with this component's row selected.
      back={{ href: selectedRowHref(detail.repoId, detail.componentId), label: detail.repoId, code: true }}
      title={detail.displayName}
      code
      chips={detail.deprecated ? <DeprecatedBadge /> : null}
      meta={
        <>
          <span>{kindLabel(friendlyKind(detail.kind))}</span>
          <SeparatorDot />
          {detail.scope === "local" ? (
            <>
              <span>
                {detail.packageName ? (
                  <>Defined in <span className="font-mono">{detail.packageName}</span> in this repo</>
                ) : detail.claimedBy.length > 0 ? (
                  <>Defined in <Claimants names={detail.claimedBy} /> in this repo</>
                ) : (
                  ORIGIN_DESCRIPTION.local
                )}
              </span>
              {detail.definedAt ? (
                <>
                  <SeparatorDot />
                  <span className="wrap-anywhere font-mono">{detail.definedAt.filePath}:{detail.definedAt.line}:{detail.definedAt.column}</span>
                </>
              ) : null}
            </>
          ) : (
            <span>
              From{" "}
              {detail.claimedBy.length > 0 ? (
                <Claimants names={detail.claimedBy} />
              ) : (
                <span className="font-mono" title={detail.packageName ? undefined : NO_PACKAGE_TITLE}>{detail.packageName ?? "—"}</span>
              )}
            </span>
          )}
          {detail.publicEntry ? (<><SeparatorDot /><span className="font-mono">{detail.publicEntry}</span></>) : null}
          {detail.version ? (<><SeparatorDot /><span className="font-mono">v{detail.version}</span></>) : null}
        </>
      }
      warnings={<MigrationLine status={detail.migrationStatus} className="text-xs" />}
    />
  );
}

// Not `text-border`: it measured 1.15:1 against the panel, which is invisible.
