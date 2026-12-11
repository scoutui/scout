---
"@scoutui/web-app": minor
---

The dashboard's worker now sends Scout an anonymous usage ping once a day, starting a day after it first runs: the dashboard's version, how many repos, scans, saved charts, tags and lifecycle records it stores, how many people signed in during the last 30 days, and how many repos use each framework. It never sends names, email addresses or code. [Telemetry](https://scoutui.dev/docs/reference/telemetry) lists every field, and [Privacy](https://scoutui.dev/privacy) says how we handle it. To turn it off, set `telemetry.enabled: false` in the Helm chart's values, or `SCOUTUI_TELEMETRY=false` or `DO_NOT_TRACK=1` on the worker. At start, a worker with the ping on logs `[worker] usage ping on:` and how to turn it off. Only the published image sends the ping; a dashboard run from a clone of the repository never does.
