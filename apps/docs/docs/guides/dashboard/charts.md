---
description: "Build saved charts that compare libraries, packages, or components across your repos, scan by scan."
sidebar_label: "Charts"
---

# Charts

The charts area shows how usage changes across your repos over time. It holds the charts you save to compare libraries, packages, or components across [scans](/docs/reference/glossary#scan).

For example, with the tags `acme-ui` and `acme-ui-legacy` in place, one saved chart shows the new library's usage rising while the old one falls, scan by scan, across every repo.

## Read the charts list

Select **Charts** in the top navigation. The table has one row per chart, in order of name, with its type, the repos it covers, who it's shared with, and a small preview. A row marked **Some components can't be found** needs [fixing](#fix-a-chart-with-missing-components).

**Shared with** reads:

- **Everyone** for a chart [shared with everyone](#share-a-chart).
- **Private**, with a lock, for a chart of your own that isn't shared.
- **Private to** and a person's name, for someone else's private chart. Only Admins see these rows.

On a narrow screen, these details move under the chart's name, and only private charts say who can open them.

![The charts list with seven charts, each with its type, repos, who it's shared with, and a preview](/img/dashboard/charts-list.png)

Select a chart to open it.

## Chart types

| Chart type | What it shows |
| --- | --- |
| **Trend** | One line per series over time, with up to five drawn at once. |
| **Bars** | One bar per series, counted from each repo's latest scan. |
| **Stacked** | Each series' share of the chart, as one bar for the latest scans and as bands over time. |
| **Table** | One row per series, with its latest value, its change ([how it's counted](/docs/explanation/dashboard/reading-the-numbers#how-the-change-is-counted)), and how many components it holds. |

A *series* is one line, bar, or row on the chart. Over time, a chart gains a point for each new commit scanned in a repo in its scope.

## Build a chart

To compare libraries you need a [tag](/docs/reference/glossary#tag) for each. [Tags](/docs/guides/dashboard/tag-your-libraries) shows how to create `acme-ui` and `acme-ui-legacy`, the two used here. Package and component series need no tag.

1. On the **Charts** page, press **New chart**.
2. Type a name into **Name**, for example `acme-ui vs acme-ui-legacy`. You can also add a **Description**, which shows under the chart's name on its page.
3. Under **Repos**, keep **All repos**, or pick one repo such as `storefront`.
4. Under **Type**, pick **Trend**.
5. Under **Visibility**, keep **Private** so only you and Admins can open the chart, or pick **Shared** so everyone signed in can.
6. Under **Series**, check `acme-ui` and `acme-ui-legacy` under **Tags**.
7. At the top left of the chart, keep **Uses** to chart [uses](/docs/reference/glossary#use), or press it and pick **% of uses** for each series' share of the chart's total. **Stacked** always shows share, and **Bars** shows both.
8. Press **Save chart** at the top of the page, or press Enter in **Name**. The chart opens on its own page and appears in the list on the **Charts** page. If the chart has no name or no series yet, the builder says what's missing beside it instead.

![The new chart builder searching for button, with Button from @calcom/ui and @payloadcms/ui added to the preview and the table under it](/img/dashboard/chart-builder.png)

If the preview reads **Trends appear once these repos have been scanned more than once.**, each repo in scope has only one scan. Save the chart anyway: it fills in as new scans arrive.

### Add other kinds of series

The **Series** list charts more than tags. With nothing typed, it lists your tags under **Tags**, **Local components** under **Your code**, and packages under **Packages**. Type in **Add a series** to search components too, including ones your repos no longer use.

- **Local components** counts every component [defined in the repo](/docs/reference/glossary#local) rather than imported from a package.
- A package, such as `@acme/icons`, adds the whole package as one series. To pick from its components instead, press its count, such as **52 in use**: its five most used components open under it, and **Show all 60** lists the rest, including those with no uses. Press the count again to close the package.
- A component adds just that component, such as `Button` from `@acme/ui`. A component defined in your own code reads **Local** and its repo, such as **Local · storefront**, in place of a package. When two components in a package share a name, each shows the entry point or file that distinguishes them, such as `button`.

While you type, each matching component shows under its package, whose count says how many of its components match, such as **4 matches**. A package whose name matches shows its five most used components instead, with **Show all** for the rest. A component with no package shows under **No package**.

The search also finds a component by a name files write for it, such as `Menu.Item` for a component named `Item`, and says so under its name.

To find a component in one package, type a word from the package's name, then the start of the component's, such as `icons arrow` for the arrow icons in `@acme/icons`. A search shows at most 50 components: keep typing to narrow it, or clear the search and open a package to see all of its components.

A table under the preview lists the series you've added, in the order you added them, with each one's latest uses or share. On a **Table** chart, that table is the preview. Past about ten series, the table scrolls. On a **Trend** or **Stacked** chart of more than five series, tick up to five rows to pick the series the chart draws, and the chart saves your ticks. Press a column heading to sort it. To remove a series, clear it under **Series**, or press its **×** in the table.

With one repo picked under **Repos**, the list holds only what that repo uses or has used. A component series you added before picking the repo greys out in the table if that repo doesn't have the component, and reads, for example, **Not in checkout**: pick **All repos** or a repo that has it to chart it again.

### Count only deprecated components

To see how much [deprecated](/docs/reference/glossary#deprecated) code a library still has, press **⋯** in a tag or package series' row of the table under the preview, and choose **Only deprecated components**. The series then counts only the components a [lifecycle record](/docs/reference/glossary#lifecycle-record) marks as replaced or retired. If no record covers any of them, the series drops to zero.

A series has this option only when some, but not all, of its components are deprecated.

## Share a chart

A private chart opens only for you and Admins. A shared one opens for anyone signed in to the dashboard. A new chart is private unless you pick **Shared** under **Visibility** in the chart builder. To share a saved chart, open it, press **⋯**, then **Share with everyone**. **Shared with** then reads **Everyone** on the charts list. **Make private** in the same menu takes it back. You can also press **Edit**, pick **Private** or **Shared** under **Visibility**, and save.

To send someone a chart, send them its page's address. Someone who can't open a private chart sees **This chart is private.** and who to ask instead.

## Duplicate a chart

To start from a chart someone else made, open it, press **⋯**, then **Duplicate**. The chart builder opens with the chart's series and settings, named **Copy of** and the chart's name. Change what you need and press **Save chart** to save it as a new chart of your own. A copy starts as **Private**, even when the original is shared.

## Look at a shorter period or one line

On a **Trend** or **Stacked** chart whose scans span more than 3 months, pick **3 months**, **6 months**, **1 year**, or **All** at the top of the chart. The period ends at the chart's latest scan. On the chart of a [migration](/docs/reference/glossary#migration) or [retirement](/docs/reference/glossary#retirement), the line under the heading gives the change since the period's first day, such as **6 fewer since 14 Sep**. The link keeps your pick, so whoever you send it to sees the same period.

To see one line of a **Trend** chart of five or fewer series on its own, press its name at the end of the line or under the chart. Press it again to see every line. On a saved chart's page, a chart with two or more lines lists them in a table under the chart, with each line's latest uses or share and how much it changed over the period you picked. To find a line, search for a component or package name at the top of the table.

A **Trend** chart draws at most five lines, and a **Stacked** chart five bands, each in a colour it keeps while you change the others. A deprecated series stays orange and **Local components** grey, and each counts as one of the five. With more than five series, a **Stacked** chart draws the rest as one grey **Everything else** band.

With more than five series, each row of the table under the chart has a tick in place of showing its line on its own. Tick up to five rows to pick the series drawn, and a line over the table says how many the chart draws, such as **5 of 12 lines**. The chart opens with the rows ticked in the chart builder, or its first five series, with a migration chart's replacement in place of the fifth when it isn't among them. Anyone who opens it can tick rows, and the ticks last until they leave the page. The search finds rows in the table without changing the lines.

## Export a chart

On a saved chart's page, press **Export**.

- **Download PNG** saves the chart as an image to put in a slide or a document. It shows the chart's name, the repos and period it covers, and the lines or bands on screen with their latest values, or every bar of a **Bars** chart.
- **Download CSV** saves a file with one row per scanned commit and one column per series, giving each series' uses or share at that commit. A **Bars** chart gives one row per bar.
- **Copy image** copies the same image as **Download PNG**, ready to paste.
- **Copy table** copies the same table as **Download CSV**, ready to paste into a spreadsheet.

The export covers the period picked at the top of the chart. An image takes the lines or bands drawn, and a table takes every series, or only the line you're showing on its own. A **Table** chart offers only **Download CSV** and **Copy table**. So does a **Trend** or **Stacked** chart until its repos have more than one scan.

## Change or delete a chart

On a **Trend** or **Table** chart's page, press **Uses** or **% of uses** at the top left of the chart to pick the other one. The saved chart doesn't change. A **Stacked** chart shows only **% of uses**, and a **Bars** chart shows both beside each bar.

Only the person who created a chart, or an Admin, can change or delete it, so only they see **Edit**, and **Delete chart…** under **⋯**.

To change the chart itself, press **Edit**. The chart builder opens with the chart's name, repos, type, visibility, and series. Make your changes and press **Save chart** to update the same chart, or **Cancel** to leave without saving. The period picked at the top of the preview when you save is the one the chart opens at.

To delete a chart, open it, press **⋯**, select **Delete chart…**, then press **Delete chart**. Deleting can't be undone.

### Fix a chart with missing components

A chart leaves off any series it has no data for, and its row on the charts list reads **Some components can't be found**. That happens when a tag has been deleted, when none of the chart's scans holds a component, or when the chart is set to one repo and that repo doesn't have the component.

1. Open the chart. Over it, a notice such as **2 series are left out · not in checkout** says how many and why. Open it to see which series.
2. Press **Edit**. Only the chart's creator or an Admin can. If you're neither, ask one of them.
3. For a series that isn't in the chart's repo, pick **All repos** or a repo that has it under **Repos**, or remove the series.
4. To remove a series, press its **×** in the table of series under the preview. It reads **Unknown component**, or **Deleted tag** for a tag, when the dashboard has no name left for it. To keep charting that component, add it again with **Add a series**. A chart needs at least one series before you can save it.
5. Press **Save chart**.

## Migration and retirement charts

You don't build these, and they aren't in the charts list. Each comes from a lifecycle record, and you open it from the **Migrations** page or [search](/docs/guides/dashboard/find-where-a-component-is-used#search-from-any-page). A migration's chart shows uses over time of the deprecated side and its replacement, across the repos that have used the deprecated side. A retirement's chart shows the retired side alone, across every repo. A record only gets a chart once a scan has used what it names.

These charts have no **Edit** or **Delete chart…**, but you can [export](#export-a-chart) them. One goes away when its record is deleted. See [Migrations and retirements](/docs/guides/dashboard/track-a-migration).

## Good to know

- With **% of uses** or **Stacked**, series can share components, for example a tag and a package under that tag, or **Local components** with a package. A component in two series counts in both. See [Why shares can overlap](/docs/explanation/dashboard/reading-the-numbers#why-shares-can-overlap).
- The previews on the charts list catch up a moment after a scan is uploaded or a record, tag, or chart is saved. A chart you've just saved shows a flat preview until then.
- A chart over time leaves out scans that aren't ready and lists them at the top of the chart, for example **1 scan is left out**. A chart of the latest scans uses each repo's newest ready scan and says which repos it shows at an older scan.
- If the new chart builder or a chart's page shows **Preparing scan data** instead of its content, the dashboard is still getting scan data ready, and the chart loads by itself when it's done. **Scan data can't be read** means the dashboard can't read a stored scan the chart needs. See [When a page shows Preparing scan data](/docs/explanation/cli-and-dashboard#scan-preparing).

## Next step

Record a migration so its progress charts itself: see [Migrations and retirements](/docs/guides/dashboard/track-a-migration).
