"use client";
import { addDestination, editDestination, testDestination } from "@/app/settings/destination-actions";
import { MASK, UrlField } from "./connection-fields";
import { DestinationDialog, type TypeDialogProps } from "./destination-dialog";

const CREATE_WEBHOOK = "https://scoutui.dev/docs/guides/get-slack-messages#create-a-webhook-in-slack";

/**
 * Adds a Slack channel, or edits `destination`, through the destination dialog with a webhook URL as Slack's own field.
 * In Edit the saved URL stays hidden, and saving or testing uses it until it's replaced.
 */
export function SlackChannelDialog({ destination, ...dialog }: TypeDialogProps) {
  return (
    <DestinationDialog<string | null>
      {...dialog}
      destination={destination}
      title={destination ? "Edit Slack channel" : "Add Slack channel"}
      submitLabel={destination ? "Save" : "Add"}
      connection={() => (destination ? null : "")}
      renderConnection={(field) => (
        <UrlField
          {...field}
          label="Webhook URL"
          placeholder="https://hooks.slack.com/services/…"
          savedText={MASK}
          replaceLabel="Replace webhook URL"
          docs={{ href: CREATE_WEBHOOK, text: "Create one in Slack" }}
        />
      )}
      save={(settings, url) => {
        const input = { ...settings, type: "slack", url, secret: null } as const;
        return destination ? editDestination({ ...input, id: destination.id }) : addDestination(input);
      }}
      test={(messages, url) => testDestination({ type: "slack", url, secret: null, messages, id: destination?.id ?? null })}
    />
  );
}
