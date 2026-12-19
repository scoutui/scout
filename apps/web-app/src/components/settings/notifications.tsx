"use client";
import { type ComponentType, type ReactNode, useId, useRef, useState, useTransition } from "react";
import { AlertTriangle, ChevronDown, Plus } from "lucide-react";
import { plural } from "@scoutui/web-shared/client";
import { removeDestination, sendTest } from "@/app/settings/destination-actions";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { actionErrorMessage } from "@/lib/action-error";
import { formatAbsoluteUtc, formatDayTimeUtc } from "@/lib/format-absolute";
import type { Destination } from "@/lib/notification-destinations";
import { DESTINATION_TYPE_NAMES, DESTINATION_TYPES, type DestinationType, NOTIFICATION_MESSAGE_NAMES } from "@/lib/notification-kinds";
import { relativeTime } from "@/lib/relative-time";
import { DiscordChannelDialog, SlackChannelDialog } from "./channel-dialog";
import type { TypeDialogProps } from "./destination-dialog";
import { DestinationIcon } from "./destination-icon";
import { HistoryButton } from "./history-dialog";
import { SendTestButton, useTestResult } from "./send-test-button";
import { SettingsRow } from "./settings-row";
import { WebhookDialog } from "./webhook-dialog";

const ROW_BUTTON = "relative pointer-coarse:after:absolute pointer-coarse:after:inset-x-0 pointer-coarse:after:-inset-y-2";

/** What each type of destination is called in the Add menu and when one is saved, and the dialog that adds and edits it. */
const TYPES: Record<DestinationType, { menuItem: string; noun: string; Dialog: ComponentType<TypeDialogProps> }> = {
  slack: { menuItem: "Slack channel", noun: "Channel", Dialog: SlackChannelDialog },
  discord: { menuItem: "Discord channel", noun: "Channel", Dialog: DiscordChannelDialog },
  webhook: { menuItem: "Webhook", noun: "Webhook", Dialog: WebhookDialog },
};

/**
 * The Settings page's Notifications tab: the channels and webhooks Scout sends its messages to, with an Add menu of
 * the types, and Send test, Edit and Remove on each. `repoIds` are every repo, for choosing a destination's repos. Last
 * sent counts back from `now`, the server's time.
 */
