---
description: "Have Scout post to a Slack channel when a scan adds uses of deprecated components or finishes a migration: create a webhook in Slack, add the channel in Settings with its messages and repos, edit it, and fix a channel that stops getting messages."
sidebar_label: "Get Slack messages"
---

# Get Slack messages about deprecated components

Hear about new uses of [deprecated](/docs/reference/glossary#deprecated) components, and about the migrations a repo finishes, when the scan arrives, without opening the dashboard. For example, when a scan of `acme/web` adds 3 uses of `LegacyButton` from `@acme/ui-legacy`, Scout posts a message to `#design-system`. When a later scan of `acme/web` no longer uses `LegacyButton`, Scout posts that `acme/web` finished the migration. Only Admins can add, test, edit, and remove channels.

You can also [get the same messages in Discord](/docs/guides/get-discord-messages), or [send them to a webhook](/docs/guides/send-messages-to-a-webhook) for a tool of your own.

## What Scout sends

Scout has two messages. You choose which of them each channel gets and which repos they're about.

Each row of a message is the migration or retirement of one [lifecycle record](/docs/reference/glossary#lifecycle-record). Scout counts a record's uses across every entry point and file, so importing a component from another entry point, or moving it to another file, adds no new uses and doesn't finish its migration. A component that a record on its package and a record of its own both cover counts toward both, and shows under both rows.

### New deprecated uses

Each message names the repo and lists the migrations and retirements whose components have more uses than in the scan before, most new uses first. Each row gives the component's name, or the package's for a record on a whole package, how many uses there are with how many are new in brackets, such as `18 (+2)`, and what to use instead or the reason for its retirement.

Below the list, a collapsed section names each row's files with more uses than in the scan before. A file's name opens the file at the scan's commit. A row with more than 10 such files shows how many instead, linked to the page, in that repo, of the component with the most new uses. A file that moved counts as new.

### Finished migrations

Each message names the repo and lists the migrations and retirements the scan finished, the one with the most uses first: those whose components the scan before used and the scan doesn't. Each row gives the component's name, or the package's for a record on a whole package, how many uses the scan before had, and what to use instead or the reason for its retirement.

### Links

Both messages end with two links:

- **View changes** opens the repo's page on that scan, filtered to deprecated components that changed since the previous scan.
- **View commits** opens the repo's git host, comparing the commit of the scan before with the scan's commit.

When the scan recorded no git remote, or one the dashboard can't read, the file names in **New deprecated uses** are plain text, and neither message has **View commits**.

### When Scout sends them

Scout compares each new scan of a repo's latest commit with the scan before it:

- **New deprecated uses** goes out when the scan uses the components of a lifecycle record more than the scan before did. A record whose components the repo didn't use before counts with all its uses.
- **Finished migrations** goes out when the scan no longer uses any component of a lifecycle record that the scan before used.

Scout sends neither message for:

- A repo's first scan.
- The first scan after the repo moves to a different CLI version, so a change in how the CLI counts isn't reported as a change in uses.
- A rescan of a commit the dashboard already has.
- A scan of an older commit, such as one from [backfill](/docs/guides/fill-in-a-repos-history).
- Scans the dashboard rebuilds after an upgrade.

## Create a webhook in Slack {#create-a-webhook-in-slack}

Scout posts through a Slack *incoming webhook*: a URL that posts messages to one channel.

If your workspace already has an app with incoming webhooks, you can add a webhook to it: start at step 3. Scout's messages then show that app's name and icon.

1. Open [your Slack apps](https://api.slack.com/apps), press **Create New App**, select **Pick features**, and press **Continue**. Enter an **App Name**, such as `Scout`, pick your workspace, and create the app.
2. Open **Incoming Webhooks** and turn on **Activate Incoming Webhooks**.
3. Press **Add New Webhook**, pick the channel, such as `#design-system`, and press **Authorize**. To pick a private channel, you must be a member of it first.
4. Copy the URL under **Webhook URLs for Your Workspace**. It starts with `https://hooks.slack.com/services/`.

If your workspace requires approval for apps, Slack sends the request to the workspace's admins first.

:::warning
Anyone with the URL can post to the channel. Keep it secret, as you would a password.
:::

### Give the app Scout's icon

Messages through a webhook always show the app's name and icon. To use Scout's icon, download [`scout-icon-1024.png`](https://raw.githubusercontent.com/scoutui/scout/main/branding/png/scout-icon-1024.png), which is 1024 by 1024 pixels, and upload it in your app's settings under **Basic Information** > **Display Information**.

## Add the channel in Scout

1. Select **Settings**, the gear at the right of the top bar. On a phone, it's in the menu at the end of the bar.
2. On the **Notifications** tab, press **Add** and select **Slack channel**.
3. Enter a **Name**, such as `Design system team`, and paste the URL into **Webhook URL**. The name is only how Scout lists the channel. The webhook decides where messages go.
4. Under **Messages**, tick the messages the channel gets. Both start ticked.
5. Under **Repos**, keep **All repos**, or select **Only selected repos** and tick the repos the channel gets messages about. To find a repo, type part of its name into **Search repos**. With **All repos**, the channel also gets messages about repos scanned for the first time later.
6. To check the webhook before you add it, press **Send test**. Scout posts a test message to the channel, and the button briefly shows a check mark. If the test fails, it shows a warning sign instead, and the reason appears under the URL.
7. Press **Add**.

Scout adds the channel without posting to it. To check the webhook later, [send a test message](#send-a-test-message) from the channel's row. The row lists the channel's messages, its repos when it doesn't get messages about all of them, and when Scout last sent it one.

:::warning
Scout encrypts each saved webhook URL with the dashboard's `AUTH_SECRET`. If you change `AUTH_SECRET`, Scout can't read the saved URLs any more, so an Admin has to [edit each channel](#edit-a-channel) and replace its webhook.
:::

## Edit a channel

1. Press **Edit** on the channel's row.
2. Change the channel's **Name**, **Messages**, or **Repos**.
3. To post through a different webhook, press **Replace** and paste the new URL into **Webhook URL**.
4. Press **Save**.

The dialog doesn't show the saved webhook URL. Until you press **Replace**, **Send test** and **Save** use the saved webhook. Scout uses the new settings from then on, and doesn't send a waiting message that the channel no longer gets.

When an Admin deletes a repo, it leaves the repos of every channel that chose it. A channel left with none shows **No repos** on its row and gets no messages until you edit it.

## Send a test message

Press **Send test** on the channel's row. Scout posts a test message to the channel, and the button briefly shows a check mark. If the test fails, it shows a warning sign instead, and the reason appears in the row.

The test message is an example of the first message the channel gets, as [Scout sends it](#what-scout-sends): **New deprecated uses** when the channel gets that message, otherwise **Finished migrations**. It has made-up components and files, and no links. In the dialog, the ticked messages decide which example Scout posts.

When a test can't reach Slack or Slack refuses it, the row or the dialog says why:

- **Slack refused the test message.** Slack doesn't take messages through that URL, for example because someone removed the webhook. [Create a webhook](#create-a-webhook-in-slack) again. In the dialog, paste the new URL. For a channel you've added, [edit it](#edit-a-channel) and replace its webhook with the new URL.
- **Couldn't reach Slack. Try again.** If it happens again, check that the dashboard's web server can reach `https://hooks.slack.com`.

## Remove a channel

Press **Remove** on the channel's row, then **Remove** again to confirm. Scout stops posting to the channel, including messages it hadn't sent yet, and deletes its history.

Removing a channel in Scout leaves the webhook in Slack. If you remove the webhook or its app in Slack while the channel is still in Scout, Slack stops taking messages through the URL, and the channel shows [**Couldn't send on**](#if-messages-stop-arriving) the next time Scout tries to post there.

## If messages stop arriving

When Scout gives up on a message, the channel's row in **Settings** says when and why, such as **Couldn't send on 14 Dec, 09:12 UTC · HTTP 404**. Scout doesn't send that message again. The line clears once Scout sends a later message to the channel.

To see which messages those were, press **History** on the row. It lists the last 30 days of messages and tests, newest first, with the repo and what happened to each: **Sent**, why Scout gave up on it, or why it's trying again.

**Send test** and **Replace** don't clear the line. **Send test** checks only that the web server can post to Slack. The worker sends the messages about scans, so a test can work while they fail.

The worker's log has a line for every try. With the Scout chart, this shows the lines:

```bash
kubectl logs deploy/scout-worker | grep -E '\[worker\] (New deprecated uses|Finished migrations) message'
```

Each line starts with the message's name, such as `[worker] New deprecated uses message to <channel name> about scan <scan id>`, and ends with what happened:

- `not sent (HTTP <status>); it won't be tried again`, with Slack's error code after the status when Slack sends one, such as `HTTP 400, invalid_blocks`. Slack refused the message, for example because someone removed the webhook or its app. [Create a new webhook](#create-a-webhook-in-slack), then [edit the channel](#edit-a-channel) in Scout and replace its webhook with the new URL. With `HTTP 400`, the webhook works but Slack couldn't read Scout's message, so [report the line as a bug](https://github.com/scoutui/scout/issues) instead.
- `not sent; the worker needs AUTH_SECRET, with the same value as the dashboard's` The worker has no `AUTH_SECRET`. With the Scout chart, upgrade it to 0.20.0 or later. With your own chart, give the worker the web server's value, as in [Set the environment](/docs/guides/deploy-with-your-own-chart#3-set-the-environment).
- `not sent; AUTH_SECRET has changed since this was saved, so an Admin needs to edit it in Settings and replace its URL and any signing secret` The worker's `AUTH_SECRET` isn't the one the web server had when an Admin saved the channel's webhook. If the worker's value differs from the web server's, give it the same value. If you changed `AUTH_SECRET` on purpose, edit each channel and replace its webhook. Until you do, **Send test** on the channel's row shows **Couldn't read the webhook URL. Edit the channel and replace it.**
- `not sent (<reason>); giving up after 5 tries`, where the reason is an HTTP status, such as `HTTP 503`, or an error, such as `TimeoutError`. The worker couldn't reach Slack, or Slack asked it to slow down, on every try. Check that the worker can reach `https://hooks.slack.com`.

If messages arrive without **View changes**, the worker has no `AUTH_URL`. Give it the web server's value.

## Next

[Migrations and retirements](/docs/guides/dashboard/track-a-migration) shows how to record a component's replacement or retirement, which is what makes it deprecated.
