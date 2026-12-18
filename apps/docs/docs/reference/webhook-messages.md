---
description: "What the Scout dashboard posts to a webhook: the two event types, every field of their JSON payloads, the signature headers, which answers count as received, and when it tries again."
sidebar_label: "Webhook messages"
---

# Webhook messages reference

Scout sends each message to a webhook as a `POST` request with a JSON body, signed as the [Standard Webhooks](https://www.standardwebhooks.com/) specification describes. [Send Scout's messages to a webhook](/docs/guides/send-messages-to-a-webhook) shows how to add one and check its signatures.

## Event types

| `type` | Message | When Scout sends it |
| --- | --- | --- |
| `deprecated_uses.increased` | **New deprecated uses** | A scan uses the components of a [lifecycle record](/docs/reference/glossary#lifecycle-record) more than the scan before did |
| `migrations.finished` | **Finished migrations** | A scan no longer uses any component of a lifecycle record that the scan before used |

A scan that does both sends two messages. [When Scout sends them](/docs/guides/get-slack-messages#when-scout-sends-them) lists the scans that send none.

## Headers

| Header | What it is |
| --- | --- |
| `content-type` | `application/json` |
| `user-agent` | `Scout` |
| `webhook-id` | The message's ID. It stays the same each time Scout tries the message again, so a receiver can ignore one it already has |
| `webhook-timestamp` | When Scout sent this try, in seconds since the Unix epoch |
| `webhook-signature` | `v1,` and the signature in base64: an HMAC with SHA-256 of `<webhook-id>.<webhook-timestamp>.<body>` |

The key of the HMAC is the signing secret without its `whsec_` prefix, decoded from base64.

## Payload

| Field | What it is |
| --- | --- |
| `type` | The [event type](#event-types) |
| `timestamp` | When the dashboard received the scan, as an ISO 8601 date and time in UTC. In a test message, when Scout sent it |
| `test` | `true` in a message from **Send test**, whose data is made up. Other messages don't have this field |
| `data.repo` | The repo's ID, such as `acme/web` |
| `data.commit` | The full SHA of the scan's commit |
| `data.previousCommit` | The full SHA of the commit of the scan before |
| `data.changesUrl` | The repo's page on that scan, showing the deprecated components it changed. `null` in a test message, and when the worker has no `AUTH_URL` |
| `data.commitsUrl` | The two commits compared on the repo's git host. `null` in a test message, and when the scan recorded no git remote, or one the dashboard can't read |
| `data.migrations` | One object per lifecycle record, with the fields below. Most new uses first, or most uses before first |

### Fields of every migration

| Field | What it is |
| --- | --- |
| `id` | The lifecycle record's ID, which stays the same from message to message |
| `package` | The deprecated package, or the package the deprecated component comes from, such as `@acme/ui-legacy` |
| `name` | The deprecated component's name. `null` when the record covers the whole package |
| `status` | `superseded` when the record names a replacement, or `retired` when it doesn't |
| `replacement` | With `superseded` only: the replacement's `package` and `name`. `name` is `null` when the replacement is a whole package |
| `reason` | With `retired` only: the reason the record gives |

### Fields of `deprecated_uses.increased`

| Field | What it is |
| --- | --- |
| `uses` | How many [uses](/docs/reference/glossary#use) the scan has |
| `newUses` | How many more that is than in the scan before |
| `files` | The paths of up to 100 files with more uses than in the scan before. `null` when Scout couldn't read the stored file of one of the two scans |
| `fileCount` | How many such files there are in all. `null` when `files` is |

```json title="A deprecated_uses.increased message"
{
  "type": "deprecated_uses.increased",
  "timestamp": "2026-12-14T09:12:00.000Z",
  "data": {
    "repo": "acme/web",
    "commit": "a1b2c3d4e5f60718293a4b5c6d7e8f9012345678",
    "previousCommit": "9f8e7d6c5b4a39281706f5e4d3c2b1a098765432",
    "changesUrl": "https://scout.acme.example/repos/acme%2Fweb?scan=01JF5N3W8QH2ZK7VXB4M9RTC6E&changed=true&deprecated=true",
    "commitsUrl": "https://github.com/acme/web/compare/9f8e7d6c5b4a39281706f5e4d3c2b1a098765432...a1b2c3d4e5f60718293a4b5c6d7e8f9012345678",
    "migrations": [
      {
        "id": "3f8a1c52-6d0e-4b7a-9c35-2e1f7d90ab46",
        "package": "@acme/ui-legacy",
        "name": "LegacyButton",
        "uses": 18,
        "newUses": 2,
        "files": ["src/account/Edit.tsx", "src/checkout/Pay.tsx"],
        "fileCount": 2,
        "status": "superseded",
        "replacement": { "package": "@acme/ui", "name": "Button" }
      }
    ]
  }
}
```

### Fields of `migrations.finished`

| Field | What it is |
| --- | --- |
| `usesBefore` | How many uses the scan before had |

```json title="A migrations.finished message"
{
  "type": "migrations.finished",
  "timestamp": "2026-12-15T17:05:00.000Z",
  "data": {
    "repo": "acme/web",
    "commit": "c3d4e5f60718293a4b5c6d7e8f9012345678a1b2",
    "previousCommit": "a1b2c3d4e5f60718293a4b5c6d7e8f9012345678",
    "changesUrl": "https://scout.acme.example/repos/acme%2Fweb?scan=01JF8Q6T1DPR5YN3GCW0HKJ2ZA&changed=true&deprecated=true",
    "commitsUrl": "https://github.com/acme/web/compare/a1b2c3d4e5f60718293a4b5c6d7e8f9012345678...c3d4e5f60718293a4b5c6d7e8f9012345678a1b2",
    "migrations": [
      {
        "id": "b71e04d9-52c8-4f16-a3ed-08c96f5b2d71",
        "package": "@acme/ui-legacy",
        "name": "LegacyTooltip",
        "usesBefore": 1,
        "status": "retired",
        "reason": "Show the text instead"
      }
    ]
  }
}
```

## Answers and retries

| Answer | What Scout does |
| --- | --- |
| Any 2xx status | Counts the message as received |
| `410` | Gives up on the message at once |
| Any other status, a redirect included | Tries again |
| No answer: Scout can't connect, or 15 seconds pass | Tries again |

Scout tries a message up to five times, waiting 1, 2, 4, then 8 minutes in between. When Scout is going to try a message again and the answer has a `retry-after` header with a number of seconds, Scout waits at least that long, up to a day, before it tries that message or any other already waiting for the webhook. Messages can arrive out of order.

## Addresses

A webhook's URL can start with `https://` or `http://`, and can point to a private network. Scout sends nothing to these addresses, or to a hostname that resolves to one of them:

| Address | What it is |
| --- | --- |
| `169.254.0.0/16` and `fe80::/10` | Link-local addresses, which include most cloud metadata services |
| `0.0.0.0/8` and `::` | Unspecified addresses |
| `fd00:ec2::254` | AWS's metadata service over IPv6 |
| `fd20:ce::254` | Google Cloud's metadata service over IPv6 |
| `fd00:c1::a9fe:a9fe` | Oracle Cloud's metadata service over IPv6 |
| `100.100.100.200` | Alibaba Cloud's metadata service |
| `168.63.129.16` | Azure's platform services |
