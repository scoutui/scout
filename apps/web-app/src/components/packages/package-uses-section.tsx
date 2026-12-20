import Link from "next/link";
import { DashboardChart } from "@/components/dashboards/dashboard-chart";
import { formatChange, formatChangeArrow, formatReposAdded, formatShortDay } from "@/lib/dashboard-format";
import { hrefWithQuery } from "@/lib/query-string";
import type { PackageUses } from "@/lib/package-uses";

/** A package's uses now, their change since the chart starts, and the chart. */
export function PackageUsesSection({ packageName, uses, canChart }: {
  packageName: string;
  uses: PackageUses;
  /** Offers the chart builder, which only Editors can open. */
  canChart: boolean;
}) {
  const reposAdded = formatReposAdded(uses.reposAdded);
  return (
    <section aria-label="Uses" className="min-w-0">
      <div className="flex items-baseline justify-between gap-4">
        <h2 className="text-base font-semibold">Uses</h2>
        {canChart ? (
          <Link href={hrefWithQuery("/charts/new", [["package", packageName]])} className="text-xs underline decoration-border underline-offset-3 hover:decoration-current">
            Open as chart
          </Link>
        ) : null}
      </div>
      <p className="mb-2 flex flex-wrap items-baseline gap-x-3 text-xs/6 tabular-nums text-muted-foreground">
        <span className="text-sm font-medium text-foreground">{uses.now.toLocaleString()}</span>
        <span>
          {uses.change === 0 ? "no change" : (
            <>
              <span aria-hidden>{formatChangeArrow(uses.change)}</span>
              <span className="sr-only">{formatChange(uses.change)}</span>
            </>
          )}{" "}
          since {formatShortDay(uses.since)}
        </span>
        {reposAdded ? <span>{reposAdded}</span> : null}
      </p>
      <DashboardChart title={`Uses of ${packageName} over time`} config={uses.config} view={uses.view} compact />
    </section>
  );
}
