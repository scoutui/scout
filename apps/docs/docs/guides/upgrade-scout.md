---
description: "Upgrade the Scout dashboard and the CLI, and fix a scan refused because the CLI is newer or older than the dashboard."
sidebar_label: "Upgrade Scout"
---

# Upgrade Scout

Upgrade the dashboard first, then the CLI in each repo. A CLI that gets ahead of the dashboard can have its scans refused until the dashboard catches up.

## Upgrade the dashboard

The upgrade steps depend on how you deployed the dashboard:

- If you used the Helm chart, follow [Deploy the dashboard → Upgrade](/docs/guides/deploy-the-dashboard#upgrade)
- If you used your own chart, follow [Deploy with your own chart → Upgrade](/docs/guides/deploy-with-your-own-chart#upgrade)

## Upgrade the CLI in a repo

Upgrade `@scoutui/cli` like any other dev dependency:

```bash
npm install --save-dev @scoutui/cli@latest
# or: yarn add -D @scoutui/cli@latest
# or: pnpm add -D @scoutui/cli@latest
```

Commit the change and merge it into the [branch the dashboard tracks](/docs/reference/config).

In a terminal, Scout shows a message when a newer version is available. When your dashboard can't read the new version's scans yet, the message says to wait instead: see [If the CLI is newer or older than the dashboard](#version-messages).

## If the CLI is newer or older than the dashboard {#version-messages}

| Message starts with | Fix |
| --- | --- |
| `Error: Couldn't upload the scan: this CLI is newer than the dashboard.` | Ask whoever runs your dashboard to upgrade it. Until then, run the version the message names, for example `npx @scoutui/cli@0.2.4 scan`, or install that version in the repo so every upload keeps working. |
| `Scout <version> is available, but your dashboard can't read its scans yet.` | Keep the CLI you have. Ask whoever runs your dashboard to [upgrade it](#upgrade-the-dashboard), then [upgrade the CLI](#upgrade-the-cli-in-a-repo). |
| `Error: Couldn't upload the scan: this CLI is too old for the dashboard.` | [Upgrade the CLI](#upgrade-the-cli-in-a-repo). Until you merge your upgrade, run the version the message names, for example `npx @scoutui/cli@0.2.4 scan`. |

`scout auth login` fails the same way, with a message that starts `Error: Couldn't sign in:`. Use the same fixes with `auth login` in place of `scan`, for example `npx @scoutui/cli@0.2.4 auth login`.
