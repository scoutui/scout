---
"@scoutui/web-app": patch
---

A component's details panel now gives its change since the first day on its chart, such as **32 to 40 uses since 13 Aug** or **28 fewer since 13 Aug**, rather than "in 3 months" for a history that may be shorter, or, for a deprecated component, "in the last 30 days". The chart's title no longer names a period, and its days show the year when the chart crosses one. On a repo's first scan, a deprecated component shows its single point and the **Fill in past scans** link, as other components do, and both say the same thing: **First seen in this scan.** for a component new in the scan, or **This is the repo's first scan.**
