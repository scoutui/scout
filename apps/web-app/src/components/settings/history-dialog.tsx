"use client";
import { type ReactNode, useId, useRef, useState, useTransition } from "react";
import { AlertTriangle, Check, RotateCw, X } from "lucide-react";
import { showHistory } from "@/app/settings/destination-actions";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { actionErrorMessage } from "@/lib/action-error";
import { formatDayTimeUtc } from "@/lib/format-absolute";
import type { Destination } from "@/lib/notification-destinations";
import type { Delivery, HistoryPage } from "@/lib/notification-history";
import { HISTORY_DAYS, NOTIFICATION_MESSAGE_NAMES } from "@/lib/notification-kinds";

const STACKED_CELL = "max-md:block max-md:p-0";

/** The History button on a destination's row, and the dialog it opens, which reads the destination's history afresh each time. */
export function HistoryButton({ destination: { id, name }, describedBy }: { destination: Destination; describedBy: string }) {
  const [open, setOpen] = useState(false);
  const [history, setHistory] = useState<HistoryPage | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const openerRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const titleId = useId();

  const load = (shown: Delivery[]) => {
    if (pending) return;
    setError(null);
    startTransition(async () => {
      const result = await showHistory(id, shown.at(-1) ?? null);
      if (!result.ok) return setError(actionErrorMessage(result.error, "see the history", "Couldn't load the history. Try again."));
      setHistory({ deliveries: [...shown, ...result.deliveries], more: result.more });
      if (shown.length > 0 && !result.more) listRef.current?.focus();
    });
  };

  return (
    <>
      <Button
        ref={openerRef}
        variant="link"
        aria-describedby={describedBy}
        className="relative h-auto rounded-sm border-0 p-0 font-normal text-foreground underline pointer-coarse:after:absolute pointer-coarse:after:-inset-x-2 pointer-coarse:after:-inset-y-1.5"
        onClick={() => {
          setOpen(true);
          setHistory(null);
          load([]);
        }}
      >
        History
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent finalFocus={openerRef} className="flex max-h-[calc(100dvh-2rem)] max-w-180 flex-col gap-4 max-md:p-4">
          <div className="flex items-start justify-between gap-3">
            <DialogTitle id={titleId} className="min-w-0 wrap-anywhere">{`${name} history`}</DialogTitle>
            <DialogClose render={<Button variant="ghost" size="icon" aria-label="Close history" className="-my-0.5 shrink-0" />}>
              <X aria-hidden />
            </DialogClose>
          </div>
          {history === null ? (
            error === null ? <output className="text-sm text-muted-foreground">Loading…</output> : null
          ) : history.deliveries.length === 0 ? (
            <p className="text-sm text-muted-foreground">{`Nothing in the last ${HISTORY_DAYS} days`}</p>
          ) : (
            <section
              ref={listRef}
              // biome-ignore lint/a11y/noNoninteractiveTabindex: the list scrolls, so the keyboard has to reach it
              tabIndex={0}
              aria-labelledby={titleId}
              className="min-h-0 overflow-y-auto overscroll-contain outline-none focus-visible:ring-3 focus-visible:ring-ring/50 md:panel"
            >
              <DeliveryTable deliveries={history.deliveries} />
              {history.more ? (
                <Button variant="ghost" className="my-1.5" disabled={pending} focusableWhenDisabled onClick={() => load(history.deliveries)}>
                  Show more
                </Button>
              ) : null}
            </section>
          )}
          {error ? <p role="alert" className="text-xs text-destructive">{error}</p> : null}
        </DialogContent>
      </Dialog>
    </>
  );
}

/** When each message was sent or last tried, what it was about and how it went. Below `md` each is a stacked block instead of a table row. */
function DeliveryTable({ deliveries }: { deliveries: Delivery[] }) {
  return (
    <Table className="max-md:block">
      <TableHeader className="max-md:hidden">
        <TableRow>
          <TableHead>Time</TableHead>
          <TableHead>Message</TableHead>
          <TableHead>Repo</TableHead>
          <TableHead>Result</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody className="max-md:block max-md:divide-y">
        {deliveries.map((delivery) => (
          <TableRow key={delivery.id} className="max-md:grid max-md:grid-cols-[1fr_auto] max-md:gap-x-3 max-md:gap-y-1 max-md:py-3">
            <TableCell className={`${STACKED_CELL} text-muted-foreground max-md:col-start-2 max-md:row-start-2 max-md:text-xs/5`}>
              {formatDayTimeUtc(delivery.at)}
            </TableCell>
            <TableCell className={`${STACKED_CELL} max-md:col-span-2 max-md:row-start-1 max-md:whitespace-normal`}>
              {delivery.message === null ? "Test" : NOTIFICATION_MESSAGE_NAMES[delivery.message]}
              {delivery.repoId !== null ? <span className="text-muted-foreground wrap-anywhere md:hidden">{` · ${delivery.repoId}`}</span> : null}
            </TableCell>
            <TableCell className="max-md:hidden whitespace-normal wrap-anywhere">{delivery.repoId}</TableCell>
            <TableCell className={`${STACKED_CELL} whitespace-normal max-md:row-start-2`}>
              <DeliveryResult delivery={delivery} />
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

function DeliveryResult({ delivery: { result, reason, tries } }: { delivery: Delivery }): ReactNode {
  const why = reason ?? "Couldn't send";
  switch (result) {
    case "sent":
      return <span className="flex items-start gap-1.5"><Check aria-hidden className="mt-0.75 size-3.5 shrink-0 text-status-ok" />Sent</span>;
    case "trying-again":
      return (
        <span className="flex items-start gap-1.5 text-status-warn-text">
          <RotateCw aria-hidden className="mt-0.75 size-3.5 shrink-0" />
          {`${why}, trying again`}
        </span>
      );
    case "failed":
      return (
        <span className="flex items-start gap-1.5 text-destructive">
          <AlertTriangle aria-hidden className="mt-0.75 size-3.5 shrink-0" />
          {tries > 1 ? `${why} after ${tries} tries` : why}
        </span>
      );
  }
}