export function Notifications({ destinations, repoIds, now }: { destinations: Destination[]; repoIds: string[]; now: Date }) {
  const [adding, setAdding] = useState<DestinationType | null>(null);
  const [spoken, setSpoken] = useState("");
  const addRef = useRef<HTMLButtonElement>(null);

  return (
    <section aria-labelledby="notifications-title" className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <h2 id="notifications-title" className="text-base font-semibold">Channels and webhooks</h2>
        <DropdownMenu>
          <DropdownMenuTrigger render={<Button ref={addRef} className={ROW_BUTTON} />}>
            <Plus aria-hidden />
            Add
            <ChevronDown aria-hidden />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-44">
            {DESTINATION_TYPES.map((type) => (
              <DropdownMenuItem key={type} onClick={() => {
                setSpoken("");
                setAdding(type);
              }}>
                <DestinationIcon type={type} />
                {TYPES[type].menuItem}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      <p aria-live="polite" className="sr-only">{spoken}</p>
      {destinations.length === 0 ? (
        <p className="text-sm text-muted-foreground">No channels or webhooks</p>
      ) : (
        <ul className="space-y-4">
          {destinations.map((destination) => (
            <li key={destination.id}>
              <DestinationRow destination={destination} repoIds={repoIds} now={now} announce={setSpoken} onRemoved={() => addRef.current?.focus()} />
            </li>
          ))}
        </ul>
      )}
      {DESTINATION_TYPES.map((type) => {
        const { noun, Dialog } = TYPES[type];
        return (
          <Dialog
            key={type}
            open={adding === type}
            onOpenChange={(open) => setAdding(open ? type : null)}
            onSaved={() => setSpoken(`${noun} added`)}
            openerRef={addRef}
            destination={null}
            repoIds={repoIds}
          />
        );
      })}
    </section>
  );
}

/** A destination's icon, name and what it gets, with Send test, Edit and Remove. Remove asks in the row first. */
function DestinationRow({ destination, repoIds, now, announce, onRemoved }: {
  destination: Destination; repoIds: string[]; now: Date; announce: (text: string) => void; onRemoved: () => void;
}) {
  const { id, type, name } = destination;
  const { noun, Dialog } = TYPES[type];
  const [asking, setAsking] = useState(false);
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [testError, setTestError] = useState<string | null>(null);
  const [testResult, setTestResult] = useTestResult();
  const [pending, startTransition] = useTransition();
  const removeRef = useRef<HTMLButtonElement>(null);
  const editRef = useRef<HTMLButtonElement>(null);
  const nameId = useId();

  const ask = (next: boolean) => {
    setError(null);
    setTestError(null);
    setTestResult(undefined);
    setAsking(next);
    removeRef.current?.focus();
  };

  const test = () => {
    if (pending) return;
    setTestError(null);
    setTestResult(undefined);
    announce("");
    startTransition(async () => {
      const result = await sendTest(id);
      setTestResult(result.ok ? "ok" : "failed");
      if (result.ok) announce("Test successful");
      else setTestError(actionErrorMessage(result.error, "change notifications", "Couldn't send the test. Try again."));
    });
  };

  const remove = () => {
    if (pending) return;
    setError(null);
    startTransition(async () => {
      const result = await removeDestination(id);
      if (result.ok) onRemoved();
      else setError(actionErrorMessage(result.error, "change notifications", "Couldn't remove it. Try again."));
    });
  };

  return (
    <div className="space-y-2">
      <SettingsRow
        actions={
          <>
            {asking ? null : (
              <>
                <SendTestButton result={testResult} className={ROW_BUTTON} disabled={pending} focusableWhenDisabled aria-describedby={nameId} onClick={test} />
                <Button
                  ref={editRef}
                  variant="ghost"
                  className={ROW_BUTTON}
                  disabled={pending}
                  focusableWhenDisabled
                  aria-describedby={nameId}
                  onClick={() => {
                    setTestError(null);
                    setTestResult(undefined);
                    announce("");
                    setEditing(true);
                  }}
                >
                  Edit
                </Button>
              </>
            )}
            <Button
              ref={removeRef}
              variant={asking ? "destructive" : "ghost"}
              className={asking ? ROW_BUTTON : `${ROW_BUTTON} text-muted-foreground hover:text-destructive`}
              disabled={pending}
              focusableWhenDisabled
              aria-describedby={nameId}
              onClick={asking ? remove : () => ask(true)}
            >
              Remove
            </Button>
            {asking ? <Button variant="ghost" className={ROW_BUTTON} disabled={pending} onClick={() => ask(false)}>Cancel</Button> : null}
          </>
        }
      >
        <div className="flex gap-3">
          <DestinationIcon type={type} className="mt-0.5" />
          <div className="min-w-0">
            <p id={nameId} className="font-medium wrap-anywhere">{asking ? `Remove ${name}?` : name}</p>
            <DestinationStatus destination={destination} testError={testError} nameId={nameId} now={now} />
          </div>
        </div>
      </SettingsRow>
      {error ? <p role="alert" className="text-xs text-destructive">{error}</p> : null}
      <Dialog
        open={editing}
        onOpenChange={setEditing}
        onSaved={() => announce(`${noun} saved`)}
        openerRef={editRef}
        destination={destination}
        repoIds={repoIds}
      />
    </div>
  );
}

/** Which repos a destination gets messages about, or null when it gets them about every repo. */
function reposLabel({ allRepos, repoIds }: Destination): string | null {
  if (allRepos) return null;
  if (repoIds.length === 0) return "No repos";
  return repoIds.length === 1 ? `${repoIds[0]} only` : plural(repoIds.length, "repo");
}

/**
 * The lines under a destination's name: its type, messages and repos, then why the test just sent failed, when a message
 * last couldn't be sent and why, or when one last was, with its History.
 */
function DestinationStatus({ destination, testError, nameId, now }: {
  destination: Destination; testError: string | null; nameId: string; now: Date;
}) {
  const { type, messages, lastSentAt, failedAt, failureReason } = destination;
  const details = [DESTINATION_TYPE_NAMES[type], messages.map((message) => NOTIFICATION_MESSAGE_NAMES[message]).join(", "), reposLabel(destination)];
  return (
    <>
      <p className="mt-0.5 text-muted-foreground">{details.filter((part) => part !== null).join(" · ")}</p>
      <div className="mt-0.5 flex flex-wrap items-start gap-x-3">
        {testError !== null ? (
          <FailureLine key="test" role="alert">{testError}</FailureLine>
        ) : failedAt !== null ? (
          <FailureLine key="message">
            <span title={formatAbsoluteUtc(failedAt)}>{`Couldn't send on ${formatDayTimeUtc(failedAt)}`}</span>
            {failureReason !== null ? ` · ${failureReason}` : null}
          </FailureLine>
        ) : lastSentAt !== null ? (
          <p title={formatAbsoluteUtc(lastSentAt)} className="text-muted-foreground">{`Last sent ${relativeTime(lastSentAt, now)}`}</p>
        ) : null}
        <HistoryButton destination={destination} describedBy={nameId} />
      </div>
    </>
  );
}

function FailureLine({ role, children }: { role?: "alert"; children: ReactNode }) {
  return (
    <p role={role} className="flex items-start gap-1.5 text-destructive">
      <AlertTriangle aria-hidden className="mt-0.75 size-3.5 shrink-0" />
      <span>{children}</span>
    </p>
  );
}
