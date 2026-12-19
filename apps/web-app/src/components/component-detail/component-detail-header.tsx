import { Fragment } from "react";
import type { ComponentDetail } from "@scoutui/web-shared";
import { friendlyKind } from "@scoutui/web-shared/client";
import { DeprecatedBadge } from "@/components/deprecated-mark";
import { SlashBreaks } from "@/components/dashboards/cohort-label";
import { MigrationLine } from "@/components/governance/migration-line";
import { PageHeader } from "@/components/ui/page-header";
import { kindLabel, NO_PACKAGE_TITLE, ORIGIN_DESCRIPTION, selectedRowHref } from "@/lib/component-facets";

/** Each package or file that claims the component, joined by "or". Only a file has a slash and no scope. */
function Claimants({ names }: { names: string[] }) {
  return names.map((claimant, i) => (
    <Fragment key={claimant}>
      {i > 0 ? " or " : null}
      <span className={claimant.includes("/") && !claimant.startsWith("@") ? "font-mono" : undefined}>{claimant}</span>
    </Fragment>
  ));
}

export function ComponentDetailHeader({ detail }: { detail: ComponentDetail }) {
  return (
    <PageHeader
      // The repo crumb goes back to the repo's components table with this component's row selected.
      crumbs={[{ href: "/repos", label: "Repos" }, { href: selectedRowHref(detail.repoId, detail.componentId), label: detail.repoId }]}
      title={detail.displayName}
      chips={detail.deprecated ? <DeprecatedBadge /> : null}
      meta={
        <>
          <span>{kindLabel(friendlyKind(detail.kind))}</span>
          {detail.scope === "local" ? (
            <>
              <span>
                {detail.packageName ? (
                  <>Defined in {detail.packageName} in this repo</>
                ) : detail.claimedBy.length > 0 ? (
                  <>Defined in <Claimants names={detail.claimedBy} /> in this repo</>
                ) : (
                  ORIGIN_DESCRIPTION.local
                )}
              </span>
              {detail.definedAt ? (
                <span className="wrap-anywhere font-mono">
                  <SlashBreaks text={`${detail.definedAt.filePath}:${detail.definedAt.line}:${detail.definedAt.column}`} />
                </span>
              ) : null}
            </>
          ) : (
            <span>
              From{" "}
              {detail.claimedBy.length > 0 ? (
                <Claimants names={detail.claimedBy} />
              ) : (
                <span title={detail.packageName ? undefined : NO_PACKAGE_TITLE}>{detail.packageName ?? "—"}</span>
              )}
            </span>
          )}
          {detail.publicEntry ? <span className="font-mono">{detail.publicEntry}</span> : null}
          {detail.version ? <span className="font-mono">v{detail.version}</span> : null}
        </>
      }
      warnings={<MigrationLine status={detail.migrationStatus} className="text-xs" />}
    />
  );
}

// Not `text-border`: it measured 1.15:1 against the panel, which is invisible.
