import type { CohortSeries, DashboardConfig, DashboardView } from "@scoutui/web-shared";
import { figureView, OTHERS } from "@/lib/chart-figure";
import { barColors, chartLines, drawnChartCohorts, expandRowShares, lineColors, OTHERS_KEY, savedChartCohorts, seriesToRows, visibleView } from "@/lib/dashboard-chart-data";

const W = 112;
const H = 32;
const PAD = 3;

/** The minimal cohort shape the mini marks need. */
type SparkPoint = { cohortKey: string; color: string; value: number };

/**
 * A small SVG preview of a dashboard, sized for a list row. Each kind mirrors its
 * full chart: trend lines, with a wash under a lone one, horizontal bars, or stacked
 * share bands. A chart over time shows its saved range, with its scans spaced by date, and only the lines it draws,
 * stacked with an Everything else band where it stacks.
 * `uid` namespaces the SVG gradient ids per row.
 */
export function DashboardSparkline({
  uid,
  config,
  view,
}: {
  uid: string;
  config: DashboardConfig;
  view: DashboardView | null;
}) {
  if (!view) return <EmptySpark />;
  const gid = `spark-${uid.replace(/[^a-zA-Z0-9_-]/g, "-")}`;
  const drawn = drawnChartCohorts(view);
  const cohorts = savedChartCohorts(config.cohorts, drawn);
  const colors = view.kind === "series" ? new Map([...lineColors(chartLines(cohorts, drawn).cohorts, config.lines), [OTHERS_KEY, OTHERS.color]]) : barColors(cohorts);
  const shown = figureView(config, visibleView(config, view, config.range ?? "all").view);
  if (config.chartType === "trend") {
    return shown.kind === "series" ? <TrendSpark gid={gid} series={shown.series} colors={colors} /> : <EmptySpark />;
  }
  if (config.chartType === "stacked-share") {
    return shown.kind === "series" ? <ShareSpark series={shown.series} colors={colors} /> : <EmptySpark />;
  }
  if (view.kind === "series") return <EmptySpark />;
  return <BarsSpark points={view.points.map((p) => ({ cohortKey: p.cohortKey, color: colors.get(p.cohortKey) ?? "", value: p.value }))} />;
}

function Frame({ children }: { children: React.ReactNode }) {
  return (
    <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} aria-hidden="true" focusable="false" className="shrink-0">
      {children}
    </svg>
  );
}

function TrendSpark({ gid, series, colors }: { gid: string; series: CohortSeries[]; colors: ReadonlyMap<string, string> }) {
  const values = series.flatMap((s) => s.points.map((p) => p.value));
  if (values.length === 0) return <EmptySpark />;
  const max = Math.max(1, ...values);
  const xAt = dateScale(series.flatMap((s) => s.points.map((p) => Date.parse(p.t))));
  const yAt = (v: number) => H - PAD - (v / max) * (H - 2 * PAD);
  const lone = series.length === 1;
  return (
    <Frame>
      {lone ? (
        <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" style={{ stopColor: colors.get(series[0]?.cohortKey ?? ""), stopOpacity: 0.22 }} />
          <stop offset="100%" style={{ stopColor: colors.get(series[0]?.cohortKey ?? ""), stopOpacity: 0.02 }} />
        </linearGradient>
      ) : null}
      {series.map((s) => {
        const color = colors.get(s.cohortKey);
        const [first] = s.points;
        const last = s.points[s.points.length - 1];
        if (first === undefined || last === undefined) return null;
        if (s.points.length === 1) {
          return <circle key={s.cohortKey} cx={xAt(Date.parse(first.t))} cy={yAt(first.value)} r={2} fill={color} />;
        }
        const line = s.points
          .map((p, i) => `${i === 0 ? "M" : "L"}${xAt(Date.parse(p.t)).toFixed(1)},${yAt(p.value).toFixed(1)}`)
          .join(" ");
        const area = `${line} L${xAt(Date.parse(last.t)).toFixed(1)},${H - PAD} L${xAt(Date.parse(first.t)).toFixed(1)},${H - PAD} Z`;
        return (
          <g key={s.cohortKey}>
            {lone ? <path d={area} fill={`url(#${gid})`} stroke="none" /> : null}
            <path d={line} fill="none" stroke={color} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" />
            <circle cx={xAt(Date.parse(last.t))} cy={yAt(last.value)} r={2} fill={color} />
          </g>
        );
      })}
    </Frame>
  );
}

