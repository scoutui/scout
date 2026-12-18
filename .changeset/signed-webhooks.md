---
"@scoutui/web-app": minor
---

Scout can now send its messages to a webhook of your own as well as to Slack. In **Settings**, **Add** opens a menu with **Slack channel** and **Webhook**. A webhook gets **New deprecated uses** and **Finished migrations** as JSON, about every repo or only the ones you select, signed as the [Standard Webhooks](https://www.standardwebhooks.com/) specification describes, so your receiver can check that a message came from your dashboard. Scout shows the signing secret when you add the webhook, and **Regenerate** replaces it. [Webhook messages](https://scoutui.dev/docs/reference/webhook-messages) lists every field.

Each row in **Settings** now shows its type. When a message couldn't be sent, the row keeps showing what the channel or webhook gets and adds the reason, such as **Couldn't send on 14 Dec, 09:12 UTC · HTTP 404**. When Slack answers HTTP 400, **Send test** no longer asks you to replace a webhook that works. The worker's log lines changed too: a message it won't try again now ends with `it won't be tried again` instead of `Slack won't take it, so it won't be tried again`, the line for a changed `AUTH_SECRET` covers signing secrets, and a line gives Slack's error code when Slack sends one.
