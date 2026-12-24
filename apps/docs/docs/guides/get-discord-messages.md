---
description: "Have Scout post to a Discord channel when a scan adds uses of deprecated components or finishes a migration: create a webhook in Discord, add the channel in Settings with its messages and repos, and fix a channel that stops getting messages."
sidebar_label: "Get Discord messages"
---

# Get Discord messages about deprecated components

Hear in Discord when a scan adds uses of [deprecated](/docs/reference/glossary#deprecated) components, and when a repo finishes a migration. For example, when a scan of `acme/web` adds 2 uses of `LegacyButton` from `@acme/ui-legacy`, Scout posts a message to `#web-platform`. Only Admins can add, test, edit, and remove channels.

Discord channels get the same two messages as Slack channels, about the same scans. [What Scout sends](/docs/guides/get-slack-messages#what-scout-sends) describes both.

## Create a webhook in Discord {#create-a-webhook-in-discord}

Scout posts through a Discord *webhook*: a URL that posts messages to one channel. To create one, you need the **Manage Webhooks** permission.

1. In Discord, open **Server Settings** > **Integrations** > **Webhooks** and press **New Webhook**.
2. Open the new webhook. Enter a name, such as `Scout`, and pick the text channel that gets the messages, such as `#web-platform`. Every message shows this name.
3. To give the messages Scout's icon, download [`scout-icon-1024.png`](https://raw.githubusercontent.com/scoutui/scout/main/branding/png/scout-icon-1024.png) and upload it as the webhook's picture.
4. Press **Copy Webhook URL**, then save your changes. The URL starts with `https://discord.com/api/webhooks/`.

To post in a thread, add `?thread_id=` and the thread's ID to the end of the URL. A webhook for a forum channel works only with a thread.

:::warning
Anyone with the URL can post to the channel. Keep it secret, as you would a password.
:::

## Add the channel in Scout

1. Select **Settings**, the gear at the right of the top bar. On a phone, it's in the menu at the end of the bar.
2. On the **Notifications** tab, press **Add** and select **Discord channel**.
3. Enter a **Name**, such as `#web-platform`, and paste the URL into **Webhook URL**. The name is only how Scout lists the channel. The webhook decides where messages go.
4. Choose the **Messages** and **Repos** the channel gets.
5. Press **Send test**. Scout posts an example of **New deprecated uses**, or of **Finished migrations** if you ticked only that, with made-up components and no links. If the test fails, the reason appears under the URL.
6. Press **Add**.

To change any of this later, press **Edit** on the channel's row. Scout doesn't show the saved URL again. To change it, press **Replace**, paste the new one, and press **Save**. Until then, Scout keeps using the saved one. To stop the messages, [remove the channel](/docs/guides/get-slack-messages#remove-a-channel) as you would a Slack one.

## Read a message

A message lists up to 10 migrations and retirements, and says how many more there are. Under each name in **New deprecated uses** are its uses, with how many are new in brackets, and the files with more uses than in the scan before.

Discord limits how long a message can be. A migration whose file names don't fit, or that has more than 10 files, shows how many files there are instead.

The title and **View changes** open the repo's page on that scan, and **View commits** compares its commit with the one before on your git host. If the title isn't a link, the worker has no `AUTH_URL`. Give it the web server's value.

## If messages stop arriving

When Scout gives up on a message, the channel's row in **Settings** says when and why, and Scout doesn't send that message again. The line clears once Scout sends a later one.

**History** on the row lists the last 30 days of messages and tests, and says what happened to each one. The reasons it and the row give mean:

- **HTTP 404** or **HTTP 401**: Discord no longer takes messages through the URL, usually because someone deleted the webhook. [Create a new one](#create-a-webhook-in-discord), then press **Edit** on the row, replace the URL, and press **Save**.
- **HTTP 400**: Discord didn't accept the message, and the worker's log gives its error code. With `error 220001`, the webhook is for a forum channel: use one for a text channel, or add a thread to the URL. With `error 10003`, the thread in the URL doesn't exist: check its ID. With any other code, [report the line as a bug](https://github.com/scoutui/scout/issues).
- **HTTP 429**, or **HTTP 500** and higher: Discord asked Scout to slow down, or had a problem of its own, on the fifth and last try. Scout still sends later messages.
- **No answer**: the worker couldn't connect to Discord, or got no answer in time. Check that the worker can reach `https://discord.com`. **Send test** checks only the web server, so a test can work while messages about scans fail.
- **AUTH_SECRET has changed**: Scout can't read the saved URL. If you changed `AUTH_SECRET` on purpose, replace the URL. Otherwise, give the worker the same value as the web server.
- **The worker has no AUTH_SECRET**: give the worker the same `AUTH_SECRET` as the web server.

The worker's log has a line for every try, in [the same form as for Slack channels](/docs/guides/get-slack-messages#if-messages-stop-arriving). When Discord gives an error code, the line has it after the status, such as `HTTP 404, error 10015`.

## Next

[Migrations and retirements](/docs/guides/dashboard/track-a-migration) shows how to record a component's replacement or retirement, which is what makes it deprecated.
