---
description: "See which components each repo uses, what changed since its previous scan, what the scan couldn't see, how to filter, share, and look back through a repo's scans, and how Admins remove a scan or delete a repo."
sidebar_label: "Repos"
---

# Repos

The repos area shows every repo the dashboard has a [scan](/docs/reference/glossary#scan) for, and what its latest scan found. Use it to check how a repo uses your design system, spot [deprecated](/docs/reference/glossary#deprecated) components, and see what changed since the previous scan. For example, open `storefront` to see that it still uses `LegacyButton` from `@acme/ui-legacy`, how many files use it, and whether the latest scan used it less than the one before.

## Find a repo

Select **Repos** in the top navigation. The dashboard opens here. Each row is one repo, newest commit first. Under the repo's name are the branch and commit its latest scan ran on. The columns give **Committed** (the date of the commit its numbers come from), **Scanned** (when the dashboard received that scan), how many **Components** it found, how many are **Deprecated**, and **Changes**: what was added, removed, or changed since its previous scan.

![The repos list with four repos, the search box, and the Changed since previous scan button](/img/dashboard/repos-list.png)

Type in the search box to match a repo's id, git remote, or branch. Press **Changed since previous scan** to list only repos whose latest scan differs from the one before. Select a row to open the repo page.

If the list reads **No repos scanned yet.**, nobody has uploaded a scan yet. Upload a repo's first scan while signed in, as [Authenticate the CLI for uploads](/docs/guides/authenticate-uploads) describes, then [Run in CI](/docs/guides/run-in-ci) to upload from CI.

## Read a repo page

Under the repo's name, a line shows **the repo's git remote**, such as `github.com/acme/storefront`, which opens the repo on its git host, then **the commit and branch** the scan ran on, such as `ef7954d` on `main`. When the remote is on GitHub or GitLab, the commit links to it there.

The line goes on with what needs attention:

- **Deprecated count.** For example **5 deprecated in use (−2)**: 5 deprecated components are in use, 2 fewer than in the previous scan. To list just those components, press the **deprecated** chip at the top of the table.
- **What changed since the previous scan.** For example **+3 added · −1 removed · 4 changed since previous scan**: 3 components are new in this scan, 1 from the previous scan no longer appears, and 4 have a different number of [uses](/docs/reference/glossary#use). To list just those components, press the **since previous scan** chip at the top of the table.

Beside the name, the scan button shows the day of the shown scan's commit, such as **Committed 14 Dec**. Hover over it to see the commit's time and when the dashboard received the scan. Press it to see the scan's ID, how many packages its components come from, which frameworks it found, and the scanner version.

### Fix what the scan couldn't see

When the scan skipped a file, couldn't match some uses to a component, or couldn't tell where a web component comes from, the line under the repo's name ends with **Some uses may be missing**. The repo's numbers leave those uses out, or count them without a package.

Press **See N gaps** to see each kind of problem: how many there are, the names or files that come up most, what to change, and **Learn more** for the details. For example, **3 uses of components that aren't imported**, with `AppMenu 2 · PromoBanner 1`, says to import each component where it's used. Make the change and scan again. A problem whose fix reads **Nothing to change**, such as components passed in as a prop, needs nothing from you.

## Find components in a repo

The **Components** tab lists every component in the scan, most-used first. Each row shows the component's **Package**, how many **Files** use it, and its total **Uses**. When files write one of the repo's own components with a dotted name, such as `Menu.Item` for `Item`, that name shows in grey under the component's. Select a component's name to open its page for this repo.

![The Components tab of the cal.diy web app filtered to a tag for React libraries, with the Filter menu open on Package and a retired component's details](/img/dashboard/repo-components-tab.png)

To narrow the table:

- Type part of a component's name into the search box. It also finds a component by a name files render it under, such as `SettingsHeader` after `import SettingsHeader from "./Header"`. A row found that way reads `written as SettingsHeader` under its name, unless the grey name already shows it.
- Press the **deprecated** chip to show only deprecated components in use. While other filters are on, it reads, for example, **deprecated 3 of 12**: 3 of the 12 deprecated components in use match the other filters.
- Under **Filter**, pick **Props** > **Has unused props** to show only components with an unused prop: a declared prop that no use passes and that declares no default. Each row then says how many, for example `3 unused props`, or `2 unused · 3 possibly unused` when it also has possibly unused props. The filter counts only unused props, and only on your repo's own components whose declared props the scan could read. A component from an installed package never shows here, even when the scan read its declared props: your repo can't drop a prop from a component it doesn't own, and a prop it never passes only means it uses the default. Its unused props are still listed in its details and on its usage page.
- Press the **since previous scan** chip to show what was added, removed, or changed, with a **Change** column of each component's change in uses, biggest drop first. New components carry an **Added** badge and removed ones a **Removed** badge.
- Press **Filter** to choose by **Origin** ([**External**](/docs/reference/glossary#external) or [**Local**](/docs/reference/glossary#local)), **Type**, **Package**, **Used in**, [**Tag**](/docs/reference/glossary#tag), or **Uses**. Picking two values in **Type**, **Package**, or **Tag** shows components matching either. Filters in different facets must all match.

**Type** offers **React**, **Vue**, **Web component**, and **Undefined element**. **Web component** and **Undefined element** both pick out [web components](/docs/reference/glossary#web-component): **Web component** the ones a package or your code defines, [**Undefined element**](/docs/reference/glossary#undefined-element) the ones nothing defines.

In a monorepo, **Used in** lists the repo's packages. **Package** is where a component comes from, and **Used in** is where it's used: **Package** `@acme/ui` with **Used in** `@acme/web` lists the `@acme/ui` components that the `@acme/web` app uses.

Picking a package keeps only the components used in it. **Files** and **Uses** then count that package's files and uses, and the number of components and the **deprecated** chip count its components. You can pick one package at a time, and **since previous scan** isn't available while you've picked a package. Scans from older CLI versions don't offer **Used in**: scan again with the latest CLI.

Each active filter shows as a pill you can remove, and **Clear all** removes them all.

The same name can appear on two rows when the repo imports a component through two entry points, such as `@acme/ui` and `@acme/ui/button`. They're two components, and the subpath row shows `button` under the name.

### See a component's details

Select anywhere on a row except the name to see that component's details beside the table:

- The package it comes from and, for an installed package, the [version](/docs/reference/glossary#version) the scan found.
- If it's deprecated, **Replaced by** and its replacement, or **Retired** and the reason. Select a replacement the repo uses to go to it.
- **Also used in**, with how many other repos use the component. Select the number to open its package's page, with the repos that have it listed.
- **Open usage**, and for a component defined in the repo, **View source**, which opens its definition on your git host.
- A chart of its uses over the last 3 months, or over every scan when fewer than two fall in them, with the change since the chart's first day. For a deprecated component, it shows its migration or retirement the same way, with how many uses are left, and **Open chart** opens the full chart. On a repo's first scan the chart is a single point, with a link to fill in past scans. See [Track a migration](/docs/guides/dashboard/track-a-migration#follow-progress). When the chart's title has **ⓘ**, press it to see what it counts.
- **Top packages**: in a monorepo, the packages that use the component most. Select one to open usage in that package.
- **Top props**: the props set most often and their most common values, each with how many uses get it. Select a value to open usage filtered to it. **Expression** stands for a variable or an expression. A prop's default shows as one value, for example `md (default) 28`, counting the uses that set it to `md` and the uses Scout reads in full that leave it out. A default that's a variable shows its name, for example `{defaultIcon} (default)`, and counts the uses Scout reads in full that leave the prop out. For a component with declared props, **Top props** leaves out names the component doesn't declare.
- **Unused props**: for a component with declared props, the ones no use sets that declare no default, by name. Scout lists a prop here only when it reads every use in full. For a component defined in the repo, Scout reads only defaults declared with the prop. A default set in the component's body, such as `size ?? "md"`, isn't read, so that prop can show as unused. Past five, it names four, and **Show N more** shows the rest. To find the components that have any, pick **Filter** > **Props** > **Has unused props**.
- **Possibly unused props**: the declared props no use that Scout can read sets, but that something might set or give a default. For example, a use spreads props (`{...rest}`), passes the component to a function (`useModal(Modal)`), or comes through a wrapper that can add props (`withTheme(Card)`), or Scout couldn't read the prop's default, as can happen for props read from an installed package. See [`declared`](/docs/reference/artifact#declared). A use through `memo` or `forwardRef` still counts as read in full, because they pass props through unchanged. When the component has uses Scout can't fully read, select a name to open usage filtered to its **Unknown** uses. Otherwise the names aren't links. Press **ⓘ** beside the heading to see which reasons apply to the component.

Neither **Unused props** nor **Possibly unused props** appears for a component with no uses, and neither names a prop that declares a default, because every use that leaves it out gets the default. Like **Top props**, they leave out styling props such as `className` and `style`, test IDs, and attributes such as `data-*` and `aria-*`.

**↑** and **↓** move between components, and so do the arrow buttons in the details. **Enter** or **Space** opens the details, and **×** or **Details** at the top of the table hides them. To open a component's page from the keyboard, press **Tab** to reach its name, then **Enter**.

In a narrower window or on a phone, the details open in a sheet from the bottom of the screen. Swipe it down or press **×** to close it.

### Share a filtered view

The tab keeps its search, filters, and selected row in the page URL, so you can copy the address bar and share the filtered table with the same component selected. Going back from a component's page, with your browser's **Back** button or the repo's name at the top of the page, selects that component's row again. To write or edit a link by hand, use these parameters:

| Parameter | Example |
| --- | --- |
| `q` | `q=Button`, which searches component names |
| `origin` | `origin=external`, `origin=local` |
| `kind` | `kind=react`, `kind=vue`, `kind=wc`, `kind=undefined-element` |
| `package` | `package=@acme/ui` |
| `tag` | `tag=acme-ui` |
| `deprecated` | `deprecated=true`, `deprecated=false` |
| `uses` | `uses=gte:10` for 10 or more, `uses=lte:10` for 10 or fewer. Also `gt:`, `lt:`, or a number alone for exactly that many |
| `used-in` | `used-in=@acme/web`, which keeps the components used in that package |
| `changed` | `changed=true` |
| `unused-props` | `unused-props=true` |
| `selected` | `selected=` and a component's id, as it appears after `/components/` in the address of the component's page. If the filters hide that component, or the scan doesn't have it, the first row is selected |

Different parameters must all match. Repeating `kind`, `package`, or `tag` matches any of the values. Write a space as `+`. For example:

```text
/repos/acme-web?package=@acme/ui-legacy&deprecated=true&uses=gte:10
```

## Follow migrations in a repo

The **Migrations** tab follows each [migration](/docs/reference/glossary#migration) and [retirement](/docs/reference/glossary#retirement) that touches this repo, counting this repo alone. It uses the same table as the **Migrations** page, without **Used in**: a row for each package they move away from, with its **Uses left** in this repo and how they changed since the first day on its chart.

Select a package to list each record in it, with how much is **Migrated** and its uses left in this repo. Packages with no uses left in this repo sit under **Show 3 complete**, which counts their records. With more than 10 records, use the search box at the top of the list to find a component or package.

Select a migration or retirement to open its chart for this repo alone: uses over time, scan by scan. The repo's name at the top of the chart's page leads back to this tab. The table under the chart lists each deprecated component this repo still uses, with its uses and how many files they're in. **Open usage** shows where a component is used.

![The Migrations tab of the cal.diy web app, with one package open to show its four components, three whole packages, and Show 1 complete](/img/dashboard/repo-migrations-tab.png)

If the tab reads **No migrations or retirements tracked yet.**, no [lifecycle record](/docs/reference/glossary#lifecycle-record) covers anything this repo has used. **Open Migrations** takes you to the page where you add one, and [Track a migration](/docs/guides/dashboard/track-a-migration) walks through it. [Reading the numbers](/docs/explanation/dashboard/reading-the-numbers#how-a-migrations-progress-is-counted) explains how the dashboard counts progress.

## Look at an older scan

Press **‹** and **›** beside the scan button to step to the previous or next scan. To jump further, press the scan button and pick a scan from the list. The list names each scan by the day of its commit, with the time when two scans' commits share a day. **All N scans** opens the repo's **Scan history**, where **View scan** opens the repo page on any scan. The dashboard can't show a scan marked **couldn't be prepared** or **can't be read**. For **couldn't be prepared**, ask your dashboard administrator to retry it. For **can't be read**, scan that commit again to replace it.

On an older scan, the scan button names it, for example **Committed 1 Dec**, and **Back to latest** appears beside it. The header and the **Components** tab describe the older scan, and what changed is relative to the scan before it. A component's page opened from the table still shows the latest scan. A component the latest scan doesn't have has no page, so its row has no link. The **Migrations** tab doesn't change with the scan you pick. Press **Back to latest** to go back.

A link copied while you look at an older scan opens the same scan.

:::note
If a repo's latest scan isn't ready, its pages show its newest scan that's ready, under a band such as **The latest scan couldn't be prepared · Showing 35e61ed, committed 23h ago.** The **Repos** list does the same for each repo, and names any repo it leaves out because none of its scans is ready. See [When a page shows Preparing scan data](/docs/explanation/cli-and-dashboard#scan-preparing) for what to do.

If a page shows **Preparing scan data** instead of its content, the dashboard is still getting that scan's data ready, and the page loads by itself when it's done. See [Preparing scan data](/docs/explanation/cli-and-dashboard#scan-preparing).

**Scan data can't be read** means the dashboard can't read a stored scan the page needs. See [Scan data can't be read](/docs/explanation/cli-and-dashboard#scan-cant-be-read).
:::

## Remove a scan or delete a repo

[Admins](/docs/guides/manage-people-and-roles) can remove a scan that shouldn't count, such as a test run or a scan of the wrong branch, and delete a repo.

- **Remove a scan.** On the repo's **Scan history**, press **⋯** at the end of the scan's row, select **Remove scan**, then press **Remove**. If it was the latest scan, the scan before it becomes the latest. This can't be undone. On a repo's only scan the menu offers **Delete repo…** instead.
- **Delete a repo.** On the repo page, press **Settings**, then **Delete repo…**. Type the repo's id, then press **Delete repo**. The dashboard deletes the repo and all its scans, and opens the repos list. The repo comes back the next time someone uploads a scan of it. It deletes the repo's CI upload token too. To upload from CI again, upload a scan of it while signed in, then [create a new token](/docs/guides/run-in-ci).

Charts leave out what you removed, earlier points included. A saved chart about a deleted repo stays, and its scope reads **storefront · missing**. [The **Audit log** tab in the dashboard's settings](/docs/guides/manage-people-and-roles#see-who-changed-what) records who removed or deleted what.

## Next step

Found a component you want to follow across repos? [Find where a component is used](/docs/guides/dashboard/find-where-a-component-is-used) takes you from its name to every repo and file that uses it.
