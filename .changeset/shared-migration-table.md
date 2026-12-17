---
"@scoutui/web-app": minor
---

The **Migrations** page and a repo's **Migrations** tab now share one table. Every package is a row of its own that says how many components it has records for, or **Whole package**, and starts folded. Select it to see its records. A package with one record now folds the same way as one with several.

On the **Migrations** page, a new **Used in** column names the repo with the most uses left, and **+2** lists every repo with its uses left, most first. Each repo opens the component's usage in that repo, or the migration's or retirement's chart for that repo. On a package's row it opens that chart, or the repo's **Migrations** tab when the package's records are in different charts.

**Change** reads as an arrow and a number, such as **↓ 6** in green or **↑ 2** in red, with the day it counts from beside it, or at the top of the column when every row shares it. **Migrated** is no longer green. A retirement's reason wraps onto two lines, and a longer one opens in full when you select it.

On a repo's **Migrations** tab, each record is its own row, including records that share a replacement, with its uses left in that repo. Packages with no uses left sit under **Show N complete**, which replaces the **In progress** and **Complete** switch.

A package name too long for its space now keeps the start of its scope and the whole name after the slash, such as `@acme-very-lo…/button`, rather than shortening the scope to `@…`. Hovering over or focusing its row scrolls the rest of the scope into view.

The dashboard rebuilds its stored chart results once after you upgrade. Until it finishes, the list behind **+2** names repos without their uses left.
