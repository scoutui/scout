---
description: "The anonymous usage ping the Scout dashboard sends once a day: every field it sends, when it sends, where it goes, what it logs, and the settings that turn it off."
sidebar_label: "Telemetry"
---

# Telemetry reference

Once a day, the dashboard's worker sends Scout an anonymous *usage ping*: a few counts that show how many dashboards run Scout, which versions they run, and which frameworks their repos use. The CLI sends no ping. [Privacy](/privacy) says what happens to a ping once it arrives.

## What it sends

The ping is a JSON object with these ten fields and no others.

| Field | What it is |
| --- | --- |
| `install_id` | A random ID the dashboard creates the first time it sends. It identifies the dashboard rather than a person or a company |
| `version` | The dashboard's version |
| `scout_chart` | `true` when Scout's Helm chart deployed the dashboard |
| `repos` | How many repos the dashboard stores |
| `scans` | How many scans it stores |
| `saved_charts` | How many saved charts it has |
| `tags` | How many [tags](/docs/reference/glossary#tag) it has |
| `governance_records` | How many [lifecycle records](/docs/reference/glossary#lifecycle-record) it has |
| `people_signed_in_30d` | How many people signed in from a browser or the CLI during the last 30 days. Guests on a dashboard with guest view aren't counted |
| `repos_by_framework` | How many repos have components of each framework in their latest scan, under five keys: `react`, `vue`, `angular`, `web_components`, and `other`. A repo with several frameworks counts once under each, and any other framework counts as `other` |

```json title="An example ping"
{
  "install_id": "0b6e8f5c-3f1a-4d2e-9c7b-5a4e2f1d8c90",
  "version": "0.14.0",
  "scout_chart": true,
  "repos": 12,
  "scans": 340,
  "saved_charts": 5,
  "tags": 3,
  "governance_records": 8,
  "people_signed_in_30d": 21,
  "repos_by_framework": { "react": 10, "vue": 2, "angular": 0, "web_components": 1, "other": 0 }
}
```

The ping never contains the names of repos, components, packages, or tags, people's names or email addresses, the dashboard's address, or anything from a scan other than the framework counts.

## When it sends

- **First ping:** a day after the worker first runs with the ping on, so after an upgrade too.
- **After that:** once a day. With several worker replicas, one of them sends.
- **A failed send:** the worker gives up after 5 seconds and tries again the next day. A dashboard with no outbound network access works as before.
- **Which dashboards:** only the dashboard's Docker image sends: the published `ghcr.io/scoutui/scout-web-app`, or one you build from the repository's Dockerfile. A dashboard [run with Node from a clone of the repository](/docs/guides/run-the-dashboard-locally) never does.

## Where it goes

The worker sends the ping as a `POST` to `https://telemetry.scoutui.dev/v1/ping`. The receiver's [code is in the Scout repository](https://github.com/scoutui/scout/tree/main/apps/telemetry). It stores the ping's fields and the day it arrived, and nothing else, not even the IP address the request comes from. It keeps each dashboard's pings for 90 days, then only daily totals across every dashboard.

## What the worker logs

| Line | When |
| --- | --- |
| `[worker] usage ping on: …` | At start, when the ping is on. It links [Privacy](/privacy) and says how to turn the ping off |
| `[worker] usage ping sent` | After a send |
| `[worker] usage ping not sent (<reason>); trying again tomorrow` | After a send that failed, such as one with no network access or one that timed out |

## Settings that turn it off

The ping is on by default. Any one of these turns it off:

| Setting | Where |
| --- | --- |
| `telemetry.enabled: false` | The values of [Scout's Helm chart](/docs/guides/deploy-the-dashboard), which sets `SCOUTUI_TELEMETRY=false` on the worker |
| `SCOUTUI_TELEMETRY=false` | The worker's environment. Only `false`, in any case, turns the ping off |
| `DO_NOT_TRACK=1` | The worker's environment. Any value other than `0` turns the ping off |

Only the worker reads these settings. Under [your own chart](/docs/guides/deploy-with-your-own-chart), set them on the worker's container. On the web server they do nothing.
