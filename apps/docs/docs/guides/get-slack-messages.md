---
description: "Have Scout post to a Slack channel when a scan adds uses of deprecated components: create a webhook in Slack, add the channel in Settings, and fix a channel that stops getting messages."
sidebar_label: "Get Slack messages"
---

# Get Slack messages about new deprecated uses

Hear about new uses of [deprecated](/docs/reference/glossary#deprecated) components when the scan arrives, without opening the dashboard. For example, when a scan of `acme/web` adds 3 uses of `LegacyButton` from `@acme/ui-legacy`, Scout posts a message to `#design-system`. Only Admins can add, test, and remove channels.

## What Scout sends

Each message names the repo and lists the deprecated components with more uses than in the scan before, most new uses first. For each, it gives how many uses are new, how many there are now, and what to use instead or the reason for its retirement.

Below the list, a collapsed section names the files with more uses of each component than in the scan before. A file's name opens the file at the scan's commit. A component with more than 10 such files shows how many instead, linked to the component's page in that repo. A file that moved counts as new.

Then come two links:

- **View changes** opens the repo's page on that scan, with the **deprecated** and **since previous scan** chips on.
- **View commits** opens the repo's git host, comparing the commit of the scan before with the scan's commit.

When the scan recorded no git remote, or one the dashboard can't read, the file names are plain text and the message has no **View commits**.

Scout sends a message when a new scan of a repo's latest commit uses a deprecated component more than the scan before it did. A component the repo didn't use before counts with all its uses. Scout sends nothing for:

- A repo's first scan.
- The first scan after the repo moves to a different CLI version, so a change in how the CLI counts isn't reported as new uses.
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

1. Open the account menu, your initials at the right of the top bar, and select **Settings**.
2. Under **Notifications**, press **Add Slack channel**.
3. Enter a **Name**, such as `Design system team`, and paste the URL into **Webhook URL**. The name is only how Scout lists the channel. The webhook decides where messages go.
4. To check the webhook before you add it, press **Send test**. Scout posts a test message to the channel, and the button briefly shows a check mark. If the test fails, it shows a warning sign instead, and the reason appears under the URL.
5. Press **Add**.

Scout adds the channel without posting to it. To check the webhook later, [send a test message](#send-a-test-message) from the channel's row.

:::warning
Scout encrypts each saved webhook URL with the dashboard's `AUTH_SECRET`. If you change `AUTH_SECRET`, Scout can't read the saved URLs any more, so an Admin has to remove each channel and add it again.
:::

## Send a test message

Press **Send test** on the channel's row. Scout posts a test message to the channel, and the button briefly shows a check mark. If the test fails, it shows a warning sign instead, and the reason appears under the row.

The test message is an example of [what Scout sends](#what-scout-sends), with made-up components and files, and without links.

When a test can't reach Slack or Slack refuses it, the row or the **Add Slack channel** dialog says why:

- **Slack refused the test message.** Slack doesn't take messages through that URL, for example because someone removed the webhook. [Create a webhook](#create-a-webhook-in-slack) again. In the dialog, paste the new URL. For a channel you've added, remove it and add it again with the new URL.
- **Couldn't reach Slack. Try again.** If it happens again, check that the dashboard's web server can reach `https://hooks.slack.com`.

## Remove a channel

Press **Remove** on the channel's row, then **Remove** again to confirm. Scout stops posting to the channel, including messages it hadn't sent yet.

Removing a channel in Scout leaves the webhook in Slack. If you remove the webhook or its app in Slack while the channel is still in Scout, Slack stops taking messages through the URL, and the channel shows [**Couldn't send on**](#if-messages-stop-arriving) the next time Scout tries to post there.

## If messages stop arriving

When Scout gives up on a message, the channel's row in **Settings** says when, such as **Couldn't send on 14 Dec, 09:12 UTC**. Scout doesn't send that message again. The line clears once Scout sends a later message to the channel.

**Send test** doesn't clear the line, and it checks only that the web server can post to Slack. The worker sends the messages about scans, so a test can work while they fail.

The worker's log says why a message wasn't sent. With the Scout chart, this shows the lines:

```bash
kubectl logs deploy/scout-worker | grep '\[worker\] Slack message'
```

Each line starts with `[worker] Slack message to <channel name> about scan <scan id>` and ends with what happened:

- `not sent (HTTP <status>); Slack won't take it, so it won't be tried again` Slack refused the message, for example because someone removed the webhook or its app. [Create a new webhook](#create-a-webhook-in-slack), then remove the channel in Scout and add it again with the new URL.
- `not sent; the worker needs AUTH_SECRET, with the same value as the dashboard's` The worker has no `AUTH_SECRET`. With the Scout chart, upgrade it to 0.20.0 or later. With your own chart, give the worker the web server's value, as in [Set the environment](/docs/guides/deploy-with-your-own-chart#3-set-the-environment).
- `not sent; AUTH_SECRET has changed since the channel was added, so an Admin needs to remove the channel and add it again` The worker's `AUTH_SECRET` isn't the one the web server had when an Admin added the channel. If the worker's value differs from the web server's, give it the same value. If you changed `AUTH_SECRET` on purpose, remove each channel and add it again. Until you do, **Send test** shows **Couldn't read the webhook URL. Remove the channel and add it again.**
- `not sent (<reason>); giving up after 5 tries`, where the reason is an HTTP status, such as `HTTP 503`, or an error, such as `TimeoutError`. The worker couldn't reach Slack, or Slack asked it to slow down, on every try. Check that the worker can reach `https://hooks.slack.com`.

If messages arrive without **View changes**, the worker has no `AUTH_URL`. Give it the web server's value.

## Next

[Migrations and retirements](/docs/guides/dashboard/track-a-migration) shows how to record a component's replacement or retirement, which is what makes it deprecated.
