"use client";
import { type FocusEvent, type KeyboardEvent, type MouseEvent, type ReactNode, type SVGProps, useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { AlertTriangle } from "lucide-react";
import { Area, AreaChart, CartesianGrid, DefaultZIndexes, type InverseScaleFunction, type MouseHandlerDataParam, type ScaleFunction, type TooltipContentProps, ZIndexLayer, usePlotArea, useXAxisScale, useYAxisInverseScale, useYAxisScale } from "recharts";
import type { CohortRole, CohortSeries, RepoCoverage } from "@scoutui/web-shared";
import { type ChartConfig, ChartContainer, ChartTooltip, ChartTooltipContent } from "@/components/ui/chart";
import { labelMoved, spread } from "@/lib/chart-figure";
import { LINE_LIMIT, NO_KEYS, cohortChartConfig, lineJoins, scanDetail, seriesToRows, tooltipListScroll, tooltipRowTimestamp, tooltipRows } from "@/lib/dashboard-chart-data";
import { DEPRECATED_ONLY, endLabelLines, fitEndLabel, formatAxisCount, formatMetric, formatScanStamp, sharedPackage, splitCohortLabel } from "@/lib/dashboard-format";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { CohortLabelText, TooltipSeriesName } from "@/components/dashboards/cohort-label";
import { CohortSwatch } from "@/components/dashboards/cohort-swatch";
import { CHART_HEIGHT, DayAxis, VALUE_AXIS, ValueAxis } from "@/components/dashboards/day-axis";
import { type LineTicks, type SeriesChange, type SeriesComponents, TrendLegendTable } from "@/components/dashboards/trend-legend-table";
import { useLineMotion } from "@/components/dashboards/use-line-motion";
import { usePinnedTooltip } from "@/components/dashboards/use-pinned-tooltip";

// Up to this many lines drawn, each line's name sits at its end beside the plot.
const END_LABELS_UP_TO = LINE_LIMIT;
// Where the names don't fit beside the plot, up to this many lines are named inside it at rest.
const INSIDE_NAMES_UP_TO = 4;
// From this many series the legend is a sortable table, unless the chart has each series' change.
const TABLE_LEGEND_FROM = 5;
// End labels: the name's text and the text after it, then in px, the line height, the widest a name and its package
// share one line, the gap from the plot to a label, and the room the warning triangle takes before a deprecated name.
const NAME_TEXT = { fontSize: 14, fontWeight: 500 };
const REST_TEXT = { fontSize: 13, fontWeight: 400 };
const LABEL_LINE = 18;
const LABEL_COLUMN = 240;
const LABEL_START = 16;
const MARK = 12;
const MARK_ROOM = MARK + 4;
// The most of the chart's width the end labels take beside the plot.
const LABEL_SHARE = 1 / 3;
// The narrowest the plot gets beside the end labels, and the right margin without end labels, in px.
const PLOT_FLOOR = 280;
const NO_LABELS_MARGIN = 4;
// Where a name inside the plot sits from its line's end, above it or below, in px.
const ABOVE = -12;
const BELOW = 24;
// How near the pointer must be to a line on the plot to light it, in px.
const LINE_REACH = 10;

/**
 * Cohort occurrences (or share) over time: a 2px line per cohort, coloured by `colors`, with a gradient wash under a
 * lone one. The lines move to their new shape when the range or metric changes, as `useLineMotion` describes. Up to
 * END_LABELS_UP_TO lines drawn, each line's name sits beside the plot at its end, shortened to take LABEL_SHARE of the
 * chart's width or less, while the plot keeps PLOT_FLOOR px. Without `lines`, each name is a button that lights its line
 * on hover or focus and shows it on its own when pressed. Where the names don't fit beside the plot, each sits inside it
 * at its line's end; with `lines`, or past INSIDE_NAMES_UP_TO lines, only a lit line's does. Hovering a line on the plot, or its legend entry,
 * lights it and dims the rest. A crosshair tooltip lists the series
 * at that scan, and a click or tap on the plot pins it there, as `usePinnedTooltip` describes. A small ring marks each
 * scan where a repo joins a line. From TABLE_LEGEND_FROM series the legend is a table of each
 * series' latest value; with `change`, it is that table from two series, with each series' change since
 * `change.since`. `paths` tells same-named components apart there and at the lines' ends. With no table, a row of names
 * under the chart names the lines when the names can't sit beside it. With `onShownChange`, the line shown on its own is
 * `shown`. With `lines`, the chart draws only `lines.drawn`, the table ticks which, no line shows on its own, and the tooltip says how many more the chart has. A search in the table finds rows and leaves the lines drawn as they are.
 * With `from`, the x-axis starts there and points before it fall outside the plot. `title` names the chart for
 * assistive tech. With `used`, the legend is that table whatever the number of series, with the components one repo
 * still uses behind each; it also shows while there are too few scans to draw a line. `compact` draws a short chart
 * with no names on it, for a section that already names its one line.
 */
export function CohortTrendChart({
  title,
  series: allSeries,
  coverage,
  colors,
  deprecatedOnly = NO_KEYS,
  metric,
  showLegend = true,
  from = null,
  change,
  paths,
  shown: shownProp,
  onShownChange,
  used,
  compact = false,
  lines,
}: {
  title: string;
  series: CohortSeries[];
  coverage: RepoCoverage;
  colors: ReadonlyMap<string, string>;
  deprecatedOnly?: ReadonlySet<string>;
  metric: "count" | "share";
  showLegend?: boolean;
  from?: number | null;
  change?: SeriesChange | undefined;
  paths?: Readonly<Record<string, string>> | undefined;
  shown?: string | null | undefined;
  onShownChange?: ((cohortKey: string | null) => void) | undefined;
  used?: SeriesComponents | undefined;
  compact?: boolean;
  lines?: LineTicks | undefined;
}) {
  const motion = useLineMotion(`${metric} ${from}`);
  const [hovered, setHovered] = useState<string | null>(null);
  const [ownShown, setOwnShown] = useState<string | null>(null);
  const shown = lines ? null : shownProp === undefined ? ownShown : shownProp;
  const setShown = onShownChange ?? setOwnShown;
  const [lineHovered, setLineHovered] = useState<string | null>(null);
  const yScale = useRef<YScales | undefined>(undefined);
  const [query, setQuery] = useState("");
  const gradientId = useId();
  const pin = usePinnedTooltip();

  const rows = useMemo(() => seriesToRows(allSeries), [allSeries]);
  const [width, setWidth] = useState<number | null>(null);
  const box = useCallback((el: HTMLDivElement | null) => {
    if (el === null) return;
    setWidth(el.getBoundingClientRect().width);
    const observer = new ResizeObserver(([entry]) => setWidth(entry?.contentRect.width ?? null));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  // Measures the end labels again once the page's sans face has loaded.
  const [, setFontLoaded] = useState(false);
  useEffect(() => {
    if (!document.fonts) return;
    Promise.all([NAME_TEXT, REST_TEXT].map((text) => document.fonts.load(labelFont(text)))).then(
      () => setFontLoaded(true),
      () => {},
    );
  }, []);

  if (rows.length < 2) {
    return (
      <>
        <p className="text-sm text-muted-foreground">
          Trends appear once these repos have been scanned more than once.
        </p>
        {used ? <TrendLegendTable series={allSeries} colors={colors} deprecatedOnly={deprecatedOnly} metric={metric} used={used} shown={null} /> : null}
      </>
    );
  }
  const series = allSeries.filter((s) => (lines ? lines.drawn.includes(s.cohortKey) : shown === null || s.cohortKey === shown));
  const drawnOrder = series.map((s) => s.cohortKey).join();
  const toggleShown = (key: string) => setShown(shown === key ? null : key);
  const pointed = hovered ?? lineHovered;
  const highlighted = shown === null && series.some((s) => s.cohortKey === pointed) ? pointed : null;
  const lineAt = (state: MouseHandlerDataParam) =>
    state.activeTooltipIndex == null ? null : nearestLine(rows[Number(state.activeTooltipIndex)], series.map((s) => s.cohortKey), yScale.current, state.activeCoordinate?.y);
  const config = cohortChartConfig(allSeries);
  const shared = sharedPackage(allSeries.map((s) => s.label));
  const mark = (key: string) => (deprecatedOnly.has(key) ? DEPRECATED_ONLY : undefined);
  const lastTByKey = new Map(series.map((s) => [s.cohortKey, s.points[s.points.length - 1]?.t]));
  const joins = lineJoins(series);
  const lone = series.length === 1;
  const markRoom = (key: string) => (series.find((x) => x.cohortKey === key)?.role === "deprecated" ? MARK_ROOM : 0);
  // Up to END_LABELS_UP_TO lines drawn, each line's name sits beside the plot at its end, once the chart has measured
  // its width and while the names take LABEL_SHARE of it or less and the plot keeps PLOT_FLOOR px.
  const labelled = series.length <= END_LABELS_UP_TO;
  const labelRoom = width === null ? 0 : width * LABEL_SHARE;
  const named =
    !compact && width !== null && labelled
      ? endLabelLines(series, {
          shared,
          mark,
          paths: paths ?? {},
          column: Math.min(LABEL_COLUMN, labelRoom - LABEL_START),
          width: (parts) => lineWidth(parts, 0),
          beside: markRoom,
        })
      : [];
  const widest = labelRoom - LABEL_START;
  const fitted = named.map(({ cohortKey, lines: full }) => {
    const mark = markRoom(cohortKey);
    return { cohortKey, full, lines: fitEndLabel(full, widest, (parts, n) => lineWidth(parts, n) + (n === 0 ? mark : 0)) };
  });
  const column = width === null ? 0 : Math.ceil(Math.max(0, ...fitted.flatMap(({ cohortKey, lines }) => lines.map((line, n) => lineWidth(line, n) + (n === 0 ? markRoom(cohortKey) : 0)))));
  const labelSpace = LABEL_START + column;
  const beside = width !== null && named.length > 0 && labelSpace <= labelRoom && width - VALUE_AXIS - labelSpace >= PLOT_FLOOR;
  const table = showLegend && (used !== undefined || allSeries.length >= (change ? 2 : TABLE_LEGEND_FROM));
  const chips = showLegend && !table && allSeries.length > 1 && width !== null && !beside;
  const ends = fitted.map(({ cohortKey, full, lines }) => {
    const s = series.find((x) => x.cohortKey === cohortKey);
    const end = s?.points.at(-1);
    return { cohortKey, role: s?.role, color: colors.get(cohortKey) ?? "", ts: Date.parse(end?.t ?? ""), value: end?.value ?? 0, lines, full };
  });
  const lit = series.find((s) => s.cohortKey === highlighted);
  const inside = compact || width === null || beside ? [] : [...(lit ? [lit] : []), ...(!lines && series.length <= INSIDE_NAMES_UP_TO ? series.filter((s) => s !== lit) : [])];
  const names = endLabelLines(inside, { shared, mark, paths: {}, column: Number.POSITIVE_INFINITY, width: () => 0, beside: () => 0 }).map(({ cohortKey, lines }) => {
    const s = series.find((x) => x.cohortKey === cohortKey);
    const points = s?.points ?? [];
    return {
      cohortKey,
      role: s?.role,
      color: colors.get(cohortKey) ?? "",
      ts: Date.parse(points.at(-1)?.t ?? ""),
      value: points.at(-1)?.value ?? 0,
      falls: (points.at(-1)?.value ?? 0) < (points[0]?.value ?? 0),
      parts: lines.flat(),
    };
  });

  return (
    <div ref={box} className="@container">
      <ChartContainer ref={pin.ref} onKeyDown={pin.onKeyDown} config={config} className={cn(compact ? "h-30 sm:h-37.5" : CHART_HEIGHT, "w-full", pin.className)}>
        <AreaChart
          title={title}
          data={rows}
          margin={{ left: 0, right: beside ? labelSpace : NO_LABELS_MARGIN, top: beside || compact ? 8 : 24, bottom: 0 }}
          onMouseMove={(state) => setLineHovered(lineAt(state))}
          onMouseLeave={() => setLineHovered(null)}
          onClick={pin.onClick}
        >
          {lone ? (
            <defs>
              <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" style={{ stopColor: colors.get(series[0]?.cohortKey ?? ""), stopOpacity: 0.22 }} />
                <stop offset="100%" style={{ stopColor: colors.get(series[0]?.cohortKey ?? ""), stopOpacity: 0.02 }} />
              </linearGradient>
            </defs>
          ) : null}
          <CartesianGrid vertical={false} stroke="var(--border)" />
          <DayAxis rows={rows} from={from} />
          <ValueAxis tickCount={compact || (width !== null && width < 448) ? 3 : 5} format={(v) => (metric === "share" ? `${Math.round(v * 100)}%` : formatAxisCount(v))} />
          <ScaleProbe into={yScale} />
          <ChartTooltip
            cursor={{ stroke: "var(--border)", strokeWidth: 1 }}
            isAnimationActive={false}
            trigger={pin.pinned ? "click" : "hover"}
            wrapperStyle={{ zIndex: 10, pointerEvents: pin.pinned ? "auto" : "none" }}
            content={(props) => (
              <ScanTooltip
                {...props}
                from={from}
                coverage={coverage}
                series={series}
                config={config}
                shared={shared}
                deprecatedOnly={deprecatedOnly}
                pinned={pin.pinned}
                format={(value) => formatMetric(value, metric)}
                more={lines ? allSeries.length - series.length : 0}
              />
            )}
          />
          {series.map((s) => {
            const color = colors.get(s.cohortKey) ?? "";
            const dimmed = highlighted !== null && highlighted !== s.cohortKey;
            return (
              <Area
                key={`${drawnOrder}:${s.cohortKey}`}
                type="linear"
                name={s.cohortKey}
                dataKey={s.cohortKey}
                stroke={color}
                strokeWidth={2}
                strokeLinecap="round"
                strokeLinejoin="round"
                fill={lone ? `url(#${gradientId})` : "transparent"}
                fillOpacity={dimmed ? 0.15 : 1}
                strokeOpacity={dimmed ? 0.25 : 1}
                className="transition-opacity"
                activeDot={{ r: 4, strokeWidth: 2, stroke: "var(--background)" }}
                dot={(props: { cx?: number; cy?: number; payload?: { t?: string } }) => {
                  // A single end-dot marks the line's tail.
                  const { cx, cy, payload } = props;
                  if (cx != null && cy != null && payload?.t !== lastTByKey.get(s.cohortKey) && joins.get(s.cohortKey)?.has(payload?.t ?? "")) {
                    return <JoinMarker key={`${s.cohortKey}-join-${payload?.t}`} cx={cx} cy={cy} color={color} dimmed={dimmed} />;
                  }
                  if (cx == null || cy == null || payload?.t !== lastTByKey.get(s.cohortKey)) return <g key={`${s.cohortKey}-none-${props.cx}`} />;
                  return (
                    <circle
                      key={`${s.cohortKey}-end`}
                      cx={cx}
                      cy={cy}
                      r={4}
                      fill={color}
                      opacity={dimmed ? 0.25 : 1}
                      className="transition-opacity"
                    />
                  );
                }}
                {...motion}
              />
            );
          })}
          {beside ? <EndLabels labels={ends} shown={shown} dimmed={(key) => highlighted !== null && highlighted !== key} onHover={setHovered} onToggle={lines ? undefined : toggleShown} /> : null}
          {names.length > 0 ? <InsideNames names={names} lit={lit !== undefined} dimmed={(key) => highlighted !== null && highlighted !== key} /> : null}
        </AreaChart>
      </ChartContainer>

      {/* Hovering a legend entry highlights its series and dims the rest; clicking
          it shows only that series. A single series needs no legend: the title names it. */}
      {table ? (
        <TrendLegendTable
          series={allSeries}
          colors={colors}
          deprecatedOnly={deprecatedOnly}
          metric={metric}
          change={change}
          paths={paths}
          used={used}
          query={query}
          onQueryChange={setQuery}
          shown={shown}
          onToggle={!lines && allSeries.length > 1 ? toggleShown : undefined}
          onHover={setHovered}
          lines={lines}
        />
      ) : chips ? (
        <div className="-mx-2.25 mt-2 flex flex-wrap items-center">
          {allSeries.map((s) => (
            <Button
              key={s.cohortKey}
              variant="ghost"
              size="xs"
              aria-pressed={shown === s.cohortKey}
              onClick={() => toggleShown(s.cohortKey)}
              onMouseEnter={() => setHovered(s.cohortKey)}
              onMouseLeave={() => setHovered(null)}
              onFocus={() => setHovered(s.cohortKey)}
              onBlur={() => setHovered(null)}
              className={cn("max-w-full shrink gap-2 pointer-coarse:h-11", (shown ?? highlighted) !== null && (shown ?? highlighted) !== s.cohortKey && "opacity-40")}
            >
              <CohortSwatch color={colors.get(s.cohortKey) ?? ""} role={s.role} />
              {/* Name and package truncate separately: a merged series and its slice
                  share a name, and one truncated string would render them alike. */}
              <CohortLabelText label={s.label} deprecatedOnly={deprecatedOnly.has(s.cohortKey)} />
            </Button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

/** A tooltip row's series name, without the package when every series on the chart shares it. */
function seriesName(label: ReactNode, shared: string | null): ReactNode {
  return shared !== null && typeof label === "string" ? splitCohortLabel(label).name : label;
}

type YScales = { y: ScaleFunction; value: InverseScaleFunction };

/** Hands the chart's y scale and its inverse to `into`, for finding the line under the pointer. */
function ScaleProbe({ into }: { into: { current: YScales | undefined } }) {
  const y = useYAxisScale();
  const value = useYAxisInverseScale();
  useEffect(() => {
    into.current = y && value ? { y, value } : undefined;
  }, [into, y, value]);
  return null;
}

/**
 * The line among `keys`, in the chart's order, that the tooltip marks as under the pointer at `y` (`tooltipRows`), when
 * its value in `row` sits within LINE_REACH px of `y`, or null for none. As in the tooltip, a line with no value in `row`
 * takes no part.
 */
function nearestLine(row: Record<string, string | number> | undefined, keys: readonly string[], scales: YScales | undefined, y: number | undefined): string | null {
  if (row === undefined || scales === undefined || y === undefined) return null;
  const { under } = tooltipRows(
    keys.flatMap((key) => {
      const value = row[key];
      return typeof value === "number" && Number.isFinite(value) ? [{ dataKey: key, value }] : [];
    }),
    Number(scales.value(y)),
  );
  const at = typeof under?.value === "number" ? scales.y(under.value) : undefined;
  return under !== undefined && at !== undefined && Math.abs(at - y) <= LINE_REACH ? under.dataKey : null;
}

/** A ring on a line where a repo joins it, in the line's colour on the page's. */
function JoinMarker({ cx, cy, color, dimmed }: { cx: number; cy: number; color: string; dimmed: boolean }) {
  return <circle cx={cx} cy={cy} r={3} fill="var(--background)" stroke={color} strokeWidth={1.5} opacity={dimmed ? 0.25 : 1} className="transition-opacity" />;
}

type EndLabel = { cohortKey: string; role: CohortRole | undefined; color: string; ts: number; value: number; lines: string[][]; full: string[][] };

/** The chart's x and y scales and its plot area, or null until the chart has them. */
function usePlotScales() {
  const x = useXAxisScale();
  const y = useYAxisScale();
  const plot = usePlotArea();
  return x && y && plot ? { x, y, plot } : null;
}

/**
 * Each label beside the plot at its line's end, moved down or up just clear of the others. A label that moved is joined
 * to its line's end by a leader in the line's colour, and a shortened one shows in full on hover. Hovering a label
 * lights its line. With `onToggle`, each label is a button: focusing it lights its line too, and clicking it, Enter or
 * Space shows that line on its own.
 */
function EndLabels({
  labels,
  shown,
  dimmed,
  onHover,
  onToggle,
}: {
  labels: EndLabel[];
  shown: string | null;
  dimmed: (cohortKey: string) => boolean;
  onHover: (cohortKey: string | null) => void;
  onToggle: ((cohortKey: string) => void) | undefined;
}) {
  const scales = usePlotScales();
  if (!scales) return null;
  const { x, y, plot } = scales;
  const ends = labels.map((label) => ({ ...label, cx: x(label.ts) ?? 0, cy: y(label.value) ?? 0 }));
  const placed = spread(
    ends.map((end) => end.cy),
    plot.y + plot.height,
    ends.map((end) => end.lines.length * LABEL_LINE),
    LABEL_LINE,
  );
  const left = plot.x + plot.width + LABEL_START;
  return (
    <g>
      {ends.map((end, i) => {
        const top = placed[i] ?? end.cy;
        const parts = end.full.flat();
        const shortened = parts.join(" ") !== end.lines.flat().join(" ");
        // A label inside the chart's SVG can't be a button element, so it takes the role.
        const button = onToggle && {
          role: "button",
          tabIndex: 0,
          "aria-pressed": shown === end.cohortKey,
          "aria-label": [...parts, ...(end.role === "deprecated" && !parts.includes(DEPRECATED_ONLY) ? ["deprecated"] : [])].join(" "),
          onClick: (event: MouseEvent) => {
            event.stopPropagation();
            onToggle(end.cohortKey);
          },
          onKeyDown: (event: KeyboardEvent) => {
            event.stopPropagation();
            if (event.key === "Enter" || event.key === " ") {
              event.preventDefault();
              onToggle(end.cohortKey);
            }
          },
          onFocus: (event: FocusEvent) => {
            event.stopPropagation();
            onHover(end.cohortKey);
          },
          onBlur: (event: FocusEvent) => {
            event.stopPropagation();
            onHover(null);
          },
        };
        return (
          <g
            key={end.cohortKey}
            {...button}
            onMouseEnter={() => onHover(end.cohortKey)}
            onMouseLeave={() => onHover(null)}
            opacity={dimmed(end.cohortKey) ? 0.25 : 1}
            className={cn("transition-opacity", button && "cursor-pointer")}
          >
            {shortened ? <title>{parts.join(" ")}</title> : null}
            {labelMoved(end.cy, top) ? (
              <polyline points={`${end.cx + 6},${end.cy} ${end.cx + 10},${end.cy} ${left - 4},${top}`} fill="none" stroke={end.color} strokeWidth={1} />
            ) : null}
            {end.role === "deprecated" ? <AlertTriangle aria-hidden x={left} y={top - MARK / 2} size={MARK} color={end.color} /> : null}
            {end.lines.map((line, n) => (
              <NameText key={`${n}:${line.join(" ")}`} parts={line} line={n} x={left + (n === 0 && end.role === "deprecated" ? MARK_ROOM : 0)} y={top + n * LABEL_LINE} dy={5} />
            ))}
          </g>
        );
      })}
    </g>
  );
}

/** A line of a label's parts: on its first line the name in ink, and every other part muted. */
function NameText({ parts, line, ...props }: { parts: string[]; line: number } & SVGProps<SVGTextElement>) {
  return (
    <text {...props}>
      {parts.map((part, p) => (
        <tspan key={part} {...partText(line, p)} fill={line === 0 && p === 0 ? "var(--foreground)" : "var(--muted-foreground)"}>
          {p > 0 ? ` ${part}` : part}
        </tspan>
      ))}
    </text>
  );
}

type InsideName = { cohortKey: string; role: CohortRole | undefined; color: string; ts: number; value: number; falls: boolean; parts: string[] };

/**
 * Each name inside the plot by its line's end, above the line, or below one that falls, over a halo in the page's
 * colour, and no further left than the plot. Its package shows while both take half the plot or less. A name wider than
 * the plot is left out, and so are names that would run into each other, except the first when it's `lit`.
 */
function InsideNames({ names, lit, dimmed }: { names: InsideName[]; lit: boolean; dimmed: (cohortKey: string) => boolean }) {
  const scales = usePlotScales();
  if (!scales) return null;
  const { x, y, plot } = scales;
  const placed = names
    .map(({ role, ts, value, falls, parts: all, ...name }) => {
      const cy = y(value) ?? 0;
      const below = (falls && cy + BELOW < plot.y + plot.height) || cy + ABOVE - NAME_TEXT.fontSize < 0;
      const parts = lineWidth(all, 0) <= plot.width / 2 ? all : all.slice(0, 1);
      const width = lineWidth(parts, 0) + (role === "deprecated" ? MARK_ROOM : 0);
      const right = Math.max((x(ts) ?? 0) + NO_LABELS_MARGIN, plot.x + width);
      return { ...name, role, parts, at: cy + (below ? BELOW : ABOVE), left: right - width, right };
    })
    .filter(({ left, right }) => right - left <= plot.width);
  return (
    <ZIndexLayer zIndex={DefaultZIndexes.area + 2}>
      {placed.map(({ cohortKey, role, color, parts, at, left, right }) => {
        const meets = (other: (typeof placed)[number]) => Math.abs(other.at - at) < LABEL_LINE && other.left < right && left < other.right;
        if (!(lit && cohortKey === names[0]?.cohortKey) && placed.some((other) => other.cohortKey !== cohortKey && meets(other))) return null;
        return (
          <g key={cohortKey} pointerEvents="none" opacity={dimmed(cohortKey) ? 0.25 : 1} className="transition-opacity">
            {role === "deprecated" ? <AlertTriangle aria-hidden x={left} y={at - MARK + 1} size={MARK} color={color} /> : null}
            <NameText parts={parts} line={0} x={right} y={at} textAnchor="end" stroke="var(--background)" strokeWidth={4} strokeLinejoin="round" paintOrder="stroke" />
          </g>
        );
      })}
    </ZIndexLayer>
  );
}

type LabelText = typeof NAME_TEXT;

/** The text a label's part is set in: its name on the first line, else the text after it. */
function partText(line: number, part: number): LabelText {
  return line === 0 && part === 0 ? NAME_TEXT : REST_TEXT;
}

let measure: OffscreenCanvasRenderingContext2D | null | undefined;

/** The page's sans face in `text`'s size and weight, as a CSS font. */
function labelFont({ fontSize, fontWeight }: LabelText): string {
  return `${fontWeight} ${fontSize}px ${getComputedStyle(document.documentElement).getPropertyValue("--font-sans").trim() || "sans-serif"}`;
}

/** The width in px of a label's `line` of parts, or 0.6 of the text's size a character where nothing can measure it. */
function lineWidth(parts: string[], line: number): number {
  if (measure === undefined) measure = typeof OffscreenCanvas === "undefined" ? null : new OffscreenCanvas(1, 1).getContext("2d");
  return parts.reduce((sum, part, p) => {
    const text = partText(line, p);
    const shown = p > 0 ? ` ${part}` : part;
    if (!measure) return sum + shown.length * text.fontSize * 0.6;
    measure.font = labelFont(text);
    return sum + measure.measureText(shown).width;
  }, 0);
}

/**
 * A chart over time's tooltip at the hovered scan, headed by `scanTooltipLabel`, with a row for every series. Past
 * eleven rows the list scrolls and fades at an edge with rows beyond it, and the row under the pointer, as `tooltipRows`
 * finds it among the series in `series`' order, is bold and kept in view. `pinned`, the list stays where it is scrolled
 * once it shows that row, and the tooltip's edge darkens. With `stack`, the series are bands stacked in that order.
 * `format` sets each value. With `more`, a muted line after the rows says how many lines the chart doesn't draw.
 */
export function ScanTooltip({
  active,
  payload,
  label,
  coordinate,
  from,
  coverage,
  series,
  config,
  shared,
  deprecatedOnly,
  format,
  stack,
  pinned = false,
  more = 0,
}: Pick<TooltipContentProps, "active" | "payload" | "label" | "coordinate"> & {
  from: number | null;
  coverage: RepoCoverage;
  series: CohortSeries[];
  config: ChartConfig;
  shared: string | null;
  deprecatedOnly: ReadonlySet<string>;
  format: (value: number) => string;
  stack?: readonly string[];
  pinned?: boolean;
  more?: number;
}) {
  const toValue = useYAxisInverseScale();
  const at = coordinate === undefined || toValue === undefined ? undefined : Number(toValue(coordinate.y));
  const order = new Map(series.map((s, i) => [s.cohortKey, i]));
  const inOrder = payload && [...payload].sort((a, b) => (order.get(String(a.dataKey)) ?? 0) - (order.get(String(b.dataKey)) ?? 0));
  const { rows, under } = tooltipRows(inOrder, at, stack);
  const anchor = useRef<HTMLDivElement>(null);
  const placedPinned = useRef(false);
  useEffect(() => {
    const row = anchor.current?.parentElement;
    const list = row?.parentElement;
    if (!row || !list) return;
    const place = (rowTop?: number) => {
      const { scrollTop, above, below, scrollbarRoom } = tooltipListScroll({
        scrollTop: list.scrollTop,
        height: list.clientHeight,
        content: list.scrollHeight,
        pitch: row.offsetHeight + Number.parseFloat(getComputedStyle(list).rowGap),
        scrollbar: list.offsetWidth - list.clientWidth,
        rowTop,
      });
      if (list.scrollTop !== scrollTop) list.scrollTop = scrollTop;
      list.toggleAttribute("data-scrollbar-room", scrollbarRoom);
      list.style.maskImage = `linear-gradient(to bottom, transparent, #000 ${above ? "1rem" : "0px"}, #000 calc(100% - ${below ? "1rem" : "0px"}), transparent)`;
    };
    place(under === undefined || (pinned && placedPinned.current) ? undefined : row.offsetTop - list.offsetTop);
    placedPinned.current = pinned;
    const onScroll = () => place();
    list.addEventListener("scroll", onScroll);
    return () => list.removeEventListener("scroll", onScroll);
  });
  return (
    <ChartTooltipContent
      active={active && tooltipRowTimestamp(payload) !== from}
      payload={rows}
      label={label}
      className={cn(
        "[&>div:last-child]:max-h-[12rem] [&>div:last-child]:overflow-y-auto [&>div:last-child]:overscroll-contain [&>div:last-child[data-scrollbar-room]]:pe-4",
        pinned && "border-foreground/30",
      )}
      labelFormatter={(_, rows) => scanTooltipLabel(rows, coverage, series)}
      formatter={(value, name, item) => (
        <>
          <CohortSwatch color={item?.color ?? ""} role={series.find((s) => s.cohortKey === name)?.role} />
          <div ref={item === (under ?? rows[0]) ? anchor : undefined} className="flex min-w-0 flex-1 items-center justify-between gap-3 leading-none">
            <TooltipSeriesName name={seriesName(config[String(name)]?.label ?? name, shared)} deprecatedOnly={deprecatedOnly.has(String(name))} marked={item === under} />
            <span className={cn("overflow-clip tabular-nums text-foreground", item === under ? "font-semibold" : "font-medium")}>{format(Number(value))}</span>
          </div>
          {more > 0 && item === rows.filter((row) => row.value !== undefined).at(-1) ? <div className="basis-full text-muted-foreground">{`${more.toLocaleString()} more ${more === 1 ? "line" : "lines"}`}</div> : null}
        </>
      )}
    />
  );
}

/**
 * A tooltip's heading: the scan time, and beneath it how many repos the point covers when the chart covers more than
 * one, and which repos join `series` there.
 */
function scanTooltipLabel(payload: ReadonlyArray<{ payload?: unknown }> | undefined, coverage: RepoCoverage, series: CohortSeries[]): ReactNode {
  const ts = tooltipRowTimestamp(payload);
  if (ts === null) return "";
  const detail = scanDetail(coverage, series, ts);
  return (
    <>
      {formatScanStamp(ts)}
      {detail ? <span className="block font-normal text-muted-foreground">{detail}</span> : null}
    </>
  );
}
