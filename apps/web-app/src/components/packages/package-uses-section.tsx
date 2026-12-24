import { DashboardChart } from "@/components/dashboards/dashboard-chart";
import { TextLink } from "@/components/ui/text-link";
import { formatReposAdded } from "@/lib/dashboard-format";
import { hrefWithQuery } from "@/lib/query-string";
import type { PackageUses } from "@/lib/package-uses";

/** The chart of a package's uses, and how many repos joined since it starts. The count and change are in the page's bar. */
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
          <TextLink href={hrefWithQuery("/charts/new", [["package", packageName]])} className="text-xs">Open as chart</TextLink>
        ) : null}
      </div>
      {reposAdded ? <p className="mb-2 text-xs/6 tabular-nums text-muted-foreground">{reposAdded}</p> : null}
      <DashboardChart title={`Uses of ${packageName} over time`} config={uses.config} view={uses.view} compact />
    </section>
  );
}
