"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { Download, Ellipsis } from "lucide-react";
import type { ChartVisibility, DashboardView } from "@scoutui/web-shared";
import { deleteDashboard, setDashboardVisibility } from "@/app/charts/dashboard-actions";
import { actionErrorMessage } from "@/lib/action-error";
import { chartExportTable, exportFileName, toCsv, toTsv } from "@/lib/chart-export";
import { figureView, hasFigure } from "@/lib/chart-figure";
import { chartPng } from "@/lib/chart-png";
import { chartLines, drawnChartCohorts, savedChartCohorts, visibleView } from "@/lib/dashboard-chart-data";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLinkItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { type ShownChart, useChartExport } from "./chart-export-context";

/** How long "Image copied" and "Table copied" show. */
const COPIED_MS = 1800;
/** The UTF-8 byte order mark, written first in a downloaded CSV. */
const UTF8_BOM = "\uFEFF";
/** How long a download's file stays readable after its link is clicked. */
const DOWNLOAD_URL_MS = 60_000;

type ExportedChart = ShownChart & { title: string; drawn: DashboardView; part: DashboardView };

/**
 * A chart's actions: an Export menu with its image and table for the chart on screen, and a "⋯" menu with Duplicate
 * for people who can make charts, and sharing (given its `visibility`) and Delete chart… for people who can change
 * the chart. Delete chart… swaps the "⋯" menu for a confirm. Each menu renders only when it has items.
 */
