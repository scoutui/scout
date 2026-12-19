import type { CohortPoint } from "@scoutui/web-shared";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { NO_KEYS, barOrder } from "@/lib/dashboard-chart-data";
import { METRIC_LABEL, formatPct } from "@/lib/dashboard-format";
import { cn } from "@/lib/utils";
import { CohortBar } from "./cohort-bar";
import { CohortLabelText } from "./cohort-label";
import { ADDED_SCROLL, STACKED_LABEL, type AddedRows } from "./trend-legend-table";

/**
 * One horizontal bar per cohort at the latest scans, largest first, with its uses and their share of the chart's total
 * beside it. In a narrow space each bar sits under its name. `title` names the chart for assistive tech. A cohort with
 * no value comes last and reads "—". With `added`, each row ends with the actions `added` gives it, and the list scrolls
 * on its own as ADDED_SCROLL says.
 */
export function CohortBarChart({
  title,
  points,
  colors,
  deprecatedOnly = NO_KEYS,
  added,
}: {
  title: string;
  points: Array<Pick<CohortPoint, "cohortKey" | "label" | "role"> & { value: number | null }>;
  colors: ReadonlyMap<string, string>;
  deprecatedOnly?: ReadonlySet<string>;
  added?: AddedRows | undefined;
}) {
  const bars = barOrder(points);
  const max = bars[0]?.value || 1;
  const total = points.reduce((sum, p) => sum + (p.value ?? 0), 0) || 1;
  return (
    <div className="@container">
      <Table aria-label={title} flush containerClassName={added && ADDED_SCROLL}>
        <TableHeader className={added && "sticky top-0 z-10"}>
          <TableRow>
            <TableHead>Name</TableHead>
            <TableHead aria-hidden className="@max-2xl:hidden" />
            <TableHead className="text-right">{METRIC_LABEL.count}</TableHead>
            <TableHead className="text-right">{METRIC_LABEL.share}</TableHead>
            {added ? (
              <TableHead>
                <span className="sr-only">Actions</span>
              </TableHead>
            ) : null}
          </TableRow>
        </TableHeader>
        <TableBody>
          {bars.map((p) => {
            const bar = <CohortBar fraction={(p.value ?? 0) / max} color={colors.get(p.cohortKey) ?? ""} />;
            const extra = added?.(p.cohortKey);
            return (
              <TableRow key={p.cohortKey}>
                <TableCell className="w-86 max-w-86 @max-2xl:w-full @max-2xl:max-w-0">
                  <CohortLabelText label={p.label} deprecated={p.role === "deprecated"} deprecatedOnly={deprecatedOnly.has(p.cohortKey)} className={cn("max-w-full", STACKED_LABEL, extra?.muted && "font-normal text-muted-foreground")} />
                  {extra?.note}
                  <div className="mt-1 @2xl:hidden">{bar}</div>
                </TableCell>
                <TableCell className="@max-2xl:hidden">{bar}</TableCell>
                <TableCell className="w-24 text-right font-medium tabular-nums">{p.value === null ? "—" : p.value.toLocaleString()}</TableCell>
                <TableCell className="w-26 text-right tabular-nums text-muted-foreground">{p.value === null ? "—" : formatPct(p.value / total)}</TableCell>
                {extra ? <TableCell className="w-px py-0 whitespace-nowrap">{extra.actions}</TableCell> : null}
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}
