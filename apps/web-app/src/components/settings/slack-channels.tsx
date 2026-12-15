"use client";
import { useId, useRef, useState, useTransition } from "react";
import { AlertTriangle, Plus } from "lucide-react";
import { removeChannel, sendTest } from "@/app/settings/slack-channel-actions";
import { Button } from "@/components/ui/button";
import { actionErrorMessage } from "@/lib/action-error";
import { formatAbsoluteUtc, formatDayTimeUtc } from "@/lib/format-absolute";
import { relativeTime } from "@/lib/relative-time";
import type { SlackChannel } from "@/lib/slack-channels";
import { AddSlackChannelDialog } from "./add-slack-channel-dialog";
import { SettingsRow } from "./settings-row";

const TEST_SENT = "Test sent just now";
const ROW_BUTTON = "max-md:h-8 relative pointer-coarse:after:absolute pointer-coarse:after:inset-x-0 pointer-coarse:after:-inset-y-2";

/**
 * The Settings page's Notifications section: the Slack channels Scout posts new deprecated uses to, with Add Slack
 * channel, and Send test and Remove on each. A test sent from this page shows on its channel until the page reloads.
 */
export function SlackChannels({ channels }: { channels: SlackChannel[] }) {
  const [adding, setAdding] = useState(false);
  const [tested, setTested] = useState<ReadonlySet<string>>(new Set());
  const [spoken, setSpoken] = useState("");
  const addRef = useRef<HTMLButtonElement>(null);

  const markTested = (channelId: string, sent: boolean) => {
    setTested((ids) => {
      const next = new Set(ids);
      if (sent) next.add(channelId);
      else next.delete(channelId);
      return next;
    });
    setSpoken(sent ? TEST_SENT : "");
  };

  return (
    <section aria-labelledby="notifications-title" className="max-w-4xl space-y-3">
      <div className="flex items-center justify-between gap-3">
        <h2 id="notifications-title" className="text-base font-medium">Notifications</h2>
        <Button ref={addRef} size="sm" className={ROW_BUTTON} onClick={() => {
          setSpoken("");
          setAdding(true);
        }}>
          <Plus aria-hidden data-icon="inline-start" />
          Add Slack channel
        </Button>
      </div>
      <p aria-live="polite" className="sr-only">{spoken}</p>
      {channels.length === 0 ? (
        <p className="text-sm text-muted-foreground">No Slack channels</p>
      ) : (
        <ul className="space-y-4">
          {channels.map((channel) => (
            <li key={channel.id}>
              <ChannelRow
                channel={channel}
                tested={tested.has(channel.id)}
                onTested={(sent) => markTested(channel.id, sent)}
                onRemoved={() => addRef.current?.focus()}
              />
            </li>
          ))}
        </ul>
      )}
      <AddSlackChannelDialog open={adding} onOpenChange={setAdding} onAdded={(channelId) => markTested(channelId, true)} openerRef={addRef} />
    </section>
  );
}

/** A channel's name and what it posts, with Send test and Remove. Remove asks in the row first. */
function ChannelRow({ channel, tested, onTested, onRemoved }: {
  channel: SlackChannel; tested: boolean; onTested: (sent: boolean) => void; onRemoved: () => void;
}) {
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const removeRef = useRef<HTMLButtonElement>(null);
  const nameId = useId();

  const ask = (next: boolean) => {
    setError(null);
    setAsking(next);
    removeRef.current?.focus();
  };

  const test = () => {
    if (pending) return;
    setError(null);
    onTested(false);
    startTransition(async () => {
      const result = await sendTest(channel.id);
      if (result.ok) onTested(true);
      else setError(actionErrorMessage(result.error, "change notifications", "Couldn't reach Slack. Try again."));
    });
  };

  const remove = () => {
    if (pending) return;
    setError(null);
    startTransition(async () => {
      const result = await removeChannel(channel.id);
      if (result.ok) onRemoved();
      else setError(actionErrorMessage(result.error, "change notifications", "Couldn't remove the channel. Try again."));
    });
  };

  return (
    <div className="space-y-2">
      <SettingsRow
        actions={
          <>
            {asking ? null : (
              <Button variant="outline" size="sm" className={ROW_BUTTON} disabled={pending} focusableWhenDisabled aria-describedby={nameId} onClick={test}>
                Send test
              </Button>
            )}
            <Button
              ref={removeRef}
              variant={asking ? "destructive" : "ghost"}
              size="sm"
              className={asking ? ROW_BUTTON : `${ROW_BUTTON} text-muted-foreground hover:text-destructive`}
              disabled={pending}
              focusableWhenDisabled
              aria-describedby={nameId}
              onClick={asking ? remove : () => ask(true)}
            >
              Remove
            </Button>
            {asking ? <Button variant="ghost" size="sm" className={ROW_BUTTON} disabled={pending} onClick={() => ask(false)}>Cancel</Button> : null}
          </>
        }
      >
        <p id={nameId} className="font-medium wrap-anywhere">{asking ? `Remove ${channel.name}?` : channel.name}</p>
        <ChannelStatus channel={channel} tested={tested} />
      </SettingsRow>
      {error ? <p role="alert" className="text-xs text-destructive">{error}</p> : null}
    </div>
  );
}

/** The line under a channel's name: when a message last failed, or else what it posts and when it last sent, then a test sent from this page. */
function ChannelStatus({ channel, tested }: { channel: SlackChannel; tested: boolean }) {
  if (channel.failedAt !== null) {
    return (
      <p className="mt-0.5 flex items-start gap-1.5 text-destructive">
        <AlertTriangle aria-hidden className="mt-0.75 size-3.5 shrink-0" />
        <span>
          <span title={formatAbsoluteUtc(channel.failedAt)}>{`Couldn't send on ${formatDayTimeUtc(channel.failedAt)}`}</span>
          {tested ? <span className="text-muted-foreground">{` · ${TEST_SENT}`}</span> : null}
        </span>
      </p>
    );
  }
  return (
    <p className="mt-0.5 text-muted-foreground">
      New deprecated uses
      {tested ? ` · ${TEST_SENT}` : channel.lastSentAt !== null ? (
        <>
          {" · "}
          <span title={formatAbsoluteUtc(channel.lastSentAt)}>{`Last sent ${relativeTime(channel.lastSentAt)}`}</span>
        </>
      ) : null}
    </p>
  );
}
