---
description: "See which packages your repos use, which are on more than one version, and which carry deprecated components, then open a package to see whether its use is growing, who uses it, and which components."
sidebar_label: "Packages"
---

# Packages and versions

The packages area lists every package your repos' components come from, counted from each repo's latest [scan](/docs/reference/glossary#scan). Use it to answer three questions about your design system: which packages are in use, which are on more than one [version](/docs/reference/glossary#version), and which still carry [deprecated](/docs/reference/glossary#deprecated) components. For example, open `@acme/ui` to see that `storefront` is on `4.2.0` while `checkout` is still on `3.8.1`, and which of its components each repo uses.

## Find a package

Select **Packages** in the top navigation. Each row is one package, with how many **Repos** use it, how many of its **Components** are in use, its **Version**, its total [**Uses**](/docs/reference/glossary#use), and how many **Deprecated** components are in use. The most-used packages come first. Select a column header to sort by it.

![The packages list with 6 on multiple versions, the deprecated chip, tag chips on the rows, and the Filter menu open on Tag](/img/dashboard/packages-list.png)

Two counts answer the common questions:

- **N on multiple versions** counts the packages that repos use at more than one version.
- **N packages with deprecated components in use** counts the packages that still have deprecated components in use.

To narrow the list:

- Type part of a package name into the search box.
- Press the **deprecated** chip to show only packages with deprecated components in use. While other filters are on, it reads, for example, **deprecated 1 of 3**: 1 of the 3 packages with deprecated components in use matches the other filters.
- Press **Filter** to choose by [**Tag**](/docs/reference/glossary#tag) or by **Versions**: **Multiple versions**, **Single version**, or **Unversioned**. Picking two tags shows packages that carry either. Filters in different facets must all match.

The search and each **Filter** choice show as a pill you can remove, and **Clear all** removes every filter.

The **Version** column shows the version itself, such as `4.2.0`, or the oldest and newest version when the scans recorded more than one, such as `3.1.0 – 4.2.0`. Hover over a range to see how many versions it spans. Sort by **Version** to bring the packages on the most versions to the top.

If the list reads **No packages tracked yet.**, no one has uploaded a scan. [Run in CI](/docs/guides/run-in-ci) sets up uploads.

## Read a package page

Select a row to open the package's page.

The line under the package name gives its framework, how many repos use it, the range of versions they're on, and how many of its components are in use. When only one repo uses the package, the line names that repo and the date of its commit instead of a repo count. [Versions](/docs/explanation/dashboard/reading-the-numbers#versions) explains where the versions come from.

A second line shows what needs attention. **5 deprecated in use** counts the deprecated components in use. When the package has [lifecycle records](/docs/reference/glossary#lifecycle-record), a link such as **5 migrations, 659 uses left** opens them on the **Migrations** page. It counts retirements too. When a record covers the whole package, the line also reads **Replaced by** with its replacement, or **Retired:** with the reason.

### See whether its use is growing

**Uses** gives the package's uses now, how much they changed since the first day on the chart, and the chart. A repo first scanned after that day counts from its first scan, so the line can jump while the change doesn't. The page says how many joined, for example **2 repos added**. [Editors and Admins](/docs/guides/manage-people-and-roles) can press **Open as chart** to start a new [chart](/docs/guides/dashboard/charts) with this package as its series.

Until the dashboard has two scans of a repo that uses the package, there's no chart, and the line under the package name gives the uses.

### See who uses it

When several repos use the package, **Used in** has one row per repo and version, so a repo on two versions of `@acme/ui` gets two rows. It shows the first six rows, and **Show all** lists the rest. **Commit** gives the date of the commit each repo's numbers come from.

Select a row to open that repo's **Components** tab filtered to this package. See [Find components in a repo](/docs/guides/dashboard/repos#find-components-in-a-repo).

### See which components are used

**Components** lists the package's components, most-used first, with the total **Uses** of each. It also gives how many **Repos** use each component, or how many **Files** when one repo uses the package. Search by name, or by a name files write for a component, such as `Menu.Item`. Press the **deprecated** chip to show only deprecated components in use, or press **no uses** to show only those nothing uses.

When several repos use the package, **Version** gives the version each component is on, or the oldest and newest when its repos are on different ones.

**Change** gives how much each component's uses changed since the first day on the chart, such as **↑ 59** or **↓ 127**. Select the heading to put the biggest drops first, and again for the biggest rises. A line under the table, such as **11 components gone since 15 Nov 2025 · ↓ 28**, counts the components that had uses then and aren't in the latest scans, so the rows and that line add up to the change under **Uses**. A component whose file moved counts as gone, and has a new row for its new file. Like the chart, **Change** needs two scans of a repo that uses the package.

Components with no uses are in the table too, so it can have more rows than the header's component count.

The same name can appear on two rows when repos import a component through two entry points, such as `@acme/ui` and `@acme/ui/button`. They're two components, and the subpath row shows `button` under the name.

Select a component to see the files that use it. If several repos have it, its row opens to list them, and you select a repo there. See [Find where a component is used](/docs/guides/dashboard/find-where-a-component-is-used).

## Tag a package from its page

Press the tag button beside the package name to open **Tag this package**, then tick a tag to add the package to it or untick to remove it.

A tag marked **via rule** applies through one of its glob patterns, and you change it on the **Tags** tab of the **Packages** page. The tag button appears once at least one tag exists. To create tags and cover a whole library at once, see [Tags](/docs/guides/dashboard/tag-your-libraries).

## Share a filtered list

The packages list keeps its search and filters in the page URL, so you can copy the address bar and share the filtered list. To write or edit a link by hand, use these parameters:

| Parameter | Example |
| --- | --- |
| `q` | `q=acme`, which searches package names |
| `tag` | `tag=acme-ui` |
| `versions` | `versions=multi`, `versions=single`, `versions=unversioned` |
| `deprecated` | `deprecated=true`, `deprecated=false` |

Different parameters must all match, and repeating `tag` matches any of the tags. Write a space as `+`. For example:

```text
/packages?tag=acme-ui&versions=multi&deprecated=true
```

A package page's **Components** table keeps its search, chips, and open rows in the URL the same way, using `q`, `deprecated=true`, `unused=true`, and `open` with a component's id, as it appears after `/components/` in the address of the component's page. Repeat `open` to open more rows.

## Good to know

- A package that only re-exports components from another package isn't listed. If your code imports `Button` through `@acme/all`, which re-exports it from `@acme/ui`, `Button` counts under `@acme/ui`, at the installed version of `@acme/ui`.
- A dash (`—`) in **Version** means the scans recorded no version. The package either holds components [defined in the repo](/docs/reference/glossary#local), as a workspace package or the repo's [root package](/docs/reference/artifact#root-package) does, or it's an installed package whose version the scan couldn't read.
- A [web component](/docs/reference/glossary#web-component) appears under a package only when the scan links the tag to it. When some repos' scans link a tag and others don't, the package counts only the repos that link it. The tag's open row lists the others as **not linked, so not counted**. [Link web components to your package](/docs/guides/link-web-components-to-your-package) shows how.

## Next step

A package on several versions, or with deprecated components still in use, is often where a migration starts. [Track a migration](/docs/guides/dashboard/track-a-migration) records the move from `@acme/ui-legacy` to `@acme/ui` and charts its progress repo by repo.
