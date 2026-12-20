---
description: "Record that a package or component is replaced or retired, see it marked deprecated in every repo, and follow each repo's progress until no one uses it."
sidebar_label: "Migrations and retirements"
---

# Migrations and retirements

When your design system replaces or removes a component, record it once on the **Migrations** page and the dashboard follows it across every repo. For example, record that `Button` from `@acme/ui` replaces `LegacyButton` from `@acme/ui-legacy`. The dashboard then marks every use of `LegacyButton` [deprecated](/docs/reference/glossary#deprecated), and a chart shows repos moving to `Button` scan by scan.

What you add is a [lifecycle record](/docs/reference/glossary#lifecycle-record). A **Replaced** record tracks a [migration](/docs/reference/glossary#migration). A **Retired** one tracks a [retirement](/docs/reference/glossary#retirement), for a component that goes with no replacement.

## Record a migration

1. Select **Migrations** in the top navigation and press **Add record**.
2. Under **Package or component**, the dialog lists your scanned packages, the most used first. Type a few words, such as `legacy button`, to list the components that match under their packages. Every word must match the package name or the component name.
3. Pick what the record covers:
   - `LegacyButton` under `@acme/ui-legacy`, for that component, or
   - `@acme/ui-legacy` itself, for every component in it.

   To see a package's components without typing, press its component count, such as **12 components**. To pick something else, press **Change**.
4. Under **What should teams do instead?**, leave **Move to a replacement** chosen.
5. In **Replacement**, type `button` and pick `Button` under `@acme/ui`. To make the whole of `@acme/ui` the replacement, pick `@acme/ui` itself.
6. Press **Create record**. The dialog stays open with an empty form for the next record, and the line at its foot counts the records you've added: press **Show** to list them. Press **Done** when you've finished.

![The New record dialog, filled in to record Switch from @calcom/ui as replaced by Switch from @coss/ui](/img/dashboard/governance-record-form.png)

The lists only offer packages and components that appear in uploaded scans. If `LegacyButton` is missing, upload a scan of a repo that uses it first.

If `@acme/ui-legacy` lives in the same monorepo as the apps that use it, the lists offer it too, like any installed package.

The lists offer a component [defined in the repo](/docs/reference/glossary#local) outside every workspace package under the repo's [root package](/docs/reference/artifact#root-package): the name in the root `package.json`, or the repo id when it has none. In a repo that isn't a monorepo, that's every component the repo defines. Scans uploaded by older CLI versions record no package for these components, so if one is missing, scan the repo with the latest CLI. If the dashboard already has a scan of the commit you're on, run `npx scout scan --rescan` to replace it.

The lists offer a [web component](/docs/reference/glossary#web-component) such as `<acme-button>` under a package only when a scan links the tag to that package, and a record covers it only in the scans that make that link. [Link web components to your package](/docs/guides/link-web-components-to-your-package) shows how.

Each package or component can have one record, and a package has either one whole-package record or records on single components, not both. A package or component that can't take a record stays in the list, greyed out, with the reason, such as **Already recorded**. If the dashboard refuses to save, a message in the dialog says why, and for an existing record usually offers **Go to the existing record** so you can edit that one instead.

## Record a retirement

Retire a component when you're removing it with no replacement, for example `Modal` from `@acme/ui-legacy`.

1. On the **Migrations** page, press **Add record**.
2. In **Package or component**, pick `Modal` under `@acme/ui-legacy`, or `@acme/ui-legacy` itself for the whole package.
3. Under **What should teams do instead?**, choose **Retire it**.
4. In **Reason**, say why it's going, for example `Removed in @acme/ui-legacy 4.0; no replacement.`
5. Press **Create record**.

## What changes, and when

As soon as you save, every component the record covers shows as deprecated in every repo: warning icons, **deprecated** chips, and the **Deprecated** columns. That includes scans already uploaded, so you don't need to rescan. A record on `Card` covers it from every import path, such as `@acme/ui` and `@acme/ui/card`, and its parts, such as `Card.Header`.

The **Migrations** page then shows how much of each record's package or component is still in use, and where. It lists records by package, and each package starts folded to one row that says how many components it has records for, or **Whole package**. Select the row to see its records.

Each record's **Uses left** reads one of these:

- A count of [uses](/docs/reference/glossary#use) across every repo's latest scan, such as `17`. **Used in** names the repo with the most of them, such as `acme/web`, and **+2** lists every repo with its count.
- **None left**: earlier scans used it, and no repo's latest scan uses it now.
- **Not in any scan**: see [Not in any scan](#not-in-any-scan).
- **No data**: the dashboard hasn't counted it yet, usually because you've just added or changed the record. The page updates on its own when the count is ready.

![The migrations page, listing records by package with one package open, each with its replacement or Retired, its uses left, and how they changed](/img/dashboard/governance-records.png)

## Follow progress

Each row on the **Migrations** page reads how much is **Migrated** and how many uses it has left. A package's row covers all its records together. A retirement has a dash for **Migrated**, and a row with no uses left has no percentage.

**Change** reads how the uses left have changed since the first day on the record's chart, as an arrow and a number: **↓ 6** in green for fewer, or **↑ 2** in red for more. When every row counts from the same day, the column's heading names it, such as **Since 31 Jul**. Otherwise each row names its own day beside its change, and inside a package, the records leave out the day when they all share the package's. A package's change includes records that have finished. [How the change is counted](/docs/explanation/dashboard/reading-the-numbers#how-the-change-is-counted) explains what it compares.

With more than 10 records, search at the top of the list for a component or package. A package's whole name in quotes, such as `"@acme/ui"`, finds only that package's own records. The page URL keeps the search, so you can share the filtered list.

Select a record to open its chart. A migration's chart shows uses over time of `LegacyButton` and `Button`, added up across the repos that have used `LegacyButton`. Each side counts its component from every import path, together with its parts. Until one of those repos uses `Button`, the `Button` line stays at 0. A retirement's chart shows the retired component alone.

To see where a record's component or package is still used, look under **Used in**. It names the repo with the most uses left, and when more repos have some, **+2** lists them all, most uses left first. On a record's row, a repo opens the component's usage in that repo, or the record's chart for that repo when the record covers a whole package or several components. On a package's row, a repo opens the chart for that repo when all the package's records share one chart.

When records name the same replacement, such as one for each part of a compound component, they share one chart and one **Migrated** figure. That chart draws each old component as its own line beside the replacement's, five lines at most, and the table under it lists each line's uses and how much they changed over the period you picked. With more than five lines, tick rows in that table to pick which ones the chart draws. To save or share a picture of a chart, see [Export a chart](/docs/guides/dashboard/charts#export-a-chart).

To follow one repo, open it from **Repos** and go to its **Migrations** tab. The tab counts that repo alone, so its numbers can differ from the **Migrations** page. A repo that never used `LegacyButton` has no row for it. A migration or retirement opens its chart for that repo, and in the table under that chart, **Open usage** shows where a deprecated component is used. See [Follow migrations in a repo](/docs/guides/dashboard/repos#follow-migrations-in-a-repo).

[How a migration's progress is counted](/docs/explanation/dashboard/reading-the-numbers#how-a-migrations-progress-is-counted) explains the percentage.

## When a record reads None left

No button marks a record complete. It reads **None left** once no repo's latest scan uses `LegacyButton`, so finishing a migration means:

1. Remove the last uses of `LegacyButton` from each repo. To find them, select `LegacyButton` on its package's page and see [Find where a component is used](/docs/guides/dashboard/find-where-a-component-is-used).
2. Scan each of those repos and upload the scan. Every repo counts with its latest scan, however old, so a repo not scanned since it last used `LegacyButton` still counts its old uses. [Run in CI](/docs/guides/run-in-ci) keeps scans coming.

Once every record in a package reads **None left**, the package moves behind **Show N complete** at the bottom of the list. If a later scan uses `LegacyButton` again, the record counts it again. Keep the record once it's complete: it still marks any new use as deprecated.

## Not in any scan

A record reads **Not in any scan**, and has no chart, when none of the scans in the dashboard contain the package or component it names. The lists only offer what scans contain, so this happens when the scans that used it have since been removed from the dashboard. Upload a scan of a repo that still uses it and the count comes back, with no edit needed. If no repo uses it any more, it keeps reading **Not in any scan**, and the record still marks any new use as deprecated.

## Edit or delete a record

To change a record, hover over its row and press the pencil at the end, make your changes, and press **Save**.

To delete a record, press **Delete** in the same dialog, then **Delete** again to confirm.

:::warning
Deleting a record removes its deprecated mark straight away, so a new use of `LegacyButton` shows as an ordinary component. Its chart and its row on each repo's **Migrations** tab go too, once the dashboard has recalculated.
:::

## Next step

To compare whole libraries rather than one component, [tag your libraries](/docs/guides/dashboard/tag-your-libraries) and chart them, for example `@acme/ui` against `@acme/ui-legacy`. See [Charts](/docs/guides/dashboard/charts).
