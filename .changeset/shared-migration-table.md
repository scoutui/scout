---
"@scoutui/web-app": minor
---

The **Migrations** page and a repo's **Migrations** tab now share one table, with one line for each row. On the **Migrations** page, a new **Used in** column names the repo with the most uses left and its count, such as `acme/web 12`, and **+2** lists every repo, most uses left first. Each repo opens the component's usage in that repo, or the migration's or retirement's chart for that repo. **Change** reads as an arrow and a number, such as **↓6** in green or **↑2** in red, with the day it counts from beside it, or at the top of the column when every row shares it. A long retirement reason stays on one line and scrolls into view when you hover over or focus its row.

On a repo's **Migrations** tab, each record is its own row under its package, with its uses left in that repo, **Migrated** is no longer green, and the trend beside a row draws its uses left alone. Packages with no uses left sit under **Show N complete**, which replaces the **In progress** and **Complete** switch.

A package name too long for its space now keeps the start of its scope and the whole name after the slash, such as `@acme-very-lo…/button`, rather than shortening the scope to `@…`.

The dashboard rebuilds its stored chart results once after you upgrade. Until it finishes, **Used in** names repos without their counts.
