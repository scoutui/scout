---
"@scoutui/web-app": patch
---

A deprecated component's details panel now reports its migration or retirement change over the 3 months its chart shows, rather than over the last 30 days. On a repo's first scan, a deprecated component shows its single point and the **Fill in past scans** link, as other components do, and both say the same thing: **First seen in this scan.** for a component new in the scan, or **This is the repo's first scan.** The chart's title leaves out its period while there's only one scan.
