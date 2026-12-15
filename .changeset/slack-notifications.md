---
"@scoutui/web-app": minor
---

The dashboard can now post to Slack when a scan adds uses of deprecated components. An Admin adds a channel under **Notifications** on the **Settings** page by pasting a Slack webhook URL, and can send a test message to it before or after adding it. Each message names the repo, lists the deprecated components with more uses than in the scan before and what to use instead, names the files with the new uses, and links to the scan's changes and to its commits on the git host. Scout sends one only for a new scan of a repo's latest commit, never for a repo's first scan, a rescan, or a scan of an older commit. A channel whose messages can't be sent shows **Couldn't send on** and when. [Get Slack messages about new deprecated uses](https://scoutui.dev/docs/guides/get-slack-messages) shows how to set it up.

If you deploy with your own chart, the worker now needs `AUTH_SECRET` and `AUTH_URL`, with the same values as the web server: `AUTH_SECRET` to read the saved webhook URLs, and `AUTH_URL` for the links to the dashboard in each message. Changing `AUTH_SECRET` makes saved Slack channels unreadable, so an Admin has to remove each channel and add it again.
