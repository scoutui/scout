---
"@scoutui/web-app": minor
---

The chart of a migration or retirement opened from a repo now links back to that repo's **Migrations** tab. The table under it lists each deprecated component the repo still uses, including each one in a package recorded as a whole, with its uses, how many files they're in, and an **Open usage** link to where they are.

The browser tab now names the migration or retirement on every such chart, for example `Migration: LegacyButton · @acme/ui-legacy → Button · @acme/ui`, instead of `Chart`.

On the **charts** page and a repo's **Migrations** tab, a package with only one migration or retirement shows it as a row of its own, such as `LegacyButton · @acme/ui-legacy`, instead of a package you have to open first. The **Migrations** tab no longer has a heading above its list.

When a chart crosses into a new year, its first date shows the year, such as `9 Nov 2025`, and so does the first date of each later year, on screen and in an exported image. The **Change since** heading in the table under a chart shows the year too. Screen readers now announce each chart by its title, and read a migration row's numbers with their labels, such as `5 left`.
