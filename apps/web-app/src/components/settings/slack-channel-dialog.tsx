"use client";
import { type RefObject, useId } from "react";
import { flushSync } from "react-dom";
import { addChannel, editChannel, testWebhook } from "@/app/settings/slack-channel-actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { Destination } from "@/lib/notification-destinations";
import { type ConnectionFieldProps, DestinationDialog } from "./destination-dialog";

const CREATE_WEBHOOK = "https://scoutui.dev/docs/guides/get-slack-messages#create-a-webhook-in-slack";
const SAVED_URL = "••••••••••••";

/**
 * Adds a Slack channel, or edits `channel`, through the destination dialog with a webhook URL as Slack's own field. In
 * Edit the saved URL stays hidden, and saving or testing uses it until Replace swaps in an empty URL field.
 */
export function SlackChannelDialog({ open, onOpenChange, onSaved, openerRef, channel, repoIds }: {
  open: boolean; onOpenChange: (open: boolean) => void; onSaved: () => void; openerRef: RefObject<HTMLButtonElement | null>;
  /** The channel to edit, or null to add one. */
  channel: Destination | null;
  /** Every repo, for Only selected repos. */
  repoIds: string[];
}) {
  return (
    <DestinationDialog<string | null>
      open={open}
      onOpenChange={onOpenChange}
      openerRef={openerRef}
      title={channel ? "Edit Slack channel" : "Add Slack channel"}
      submitLabel={channel ? "Save" : "Add"}
      destination={channel}
      repoIds={repoIds}
      connection={channel ? null : ""}
      renderConnection={(field) => <WebhookUrlField {...field} />}
      save={(settings, url) => (channel ? editChannel({ ...settings, id: channel.id, url }) : addChannel({ ...settings, url: url ?? "" }))}
      test={(messages, url) => testWebhook({ url, messages, channelId: channel?.id ?? null })}
      onSaved={onSaved}
    />
  );
}

/**
 * The webhook URL field, or with a null `value`, a masked field described as Hidden and Replace, which swaps in an empty
 * field and focuses it.
 */
function WebhookUrlField({ value, onChange, error, errorId, inputRef }: ConnectionFieldProps<string | null>) {
  const id = useId();
  const hiddenId = `${id}-hidden`;
  const invalid = { "aria-invalid": error !== null || undefined, "aria-describedby": error !== null ? errorId : undefined };
  return (
    <div className="space-y-1.5">
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor={id} className="text-xs font-medium">Webhook URL</label>
        <a
          href={CREATE_WEBHOOK}
          target="_blank"
          rel="noopener noreferrer"
          className="rounded-sm text-xs text-muted-foreground underline decoration-border underline-offset-3 hover:decoration-current"
        >
          Create one in Slack
        </a>
      </div>
      {value === null ? (
        <div className="flex gap-2">
          <Input
            ref={inputRef}
            id={id}
            readOnly
            value={SAVED_URL}
            {...invalid}
            aria-describedby={error !== null ? `${hiddenId} ${errorId}` : hiddenId}
            className="border-border font-mono text-muted-foreground"
          />
          <span id={hiddenId} className="sr-only">Hidden</span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-8"
            aria-label="Replace webhook URL"
            onClick={() => {
              flushSync(() => onChange(""));
              inputRef.current?.focus();
            }}
          >
            Replace
          </Button>
        </div>
      ) : (
        <Input
          ref={inputRef}
          id={id}
          type="url"
          required
          value={value}
          onChange={(event) => onChange(event.target.value)}
          placeholder="https://hooks.slack.com/services/…"
          autoComplete="off"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          {...invalid}
          className="font-mono"
        />
      )}
      {error !== null ? <p id={errorId} role="alert" className="text-xs text-destructive">{error}</p> : null}
    </div>
  );
}
