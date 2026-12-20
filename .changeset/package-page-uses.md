---
"@scoutui/web-app": minor
---

A package's page now opens on its uses over time: the number now, how it changed, and a chart you can open in **Charts**. The line under its name names the repo when only one uses the package. Below it, a link shows what its lifecycle records have left.

Select a component there to go straight to the files that use it. One that several repos have opens in place to list them, so the separate page for a component across repos is gone. Old links to it still work. **no uses** shows the components nothing uses.

**Change** shows how much each component's uses changed since the chart's first day, and a line under the table counts the components gone since then. When several repos use the package, **Version** shows the versions each component is on.

The chart builder counts a package's components in use, not every one ever scanned. The search on **Migrations** stays in the page's address, and a package's whole name in quotes finds only its own records.
