"use client";
import { addDestination, editDestination, testDestination } from "@/app/settings/destination-actions";
import type { DestinationType } from "@/lib/notification-kinds";
import { MASK, UrlField } from "./connection-fields";
import { DestinationDialog, type TypeDialogProps } from "./destination-dialog";

/** What differs between the chat apps' dialogs: the name the app goes by, an example of its webhook URLs, and the guide that creates one. */
type ChatApp = { type: Exclude<DestinationType, "webhook">; name: string; urlExample: string; createWebhook: string };

const SLACK: ChatApp = {
  type: "slack",
  name: "Slack",
  urlExample: "https://hooks.slack.com/services/…",
  createWebhook: "https://scoutui.dev/docs/guides/get-slack-messages#create-a-webhook-in-slack",
};

const DISCORD: ChatApp = {
  type: "discord",
  name: "Discord",
  urlExample: "https://discord.com/api/webhooks/…",
  createWebhook: "https://scoutui.dev/docs/guides/get-discord-messages#create-a-webhook-in-discord",
};

/**
 * Adds a channel in a chat app, or edits `destination`, through the destination dialog with a webhook URL as the app's
 * own field. In Edit the saved URL stays hidden, and saving or testing uses it until it's replaced.
 */
function ChannelDialog({ app: { type, name, urlExample, createWebhook }, destination, ...dialog }: TypeDialogProps & { app: ChatApp }) {
  return (
    <DestinationDialog<string | null>
      {...dialog}
      destination={destination}
      title={`${destination ? "Edit" : "Add"} ${name} channel`}
      submitLabel={destination ? "Save" : "Add"}
      connection={() => (destination ? null : "")}
      renderConnection={(field) => (
        <UrlField
          {...field}
          label="Webhook URL"
          placeholder={urlExample}
          savedText={MASK}
          replaceLabel="Replace webhook URL"
          docs={{ href: createWebhook, text: `Create one in ${name}` }}
        />
      )}
      save={(settings, url) => {
        const input = { ...settings, type, url, secret: null };
        return destination ? editDestination({ ...input, id: destination.id }) : addDestination(input);
      }}
      test={(messages, url) => testDestination({ type, url, secret: null, messages, id: destination?.id ?? null })}
    />
  );
}

export function SlackChannelDialog(props: TypeDialogProps) {
  return <ChannelDialog {...props} app={SLACK} />;
}

export function DiscordChannelDialog(props: TypeDialogProps) {
  return <ChannelDialog {...props} app={DISCORD} />;
}