/** Horizontal mini bars, one row per cohort, as in the full chart. */
function BarsSpark({ points }: { points: SparkPoint[] }) {
  if (points.length === 0) return <EmptySpark />;
  const ranked = [...points].sort((a, b) => b.value - a.value);
  const max = Math.max(1, ...ranked.map((p) => p.value));
  const slot = (H - 2 * PAD) / ranked.length;
  const bh = Math.max(2.5, Math.min(6, slot - 1.5));
  return (
    <Frame>
      {ranked.map((p, i) => {
        const w = Math.max(1.5, (p.value / max) * (W - 2 * PAD));
        const y = PAD + i * slot + (slot - bh) / 2;
        return <rect key={p.cohortKey} x={PAD} y={y} width={w} height={bh} rx={1.5} fill={p.color} />;
      })}
    </Frame>
  );
}

/** 100%-stacked mini area over scans; a single-scan dashboard falls back to the flat bands. */
function ShareSpark({ series, colors }: { series: CohortSeries[]; colors: ReadonlyMap<string, string> }) {
  const keys = series.map((s) => s.cohortKey);
  const rows = expandRowShares(seriesToRows(series), keys);
  const [firstRow] = rows;
  if (firstRow === undefined) return <EmptySpark />;
  if (rows.length === 1) {
    const segs = series.map((s) => ({ cohortKey: s.cohortKey, color: colors.get(s.cohortKey) ?? "", value: Number(firstRow[s.cohortKey] ?? 0) }));
    return <StackedBandsSpark points={segs} />;
  }
  // biome-ignore lint/complexity/useLiteralKeys: index-signature access requires bracket notation (noPropertyAccessFromIndexSignature)
  const times = rows.map((row) => Number(row["ts"]));
  const xAt = dateScale(times);
  const yAt = (frac: number) => PAD + (1 - frac) * (H - 2 * PAD);
  let lower = rows.map(() => 0);
  const bands = series.map((s) => {
    const upper = lower.map((lo, ti) => lo + Number(rows[ti]?.[s.cohortKey] ?? 0));
    const top = upper.map((u, ti) => `${ti === 0 ? "M" : "L"}${xAt(times[ti] ?? 0).toFixed(1)},${yAt(u).toFixed(1)}`).join(" ");
    const back = [...lower.keys()]
      .reverse()
      .map((ti) => `L${xAt(times[ti] ?? 0).toFixed(1)},${yAt(lower[ti] ?? 0).toFixed(1)}`)
      .join(" ");
    const d = `${top} ${back} Z`;
    lower = upper;
    return { key: s.cohortKey, d, color: colors.get(s.cohortKey) ?? "" };
  });
  return (
    <Frame>
      {bands.map((b) => (
        <path key={b.key} d={b.d} fill={b.color} fillOpacity={0.85} />
      ))}
    </Frame>
  );
}

/** Where a time falls across the frame, from the earliest of `times` to the latest; the middle when they are all one. */
function dateScale(times: number[]): (t: number) => number {
  const first = Math.min(...times);
  const last = Math.max(...times);
  return (t) => (last === first ? W / 2 : PAD + ((t - first) / (last - first)) * (W - 2 * PAD));
}

function StackedBandsSpark({ points }: { points: SparkPoint[] }) {
  const total = points.reduce((sum, p) => sum + p.value, 0);
  if (total <= 0) return <EmptySpark />;
  const barH = 10;
  const y = (H - barH) / 2;
  const GAP = 2;
  const usable = W - 2 * PAD - GAP * Math.max(0, points.length - 1);
  let cursor = PAD;
  const segs = points.map((p) => {
    const w = Math.max(2, (p.value / total) * usable);
    const seg = { key: p.cohortKey, x: cursor, w, color: p.color };
    cursor += w + GAP;
    return seg;
  });
  return (
    <Frame>
      {segs.map((s) => (
        <rect key={s.key} x={s.x} y={y} width={s.w} height={barH} rx={2} fill={s.color} />
      ))}
    </Frame>
  );
}

function EmptySpark() {
  return (
    <Frame>
      <line x1={PAD} y1={H / 2} x2={W - PAD} y2={H / 2} stroke="var(--border)" strokeWidth={1} />
    </Frame>
  );
}
