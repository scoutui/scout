---
description: "Have Scout post to a webhook of your own when a scan adds uses of deprecated components or finishes a migration: check the signature in your receiver, add the webhook in Settings, replace its signing secret, and fix a webhook that stops getting messages."
sidebar_label: "Send messages to a webhook"
---

# Send Scout's messages to a webhook

Get Scout's messages as JSON in a tool of your own, to open a ticket when a repo adds uses of a [deprecated](/docs/reference/glossary#deprecated) component, for example, or to update a tracker when a repo finishes a migration. The messages are the same two that [Slack channels get](/docs/guides/get-slack-messages#what-scout-sends). Only Admins can add, test, edit, and remove webhooks.

## Write the receiver

Scout signs every message, so your receiver can tell that it came from your dashboard. This one uses the [`standardwebhooks`](https://www.npmjs.com/package/standardwebhooks) package, which also has versions for other languages:

```js title="receiver.mjs"
import { createServer } from "node:http";
import { Webhook } from "standardwebhooks";

const webhook = new Webhook(process.env.SCOUT_WEBHOOK_SECRET);

createServer(async (request, response) => {
  let body = "";
  for await (const chunk of request.setEncoding("utf8")) body += chunk;

  let message;
  try {
    message = webhook.verify(body, request.headers);
  } catch {
    response.writeHead(401).end();
    return;
  }

  response.writeHead(204).end();
  console.log(message.type, message.data.repo);
}).listen(3001);
```

- **Verify the body as it arrived.** Parsing it and writing it out again can change it, and then the signature doesn't match.
- **Answer before you do slow work.** Scout tries again when it gets no 2xx answer within 15 seconds.
- **Ignore a `webhook-id` you already have.** Scout sends the same message again when your answer doesn't reach it.

[Webhook messages](/docs/reference/webhook-messages) lists every field and header.

## Add the webhook in Scout

1. Select **Settings**, the gear at the right of the top bar. On a phone, it's in the menu at the end of the bar.
2. On the **Notifications** tab, press **Add** and select **Webhook**.
3. Enter a **Name**, such as `Release tracker`, and your receiver's **URL**.
4. Press **Copy** next to **Signing secret**, give the secret to your receiver, and start it. `receiver.mjs` reads the secret from `SCOUT_WEBHOOK_SECRET`.
5. Choose the **Messages** and **Repos** the webhook gets.
6. Press **Send test**. Scout posts an example of the first message you ticked, signed with the secret and marked `"test": true`. If your receiver doesn't answer with a 2xx status, the reason appears under the URL.
7. Press **Add**.

:::warning
Scout shows the signing secret only in this dialog. If you lose it, [replace it](#replace-the-url-or-the-signing-secret).
:::

## Replace the URL or the signing secret

1. Press **Edit** on the webhook's row.
2. To change the URL, press **Replace** and enter the new one.
3. To change the secret, press **Regenerate**, then **Copy**, and give the new secret to your receiver.
4. To check both before you save, press **Send test**. Scout signs the test with the new secret.
5. Press **Save**.

Until you save, Scout signs messages about scans with the old secret. To miss none in between, have your receiver accept either secret until you've saved.

## If messages stop arriving

When Scout gives up on a message, the webhook's row in **Settings** says when and why, and Scout doesn't send that message again. The line clears once Scout sends a later one.

**History** on the row lists the last 30 days of messages and tests, and says what happened to each one. The reasons it and the row give mean:

- **HTTP 500**, or another status: your receiver answered with that status on the last try. `HTTP 401` from `receiver.mjs` usually means that the secrets don't match, so check the one your receiver has, or [replace it](#replace-the-url-or-the-signing-secret). `receiver.mjs` also answers 401 when its clock is more than 5 minutes out.
- **No answer**: Scout couldn't connect, or got no answer in time. Check that the worker can reach the URL. **Send test** checks only the web server, so a test can work while messages about scans fail.
- **Address not allowed**: the URL points to an [address Scout doesn't send to](/docs/reference/webhook-messages#addresses). Replace it.
- **AUTH_SECRET has changed**: Scout can't read the saved URL and signing secret. If you changed `AUTH_SECRET` on purpose, replace both. Otherwise, give the worker the same value as the web server.
- **The worker has no AUTH_SECRET**: give the worker the same `AUTH_SECRET` as the web server.

The worker's log has a line for every try, as [with Slack channels](/docs/guides/get-slack-messages#if-messages-stop-arriving).

## Next

[Migrations and retirements](/docs/guides/dashboard/track-a-migration) shows how to record a component's replacement or retirement, which is what makes it deprecated.
