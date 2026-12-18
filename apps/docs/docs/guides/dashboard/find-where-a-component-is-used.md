---
description: "Open a component to see every repo that uses it and which version each is on, then the props, values, files, and lines that use it in one repo."
sidebar_label: "Find where a component is used"
---

# Find where a component is used

Every [component](/docs/reference/glossary#component) has a page that shows which code uses it: across every repo, and inside one repo down to the file and line. For example, open `Button` from `@acme/ui` to see that `storefront` and `checkout` both use it and which version each is on, then which files in `storefront` still set `variant="secondary"`.

This page assumes the dashboard already has scans uploaded. If it has none, start with [Explore the dashboard](/docs/tutorials/explore-the-dashboard).

## Search from any page

Search finds components, packages, repos, [lifecycle records](/docs/reference/glossary#lifecycle-record), and charts by name, across every repo.

1. Select **Search** in the top bar, which is a magnifying glass icon on a phone. From the keyboard, press **⌘K** on a Mac or **Ctrl+K** elsewhere. Those keys work even while you're typing in a field.
2. Type a name, such as `button`. Search lists up to five matches under each of **Components**, **Packages**, **Repos**, **Migrations**, and **Charts**, with the total beside the heading. Type more to narrow the lists, such as `ui button` for `Button` from `@acme/ui`.
3. Select a result, or move to it with **↑** and **↓** and press **Enter**. Press **⌘Enter** or **Ctrl+Enter** to open it in a new tab. A component used in one repo opens on its [page for that repo](#open-a-component-in-one-repo), and one used in several opens on its [page across repos](#open-a-component-across-repos). A lifecycle record opens on [its chart](/docs/guides/dashboard/charts#migration-and-retirement-charts), or on the **Migrations** page if it has none.

**Migrations** also finds a lifecycle record by what replaces it, so `button` lists every record whose replacement is `Button`. **Charts** lists only the charts you can open.

Press **Esc** to close search.

When you're not typing in a field, **/** opens search too, except on a component's **Usage** tab with a search box, where it goes to that box. No key opens search while a dialog or sheet is open.

Before you type, **Recent** lists the last five repos, packages, components, charts, migrations, and retirements you opened. The list is kept in your browser, and it's cleared when someone else signs in there.

Below it, search offers [Editors and Admins](/docs/guides/manage-people-and-roles) two actions: **Add migration record**, which opens a new record on the **Migrations** page, and **New chart**, which opens the chart builder.

Search loads components, packages, and repos the first time you open it, and keeps them until you reload the page. Reload to find anything uploaded since. Lifecycle records and charts are up to date each time you open search.

## Open a component across repos

1. Select **Packages** in the top navigation.
2. Type `@acme/ui` into the search box and open the package's row.
3. In the package page's **Components** table, search for `Button` and select its name.

![The cross-repo page for the Option component from react-select, with the version bar, deprecated in 2 of 2 repos, the Retired line, and the Used in table](/img/dashboard/component-across-repos.png)

The header gives the component's type, how many repos use it, and its total [uses](/docs/reference/glossary#use). For a component from a package, it also gives the range of [versions](/docs/reference/glossary#version) those repos are on, such as `3.1.0 – 4.2.0`. If the component is [deprecated](/docs/reference/glossary#deprecated) in any repo, a **Deprecated** badge sits beside its name, and a line under the counts names its replacement or reads **Retired**.

The **Used in** table has one row per repo whose latest scan includes the component, heaviest users first:

- **Version**: the version installed in that repo.
- **Deprecated**: whether a [lifecycle record](/docs/reference/glossary#lifecycle-record) covers the component.
- **Committed**: the date of the commit that repo's numbers come from.

Select a row to open the component's page for that repo.

Scout lists a component [defined in the repo](/docs/reference/glossary#local) under its workspace package, or under the repo's [root package](/docs/reference/artifact#root-package) when it's outside every workspace package. A scan from an older CLI version doesn't list such a component under any package: open it from the repo, or scan again with the latest CLI.

## Open a component in one repo

1. Select **Repos** in the top navigation and open the repo.
2. On the **Components** tab, search for `Button` and select its name. See [Find components in a repo](/docs/guides/dashboard/repos#find-components-in-a-repo) for the filters.

A **Deprecated** badge sits beside the name when a lifecycle record covers the component.

The line under the name starts with its type: **React**, **Vue**, **Web component**, or **Undefined element**. Then it says where the component comes from:

- For an [external](/docs/reference/glossary#external) component, **From** names its package and the installed version. When the code imports the component from a subpath, the entry point follows the package name, such as `button` for `@acme/ui/button`.
- For a [local](/docs/reference/glossary#local) component, **Defined in this repo** names the workspace package it's in, if any, then the file and line it's defined at, such as `Defined in @acme/ui in this repo · packages/ui/src/Button.tsx:4:16`.

A line under that names its replacement or reads **Retired**, when a lifecycle record covers it.

The page always shows the repo's latest scan, even when the repo page is showing an [older scan](/docs/guides/dashboard/repos#look-at-an-older-scan).

It has two tabs, **Usage** and **Composition**, and opens on **Usage**. The page URL keeps the tab you pick, and the search, filters, and sort on **Usage**, so a copied link opens the same view.

## See how the repo uses it

![The Usage tab for Button in the Payload repo, with the value secondary picked, its filter pill over the file list, and one file open showing Rendered by](/img/dashboard/component-usage-tab.png)

The **Usage** tab lists the files that use the component, with filters beside them. On a narrow window, press **Filter** or **Used in and prop values** to show the filters. For a component with no props, that button reads **Used in**.

### Filter by package or folder

**Used in** lists the folders the uses are in, with how many uses each holds. When the uses sit in more than one of the repo's packages, as in a monorepo, it lists those packages instead, such as `@acme/web` and `@acme/admin`.

Press a folder or package to keep only its uses, and press it again to remove the filter.

### Filter by prop value

**Prop values** lists the props the uses set, and the props they leave to a default, most set first. Press a prop to open its values, each with its number of uses:

- `primary`: a value written in the code, as in `variant="primary"`.
- `md (default)`: the prop's default. It counts the uses that write `md` and the uses Scout reads in full that leave the prop out. A default that's a variable shows its name, as in `{defaultIcon} (default)`.
- **Expression**: a variable or an expression, as in `variant={tone}` or `label={t("save")}`.
- **Unknown**: uses that leave the prop out but might set it another way. They spread props (`{...rest}`), pass the component to a function (`useModal(Modal)`), or come through a wrapper that can add props (`withTheme(Card)`).
- **Not set**: uses Scout reads in full that leave out a prop with no known default.

Press a value to keep only its uses, and press it again to remove the filter. Pick two values of one prop, such as `primary` and `secondary`, to keep the uses that set either. Filters on two props, or on a prop and a folder, keep only the uses that match both. When the component has many props, type part of a name into **Find a prop** to narrow the list.

Up to five more groups sit below **Prop values**. Press a group's heading to open it. The first two hold the declared props that no use sets, the same ones as in a [component's details](/docs/guides/dashboard/repos#see-a-components-details). Of those two, you can press only the names under **Possibly unused props**. Names under **Styling**, **Events**, and **Attributes** open to their values:

- **Possibly unused props**: props that something Scout can't read might set or give a default. Press a name to keep its **Unknown** uses, and press it again to remove the filter. The dashboard dims a name with no **Unknown** uses, and you can't press it.
- **Unused props**: props with no default that no use sets, where Scout reads every use in full. Each is a dimmed name, with no values to open.
- **Styling**: `className`, `class`, `style`, `sx`, and `css`. Press a name to open its values and filter by them. `className` and `class` list each class on its own, such as `w-full`, with the number of uses that include it, and the filter's pill reads `className has w-full`.
- **Events**: handlers such as `onClick` in React, and listeners such as `click` for a Vue `@click`. A Vue listener that the component declares as a prop appears under that prop, such as `onClose` for `@close`. Press a name to open its values and filter by them.
- **Attributes**: `data-` and `aria-` attributes, `key`, `ref`, test ids such as `testId`, and HTML attributes such as `id` and `role`. For a component with [declared props](/docs/reference/artifact#declared), any other name it doesn't declare appears here too. Press a name to open its values and filter by them.

### Search and remove filters

Type into **Search files and props** to keep the uses whose path or props hold the text, such as `checkout/` or `size=large`. A component with only a few uses has no search box.

Each filter shows as a pill at the top of the list, such as `variant = secondary` or `size = Not set`. Press a pill's × to remove it, or **Clear filters** to remove them all and keep the search.

### Read the file list

The list has one row per file, the file with most uses first. A long list that spans several packages or folders groups its files under a heading for each, with that package's or folder's uses under **Uses**.

Press a file's row to open it. It lists one line per use, in line order, with the props written there, such as `:42 variant="secondary" size="sm"`. A line can also show:

- **Rendered by** and the component whose code renders it, or each one when several do. Select a name to draw its route on **Composition**.
- **Imported as** and the name the file gives the component, as in `import { Button as ShopButton } from "@acme/ui"`.
- **via** and a name, when the code doesn't render the component by its own name: the function it's passed to, as `makeControl` in `makeControl(Input)`, or a wrapper such as `memo`. The [scan file reference](/docs/reference/artifact#trace) describes each.

Select a line number such as `:42` to open that line in the repo's git host, at the scanned commit. A file's name opens the file at its first use. When the scan recorded no git remote, or one the dashboard can't read, both are plain text.

When the list has room, it adds a column for up to three of the props the uses set most. While a prop's default is the only value picked for it, that prop keeps a column too, first, even when the component has only a few uses. A file's cell shows what its uses give the prop: a written value such as `primary`, or `md` where the code writes the default, `md (default)` dimmed for uses Scout reads in full that leave the prop out, `{…}` for **Expression**, **Unknown**, or a dash `–` for **Not set**. A count such as `+2` means the file's uses get other values too. A file's lines show the written value or `md (default)`, and a dash for any other use that leaves the prop out.

Press a column heading, such as **File**, **Uses**, or a prop's name, to sort by it, and press it again to reverse the order. A prop's column sorts a default with its value, and puts **Unknown**, then **Not set**, last in either order.

### Copy the list

**Copy list** copies the uses in view as text: the component and repo, the filters, each file with its line numbers and a link to its first use, and a link back to this view. When a long list has groups, each package's or folder's heading has its own **Copy**.

## Composition

**Composition** shows what renders this component and what it renders, anywhere in the repo, as a diagram. [Composition and ownership](/docs/explanation/composition-and-ownership) explains how Scout works this out.

### Read the diagram

What renders the component is on its left, and what it renders on its right, with a column for each number of steps away: **Directly · 200**, **2 steps away · 107**, and so on. Each column lists the components with the most uses first. Press a box such as **+190 more** to open the rest as a list you can filter, and pick a row to select it.

### Follow a route

Press a box to select it: the diagram draws its route to this component and shows the components one step further out from it. Press it again to hide them. To select one that isn't on screen, type its name or file into **Find a component or a file…** and pick it.

With a component selected, **Open** and its name, such as **Open ProductCard**, goes to its page. Press Escape or × to clear the selection.

**Reset** closes everything you opened and clears the selection. Scroll or pinch to zoom, and drag to pan. On a phone, the tab opens on a list of the same components: press **Diagram** to see the diagram.

The page's link keeps the selection, so a copied link opens with the same route drawn. A **Rendered by** link on **Usage** opens **Composition** with that component selected.

## Good to know

- **Expression is not missing data.** It's a variable or an expression, whose value the app works out when it runs, so the scan can't know it. The file list shows an expression as code, `{…}`, as in `label={…}`. On a file's lines, a variable keeps its name, as in `variant={tone}`, and a spread such as `{...props}` reads `{...rest}`.
- **One tag can count as more than one use.** A tag inside a helper function, such as a `renderRow()` that returns JSX, counts once for every component that calls the helper. It shows as one line, with each of those components after **Rendered by**.
- **The import path is part of the component.** `Button` from `@acme/ui` and `Button` from `@acme/ui/button` are two components, each with its own page. A [lifecycle record](/docs/reference/glossary#lifecycle-record) on `Button` covers both.

[Reading the numbers](/docs/explanation/dashboard/reading-the-numbers) explains what each count includes.

## Next step

Found repos still using a component you want to replace? [Track a migration](/docs/guides/dashboard/track-a-migration) follows each repo's progress to its replacement.
