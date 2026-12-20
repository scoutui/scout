
import { notFound, redirect } from "next/navigation";
import { getStorage } from "@/lib/storage";
import { readModelPage } from "@/lib/read-model-page";
import { chartBuilderOptions } from "@/lib/chart-builder-options";
import { isDerivedId } from "@/lib/derived-dashboards";
import { ReadModelState } from "@/components/read-model-state";
import { DashboardBuilder } from "@/components/dashboards/dashboard-builder";
import { privateChart } from "@/components/dashboards/private-chart";
import { EmptyState } from "@/components/ui/empty-state";
import { can } from "@/lib/access";
import { identify } from "@/lib/identity";

export const dynamic = "force-dynamic";
export const metadata = { title: "New chart" };

/** The chart builder, empty or holding a copy of the chart `?from=<id>` names, or the package `?package=<name>` names as its series. */
export default async function NewDashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string | string[]; package?: string | string[] }>;
}) {
  const identity = await identify({ browser: true });
  if (identity?.kind === "guest") redirect("/charts");
  if (!can(identity, "edit")) {
    return <EmptyState titleAs="h1" title="Only Editors can make charts. Ask an Admin for access." />;
  }
  const params = await searchParams;
  const [from] = [params.from].flat();
  const [packageName] = [params.package].flat();
  if (from !== undefined && isDerivedId(from)) notFound();
  const page = await readModelPage(getStorage(), async snapshot => ({
    options: await chartBuilderOptions(snapshot),
    source: from === undefined ? null : await snapshot.getDashboard(from),
  }));
  if (page.state !== "ready") return <ReadModelState {...page} />;
  const { options, source } = page.value;
  if (from !== undefined && !source) notFound();
  if (packageName !== undefined && !options.packages.includes(packageName)) notFound();
  if (source && !can(identity, "view", { chart: source })) return privateChart(source);

  return source ? (
    <DashboardBuilder
      {...options}
      saved={{ id: source.id, name: `Copy of ${source.name}`, description: source.description, config: source.config, visibility: "private" }}
      duplicate
    />
  ) : (
    <DashboardBuilder {...options} startWith={packageName === undefined ? [] : [{ kind: "package", packageName }]} />
  );
}