export function ChartMenu({
  id,
  canDuplicate,
  visibility,
  canDelete,
}: {
  id: string;
  canDuplicate: boolean;
  visibility: ChartVisibility | null;
  canDelete: boolean;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const copiedTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const deleteRef = useRef<HTMLButtonElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const deleteChosen = useRef(false);
  const restoreFocus = useRef(false);
  useEffect(() => () => clearTimeout(copiedTimer.current), []);
  useEffect(() => {
    if (confirming) deleteRef.current?.focus();
    else if (restoreFocus.current) triggerRef.current?.focus();
    restoreFocus.current = false;
  }, [confirming]);
  const exported = useChartExport();
  const chart = useMemo<ExportedChart | null>(() => {
    if (!exported) return null;
    const { config, view, range, shown } = exported.chart;
    const drawn = visibleView(config, view, range).view;
    const cohorts = drawnChartCohorts(view);
    const alone = chartLines(savedChartCohorts(config.cohorts, cohorts), cohorts).ticks ? null : shown;
    const part = alone === null || drawn.kind !== "series" ? drawn : { ...drawn, series: drawn.series.filter((s) => s.cohortKey === alone) };
    return { ...exported.chart, shown: alone, title: exported.title, drawn, part };
  }, [exported]);

  const showCopied = (message: string) => {
    clearTimeout(copiedTimer.current);
    setError(null);
    setCopied(message);
    copiedTimer.current = setTimeout(() => setCopied(null), COPIED_MS);
  };
  const showError = (message: string) => {
    clearTimeout(copiedTimer.current);
    setCopied(null);
    setError(message);
  };

  const share = (next: ChartVisibility) =>
    start(async () => {
      setError(null);
      const res = await setDashboardVisibility(id, next);
      if (res.ok) router.refresh();
      else setError(actionErrorMessage(res.error, "change who can see this chart", "Couldn't change who can see the chart. Try again."));
    });

  const chooseDelete = () => {
    deleteChosen.current = true;
    setError(null);
    setConfirming(true);
  };
  const remove = () =>
    start(async () => {
      setError(null);
      const res = await deleteDashboard(id);
      if (res.ok) router.push("/charts");
      else setError(actionErrorMessage(res.error, "delete this chart", "Couldn't delete the chart. Try again."));
    });
  const cancelDelete = () => {
    deleteChosen.current = false;
    restoreFocus.current = true;
    setError(null);
    setConfirming(false);
  };

  const downloadPng = (shown: ExportedChart) => {
    setError(null);
    imageOf(shown).then(
      (blob) => save(blob, exportFileName(shown.title, "png")),
      () => showError("Couldn't make the image. Try again."),
    );
  };
  const copyImage = (shown: ExportedChart) =>
    navigator.clipboard.write([new ClipboardItem({ "image/png": imageOf(shown) })]).then(
      () => showCopied("Image copied"),
      () => showError("Couldn't copy the image. Try again."),
    );
  const downloadCsv = (shown: ExportedChart) => {
    setError(null);
    save(new Blob([UTF8_BOM, toCsv(chartExportTable(shown.config, shown.view, shown.range, shown.shown))], { type: "text/csv;charset=utf-8" }), exportFileName(shown.title, "csv"));
  };
  const copyTable = (shown: ExportedChart) =>
    navigator.clipboard.writeText(toTsv(chartExportTable(shown.config, shown.view, shown.range, shown.shown))).then(
      () => showCopied("Table copied"),
      () => showError("Couldn't copy the table. Try again."),
    );

  const sharing = visibility === "private" || visibility === "everyone";
  if (!chart && !sharing && !canDuplicate && !canDelete) return null;
  const image = chart !== null && hasFigure(chart.config, figureView(chart.config, chart.part, chart.drawn, chart.lines));
  const canCopyImage = image && typeof ClipboardItem !== "undefined" && typeof navigator.clipboard?.write === "function";
  const canCopyTable = chart !== null && typeof navigator.clipboard?.writeText === "function";
  const exportItems = chart ? (
    <>
      {image ? <DropdownMenuItem onClick={() => downloadPng(chart)}>Download PNG</DropdownMenuItem> : null}
      <DropdownMenuItem onClick={() => downloadCsv(chart)}>Download CSV</DropdownMenuItem>
      {canCopyImage ? <DropdownMenuItem onClick={() => copyImage(chart)}>Copy image</DropdownMenuItem> : null}
      {canCopyTable ? <DropdownMenuItem onClick={() => copyTable(chart)}>Copy table</DropdownMenuItem> : null}
    </>
  ) : null;

  return (
    <span className="inline-flex items-center gap-2">
      <output className={error ? "text-xs text-destructive" : "text-xs text-muted-foreground empty:hidden"}>
        {error ?? copied}
      </output>
      {exportItems ? (
        <DropdownMenu>
          <DropdownMenuTrigger render={<Button variant="outline" />}>
            <Download aria-hidden />
            Export
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-44">
            {exportItems}
          </DropdownMenuContent>
        </DropdownMenu>
      ) : null}
      {confirming ? (
        <span className="inline-flex items-center gap-1.5">
          <Button ref={deleteRef} variant="destructive" disabled={pending} onClick={remove}>
            {pending ? "Deleting…" : "Delete chart"}
          </Button>
          <Button variant="ghost" disabled={pending} onClick={cancelDelete}>
            Cancel
          </Button>
        </span>
      ) : sharing || canDuplicate || canDelete ? (
        <DropdownMenu>
          <DropdownMenuTrigger render={<Button ref={triggerRef} variant="ghost" size="icon" aria-label="More actions" />}>
            <Ellipsis aria-hidden />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-44" finalFocus={() => !deleteChosen.current}>
            {visibility === "private" ? (
              <DropdownMenuItem disabled={pending} onClick={() => share("everyone")}>Share with everyone</DropdownMenuItem>
            ) : visibility === "everyone" ? (
              <DropdownMenuItem disabled={pending} onClick={() => share("private")}>Make private</DropdownMenuItem>
            ) : null}
            {canDuplicate ? (
              <DropdownMenuLinkItem closeOnClick render={<Link href={`/charts/new?from=${encodeURIComponent(id)}`} />}>
                Duplicate
              </DropdownMenuLinkItem>
            ) : null}
            {canDelete ? (
              <>
                {sharing || canDuplicate ? <DropdownMenuSeparator /> : null}
                <DropdownMenuItem className="text-destructive data-highlighted:text-destructive" onClick={chooseDelete}>
                  Delete chart…
                </DropdownMenuItem>
              </>
            ) : null}
          </DropdownMenuContent>
        </DropdownMenu>
      ) : null}
    </span>
  );
}

function imageOf(shown: ExportedChart): Promise<Blob> {
  return chartPng({
    title: shown.title,
    config: shown.config,
    view: shown.part,
    whole: shown.drawn,
    lines: shown.lines,
    paths: shown.paths,
    host: window.location.host,
    exportedAt: new Date(),
  });
}

function save(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), DOWNLOAD_URL_MS);
}
