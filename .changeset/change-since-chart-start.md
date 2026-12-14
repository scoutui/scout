---
"@scoutui/web-app": patch
---

Every change in uses left now says which day it counts from. On the **migrations** page and a repo's **Migrations** tab, each migration and retirement counts from the first day on its chart rather than over the last 30 days, and the page names that day. On the **Migrations** tab, the column reads **Since 31 Jul** when every row starts that day. A package's row adds up its migrations and retirements only when they start on the same day. On a migration's or retirement's chart, the line under the heading follows the period you pick, such as **6 fewer since 14 Sep**, rather than reading "in the last 30 days" over a chart of all time.

A repo's scan button and scan list now name each scan by the day of its commit, such as **Committed 14 Dec**, rather than by when the dashboard received it, so scans uploaded together, as when you fill in a repo's history, no longer all read **Scanned 6m ago**. The list adds the time when two commits share a day, and the year when it isn't the latest scan's. Hover over a scan to see both its commit time and when it was uploaded.
