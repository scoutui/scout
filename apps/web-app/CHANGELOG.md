# @scoutui/web-app

## 0.16.0

### Minor Changes

- [#347](https://github.com/scoutui/scout/pull/347) [`b008517`](https://github.com/scoutui/scout/commit/b0085176238a22e49954b303a5f70c81b4293525) Thanks [@siggerzz](https://github.com/siggerzz)! - A chart over time now draws at most five lines, each in a colour it keeps. With more than five series, tick rows in the table under the chart to choose which five it draws.

- [#340](https://github.com/scoutui/scout/pull/340) [`afd7789`](https://github.com/scoutui/scout/commit/afd7789cf18daffd60f72dbb99f5ee16fa3ba37a) Thanks [@siggerzz](https://github.com/siggerzz)! - A package's page now opens on its uses over time: the number now, how it changed, and a chart you can open in **Charts**. The line under its name names the repo when only one uses the package. Below it, a link shows what its lifecycle records have left.

  Select a component there to go straight to the files that use it. One that several repos have opens in place to list them, so the separate page for a component across repos is gone. Old links to it still work. **no uses** shows the components nothing uses.

  **Change** shows how much each component's uses changed since the chart's first day, and a line under the table counts the components gone since then. When several repos use the package, **Version** shows the versions each component is on.

  The chart builder counts a package's components in use, not every one ever scanned. The search on **Migrations** stays in the page's address, and a package's whole name in quotes finds only its own records.

## 0.15.0

### Minor Changes

- [#325](https://github.com/scoutui/scout/pull/325) [`60b5ca9`](https://github.com/scoutui/scout/commit/60b5ca97d383d6edb19ddf0db40241ff204a7894) Thanks [@siggerzz](https://github.com/siggerzz)! - The **Audit log** in **Settings** is now a table of when each change was made, who made it and what it was. It shows the latest 50, and **Show more** goes back to the first one. It used to stop at the latest 20. The **Settings** page is also wider.

- [#336](https://github.com/scoutui/scout/pull/336) [`86a64c0`](https://github.com/scoutui/scout/commit/86a64c03a90d1afac346fe9c7847a99c928e2bab) Thanks [@siggerzz](https://github.com/siggerzz)! - The **Charts** page is one table, with each chart's type, repos and who it's shared with. A private chart has a lock, and an Admin sees whose it is. It used to be three separate lists.

  The chart builder shows the chart on the left, and its settings and series on the right. You switch between **Uses** and **% of uses** from the chart's own label. On a phone, the settings come first and the table of series no longer scrolls sideways.

- [#329](https://github.com/scoutui/scout/pull/329) [`66b595e`](https://github.com/scoutui/scout/commit/66b595e883601e782b6f9d5b4ceb714af4093b13) Thanks [@siggerzz](https://github.com/siggerzz)! - The dashboard has a new look: a white page under a tinted top bar, one size of button, plainer tables, and the pages above the one you're on beside its title. Animations are off when your system asks for reduced motion.

  A chart's page drops the card around its chart and table. You switch between **Uses** and **% of uses** from the chart's own label, and a **Bars** chart shows both, on the page and in its image, so the chart builder no longer asks for its metric. An image also names each deprecated series as deprecated. Teal no longer marks a replacement, and orange still means deprecated.

- [#326](https://github.com/scoutui/scout/pull/326) [`b3434a5`](https://github.com/scoutui/scout/commit/b3434a5d5c7fdd8aa0f6e75c00bbfe020180c2d2) Thanks [@siggerzz](https://github.com/siggerzz)! - On a repo's **Components** tab, a component's details are easier to scan. The **Deprecated** badge sits beside the name, with the package and its installed version underneath. **Replaced by**, **Retired** and **Also used in** each have their own labelled row. Each prop's values sit under its name.

  The components table no longer has a **Version** column. The version is in the component's details instead.

- [#322](https://github.com/scoutui/scout/pull/322) [`53a0f07`](https://github.com/scoutui/scout/commit/53a0f07aaaebd7edf1b2a8a7157cebb184d2fb05) Thanks [@siggerzz](https://github.com/siggerzz)! - Scout can now send its messages to a Discord channel, as well as to Slack and to a webhook of your own. In **Settings**, press **Add**, select **Discord channel** and paste a webhook URL from Discord. The channel gets **New deprecated uses** and **Finished migrations**, about every repo or only the ones you select, with links to the changes and the commits, and to the files with new uses. [Get Discord messages](https://scoutui.dev/docs/guides/get-discord-messages) shows how to create the webhook.

- [#318](https://github.com/scoutui/scout/pull/318) [`5a85ff1`](https://github.com/scoutui/scout/commit/5a85ff1106dfbc89546df65ea1fbea907c8392b2) Thanks [@siggerzz](https://github.com/siggerzz)! - Find any component, package or repo from any page. Select **Search** in the top bar, or press **⌘K** on a Mac and **Ctrl+K** elsewhere. **Enter** opens the highlighted result, and **⌘Enter** or **Ctrl+Enter** opens it in a new tab.

  **/** opens search too. On a component's **Usage** tab it still goes to that tab's own search box.

  Before you type, Editors and Admins can start with **Add migration record** or **New chart**.

- [#336](https://github.com/scoutui/scout/pull/336) [`86a64c0`](https://github.com/scoutui/scout/commit/86a64c03a90d1afac346fe9c7847a99c928e2bab) Thanks [@siggerzz](https://github.com/siggerzz)! - The migrations list drops its box and sits straight on the page, with lines only between packages. Package, component, and repo names use the same font as the rest of the page. A package's name is no longer cut when there's room for it. The line under the **Migrations** title counts the records in each state, without a total. On a phone, each record reads as a short sentence followed by its figures, and the **Edit record** dialog's buttons no longer overlap when you delete a record.

- [#324](https://github.com/scoutui/scout/pull/324) [`9a0948e`](https://github.com/scoutui/scout/commit/9a0948e6e167b8a6946bd6798dc86abcbba09e13) Thanks [@siggerzz](https://github.com/siggerzz)! - Each channel and webhook in **Settings** now has a **History** of the last 30 days: the messages and tests that were sent, those that couldn't be and why, and those Scout is trying again. It starts with the first message after you upgrade. Channels and webhooks whose last message couldn't be sent are now listed first.

- [#336](https://github.com/scoutui/scout/pull/336) [`86a64c0`](https://github.com/scoutui/scout/commit/86a64c03a90d1afac346fe9c7847a99c928e2bab) Thanks [@siggerzz](https://github.com/siggerzz)! - The **Packages** pages drop their boxes, and long tables scroll with the page instead of in a frame. On a wide screen a package's page puts **Used in** beside **Components**. **Used in** gives the day of each repo's commit, such as "3 Nov". On a phone you can sort the packages list by name or by uses. Package, component, repo, and tag names in these lists use the same font as the rest of the page.

- [#327](https://github.com/scoutui/scout/pull/327) [`938e7f3`](https://github.com/scoutui/scout/commit/938e7f3ab9db25d76032fd8560575998205dbbcc) Thanks [@siggerzz](https://github.com/siggerzz)! - A component's page no longer has a **Composition** tab, and opens straight on where the component is used. A name after **Rendered by** now links to that component's own page, and an old link to **Composition** opens the list of uses.

  The count above the list now starts with the uses, as in `370 uses in 176 files`.

- [#336](https://github.com/scoutui/scout/pull/336) [`86a64c0`](https://github.com/scoutui/scout/commit/86a64c03a90d1afac346fe9c7847a99c928e2bab) Thanks [@siggerzz](https://github.com/siggerzz)! - The **Repos**, **Scan history** and **Settings** pages drop their boxes, and long tables scroll with the page instead of in a frame. On a repo's page, a line sets the component's details apart from the table, and the details keep their place while you scroll. The scan button keeps **‹** and **›** at both ends of the history, greyed out when there's no scan to step to.

  Approving a device no longer needs scrolling: the page's buttons sit near the top.

- [#319](https://github.com/scoutui/scout/pull/319) [`c2091dd`](https://github.com/scoutui/scout/commit/c2091dd5e0939a2e3dc9738b62196689854fb122) Thanks [@siggerzz](https://github.com/siggerzz)! - Find migration records and charts from the top bar's search too. A record matches on what it covers or what replaces it, and opens its migration or retirement chart.

  Before you type, **Recent** lists the last five repos, packages, components, charts, migrations and retirements you opened. The list stays in your browser, and is cleared when someone else signs in there.

- [#323](https://github.com/scoutui/scout/pull/323) [`4564182`](https://github.com/scoutui/scout/commit/4564182c98c1b8045179523005db75b9846fa0d8) Thanks [@siggerzz](https://github.com/siggerzz)! - **Settings** now has three tabs: **People**, **Notifications** and **Audit log**, which was called **History**. A warning sign on **Notifications** shows when a channel's or webhook's last message couldn't be sent.

- [#316](https://github.com/scoutui/scout/pull/316) [`a9fdf45`](https://github.com/scoutui/scout/commit/a9fdf45eec703b47c9c59f3803bc1d1d5390e216) Thanks [@siggerzz](https://github.com/siggerzz)! - Every detail page now has the same header: the back link, the name with its badges and the page's buttons beside it, a grey line that says where the data comes from and then the counts, and a row of warnings under that. On a repo's page, the grey line also has the deprecated count, what changed since the previous scan and **Some uses may be missing**. On a component's and a package's pages, **Replaced by** and **Retired** move to the row of warnings, in smaller text.

  On a chart's page, **Delete** moves into the **⋯** menu as **Delete chart…**, and still asks you to confirm. The title is the same size as on other pages, the buttons line up with it, and the chart's type, repos, creator and who can see it now come before its description.

  A component's page in one repo no longer has an **External** or **Local** badge. The line under its name starts with the type, such as **React**, and says **From** and the package, or **Defined in this repo**, naming the workspace package when the component sits in one, and the file it's defined in. A component's page across repos shows a **Deprecated** badge beside its name in place of the **deprecated in N of M repos** line.

- [#315](https://github.com/scoutui/scout/pull/315) [`5e32d34`](https://github.com/scoutui/scout/commit/5e32d34a669a585c87530faddcf5df640a53cec7) Thanks [@siggerzz](https://github.com/siggerzz)! - The **Migrations** page and a repo's **Migrations** tab now share one table. Every package is a row of its own that says how many components it has records for, or **Whole package**, and starts folded. Select it to see its records. A package with one record now folds the same way as one with several.

  On the **Migrations** page, a new **Used in** column names the repo with the most uses left, and **+2** lists every repo with its uses left, most first. Each repo opens the component's usage in that repo, or the migration's or retirement's chart for that repo. On a package's row it opens that chart, or the repo's **Migrations** tab when the package's records are in different charts.

  **Change** reads as an arrow and a number, such as **↓ 6** in green or **↑ 2** in red, with the day it counts from beside it, or at the top of the column when every row shares it. **Migrated** is no longer green. A retirement's reason wraps onto two lines, and a longer one opens in full when you select it.

  On a repo's **Migrations** tab, each record is its own row, including records that share a replacement, with its uses left in that repo. Packages with no uses left sit under **Show N complete**, which replaces the **In progress** and **Complete** switch.

  A package name too long for its space now keeps the start of its scope and the whole name after the slash, such as `@acme-very-lo…/button`, rather than shortening the scope to `@…`. Hovering over or focusing its row scrolls the rest of the scope into view.

  The dashboard rebuilds its stored chart results once after you upgrade. Until it finishes, the list behind **+2** names repos without their uses left.

- [#321](https://github.com/scoutui/scout/pull/321) [`29b5639`](https://github.com/scoutui/scout/commit/29b5639deb30fc6e5004e8faf5deadc6a01be06a) Thanks [@siggerzz](https://github.com/siggerzz)! - Scout can now send its messages to a webhook of your own as well as to Slack. In **Settings**, **Add** opens a menu with **Slack channel** and **Webhook**. A webhook gets **New deprecated uses** and **Finished migrations** as JSON, about every repo or only the ones you select, signed as the [Standard Webhooks](https://www.standardwebhooks.com/) specification describes, so your receiver can check that a message came from your dashboard. Scout shows the signing secret when you add the webhook, and **Regenerate** replaces it. [Webhook messages](https://scoutui.dev/docs/reference/webhook-messages) lists every field.

  Each row in **Settings** now shows its type. When a message couldn't be sent, the row keeps showing what the channel or webhook gets and adds the reason, such as **Couldn't send on 14 Dec, 09:12 UTC · HTTP 404**. When Slack answers HTTP 400, **Send test** no longer asks you to replace a webhook that works. The worker's log lines changed too: a message it won't try again now ends with `it won't be tried again` instead of `Slack won't take it, so it won't be tried again`, the line for a changed `AUTH_SECRET` covers signing secrets, and a line gives Slack's error code when Slack sends one.

- [#312](https://github.com/scoutui/scout/pull/312) [`904b1ea`](https://github.com/scoutui/scout/commit/904b1ea4ecc0cdbc7aac5b2f877c603dcafaaa4b) Thanks [@siggerzz](https://github.com/siggerzz)! - Slack channels can now get a second message, **Finished migrations**. When a scan of a repo's latest commit no longer uses the components of a migration or retirement that the scan before used, Scout posts which ones the repo finished, how many uses each had, and what to use instead. When adding a channel, an Admin now ticks the **Messages** it gets and chooses **All repos** or **Only selected repos**. **Edit** on a channel's row changes its name, messages and repos, and **Replace** gives it a new webhook without showing the saved one, so an Admin can fix a channel whose webhook stopped working without removing it. **Send test** posts an example of the first message the channel gets. **New deprecated uses** now lists migrations and retirements rather than components, counting each one's uses across every entry point and file, so importing a deprecated component from another entry point, or moving it to another file, no longer counts as new uses. Its table shows each row's uses and how many are new in one column, such as `18 (+2)`, and both messages head their first column **Name**. Channels added before this version keep getting only **New deprecated uses**, about every repo. The worker's log lines now name the message, such as `[worker] Finished migrations message to …`, instead of `[worker] Slack message to …`.

- [#317](https://github.com/scoutui/scout/pull/317) [`701961e`](https://github.com/scoutui/scout/commit/701961e6955be1001a7da0cc8c8c19fb0956820c) Thanks [@siggerzz](https://github.com/siggerzz)! - The tabs in the top bar are now capitalised: **Repos**, **Packages**, **Migrations** and **Charts**.

  On a phone, the tabs sit in a row of their own under the logo and the account button, in place of the **Menu** button. Only the top row stays in view as you scroll.

  **Skip to content** is now the first thing the Tab key reaches on every page. It shows only when focused, and moves focus to the page's title.

  **Settings** and a repo's **Settings** page are now at most 760px wide, with the same left edge as other pages.

- [#336](https://github.com/scoutui/scout/pull/336) [`86a64c0`](https://github.com/scoutui/scout/commit/86a64c03a90d1afac346fe9c7847a99c928e2bab) Thanks [@siggerzz](https://github.com/siggerzz)! - A component's page in one repo drops the box around its list, so files, folders and props sit straight on the page. Each value under **Prop values** has a bar for its share of the uses. A prop opens to its first three values, with **Show all** for the rest.

  On a phone, the search field has room for its text, and a long file path breaks after a slash. The **Used in** table on a component's page across repos shows its column headings there too.

- [#339](https://github.com/scoutui/scout/pull/339) [`9a5962e`](https://github.com/scoutui/scout/commit/9a5962e88d8f4f38cdbc7f1c8760f449b72cd929) Thanks [@siggerzz](https://github.com/siggerzz)! - Tell a repo's compound parts apart. When files write one of the repo's own components with a dotted name, such as `Menu.Item` for `Item`, the repo table shows that name under the component's.

  Search in the top bar and in the chart builder now finds a component by any name files write for it, and shows which one matched. On a component's **Usage** page, **Imported as** now reads **Written as**.

### Patch Changes

- [#328](https://github.com/scoutui/scout/pull/328) [`181ff32`](https://github.com/scoutui/scout/commit/181ff32f049f815c078b0f66d27d95c9cb428f3d) Thanks [@siggerzz](https://github.com/siggerzz)! - On a component's page for one repo, the search box and column headings now stay in view below the top bar as you scroll. Before, they slid behind it.

## 0.14.0

### Minor Changes

- [#292](https://github.com/scoutui/scout/pull/292) [`84b22fc`](https://github.com/scoutui/scout/commit/84b22fcf0dfbf918d03a5bce69ce887671ae0b73) Thanks [@siggerzz](https://github.com/siggerzz)! - The dashboard's worker now sends Scout an anonymous usage ping once a day, starting a day after the upgraded worker first runs: a random ID for the dashboard, its version, whether Scout's Helm chart deployed it, how many repos, scans, saved charts, tags and lifecycle records it stores, how many people signed in during the last 30 days, and how many repos have components of each framework. It never sends names, email addresses or code. [Telemetry](https://scoutui.dev/docs/reference/telemetry) lists every field, and [Privacy](https://scoutui.dev/privacy) says how we handle it. To turn it off, set `telemetry.enabled: false` in the Helm chart's values, or `SCOUTUI_TELEMETRY=false` or `DO_NOT_TRACK=1` on the worker. At start, a worker with the ping on logs `[worker] usage ping on:` and how to turn it off. Only the dashboard's Docker image sends the ping; a dashboard run with Node from a clone of the repository never does.

- [#305](https://github.com/scoutui/scout/pull/305) [`eed6e5d`](https://github.com/scoutui/scout/commit/eed6e5df16e18c4bfbe370cc60f6fba5fc85f2f3) Thanks [@siggerzz](https://github.com/siggerzz)! - The chart of a migration or retirement opened from a repo now links back to that repo's **Migrations** tab. The table under it lists each deprecated component the repo still uses, including each one in a package recorded as a whole, with its uses, how many files they're in, and an **Open usage** link to where they are.

  The browser tab now names the migration or retirement on every such chart, for example `Migration: LegacyButton · @acme/ui-legacy → Button · @acme/ui`, instead of `Chart`.

  On a repo's **Migrations** tab, a package with only one migration or retirement shows it as a row of its own, such as `LegacyButton · @acme/ui-legacy`, instead of a package you have to open first. The **Migrations** tab no longer has a heading above its list.

  When a chart crosses into a new year, its first date shows the year, such as `9 Nov 2025`, and so does the first date of each later year, on screen and in an exported image. The **Change since** heading in the table under a chart shows the year too. Screen readers now announce each chart by its title, and read a migration row's numbers with their labels, such as `5 left`.

- [#308](https://github.com/scoutui/scout/pull/308) [`cadd247`](https://github.com/scoutui/scout/commit/cadd2472e5f1ee69f40d9687e8c302ada711e46a) Thanks [@siggerzz](https://github.com/siggerzz)! - Migrations now have one page. The **governance** page is called **migrations**, at `/migrations`, and the progress that was on the **charts** page is now beside each record: how much is migrated, the uses left, and how they changed. A package with several records also reads how much of it is migrated, across all of them. Select a record to open its chart. The **charts** page now lists only saved charts. Links to `/governance` still open the page.

  Tags have moved from that page to a new **Tags** tab on the **packages** page. You create and edit them the same way as before.

- [#311](https://github.com/scoutui/scout/pull/311) [`1b64dc8`](https://github.com/scoutui/scout/commit/1b64dc8b4a688b8f5764a7f849ffce71bd016084) Thanks [@siggerzz](https://github.com/siggerzz)! - The dashboard can now post to Slack when a scan adds uses of deprecated components. An Admin adds a channel under **Notifications** on the **Settings** page by pasting a Slack webhook URL, and can send a test message to it before or after adding it. Each message names the repo, lists the deprecated components with more uses than in the scan before and what to use instead, names the files with the new uses, and links to the scan's changes and to its commits on the git host. Scout sends one only for a new scan of a repo's latest commit, never for a repo's first scan, a rescan, or a scan of an older commit. A channel whose messages can't be sent shows **Couldn't send on** and when. [Get Slack messages about new deprecated uses](https://scoutui.dev/docs/guides/get-slack-messages) shows how to set it up.

  If you deploy with your own chart, the worker now needs `AUTH_SECRET` and `AUTH_URL`, with the same values as the web server: `AUTH_SECRET` to read the saved webhook URLs, and `AUTH_URL` for the links to the dashboard in each message. Changing `AUTH_SECRET` makes saved Slack channels unreadable, so an Admin has to remove each channel and add it again.

### Patch Changes

- [#299](https://github.com/scoutui/scout/pull/299) [`5faa3d2`](https://github.com/scoutui/scout/commit/5faa3d25e50ba628c284e26c059dae09e764532e) Thanks [@siggerzz](https://github.com/siggerzz)! - Every change in uses left now says which day it counts from. On the **migrations** page and a repo's **Migrations** tab, each migration and retirement counts from the first day on its chart rather than over the last 30 days, and the page names that day. On the **Migrations** tab, the column reads **Since 31 Jul** when every row starts that day. A package's row adds up its migrations and retirements only when they start on the same day. On a migration's or retirement's chart, the line under the heading follows the period you pick, such as **6 fewer since 14 Sep**, rather than reading "in the last 30 days" over a chart of all time.

  A repo's scan button and scan list now name each scan by the day of its commit, such as **Committed 14 Dec**, rather than by when the dashboard received it, so scans uploaded together, as when you fill in a repo's history, no longer all read **Scanned 6m ago**. The list adds the time when two commits share a day, and the year when it isn't the latest scan's. Hover over a scan to see both its commit time and when it was uploaded.

- [#302](https://github.com/scoutui/scout/pull/302) [`91f37cb`](https://github.com/scoutui/scout/commit/91f37cb840b533f01ace60310fe47c6f34b2158c) Thanks [@siggerzz](https://github.com/siggerzz)! - The **repos** list now puts each repo's **Committed** time first and lists repos newest commit first, with **Scanned**, when the dashboard received the scan, after it. After you fill in a repo's history, every scan arrives at once, so the scan time alone no longer orders repos by their code. On a phone, a repo's line opens with its commit time. A repo's scan button uses the same word in its tooltip, **Scanned** rather than **Uploaded**.

  Names are no longer cut short where they tell things apart. On the **migrations** page, the line under a record's name shows a repo's whole name, wrapping after its owner, as in `documenso/documenso`. The package lists in the chart builder and the record dialog show a package's whole name, scope included, wrapping after the scope, rather than shortening `@documenso/remix` to `@…/remix`.

- [#296](https://github.com/scoutui/scout/pull/296) [`d7249d7`](https://github.com/scoutui/scout/commit/d7249d721cc510fcf9f212343016436ca33286d9) Thanks [@siggerzz](https://github.com/siggerzz)! - A repo's **Components** tab keeps its selected row in the page URL, as `?selected=`, beside the search and filters. Going back from a component's page, with the browser's **Back** button or the repo's name at the top of the page, selects that component's row again and scrolls the table to it, instead of selecting the first row. Selecting a component's name to open its page also selects its row. A shared link opens with the same row selected.

- [#304](https://github.com/scoutui/scout/pull/304) [`f1728d2`](https://github.com/scoutui/scout/commit/f1728d2d590e0f78cb46c52eec1e69b7daa5a77b) Thanks [@siggerzz](https://github.com/siggerzz)! - A repo's **Adoption** tab is now called **Migrations**, since it lists the migrations and retirements in that repo. Links to the tab under its old name still open it.

- [#297](https://github.com/scoutui/scout/pull/297) [`b54133a`](https://github.com/scoutui/scout/commit/b54133ab533e91ff234f44dbef45f5c79871320d) Thanks [@siggerzz](https://github.com/siggerzz)! - A component's details panel now gives its change since the first day on its chart, such as **32 to 40 uses since 13 Aug** or **28 fewer since 13 Aug**, rather than "in 3 months" for a history that may be shorter, or, for a deprecated component, "in the last 30 days". The chart's title no longer names a period, and its days show the year when the chart crosses one. On a repo's first scan, a deprecated component shows its single point and the **Fill in past scans** link, as other components do, and both say the same thing: **First seen in this scan.** for a component new in the scan, or **This is the repo's first scan.**

- [#297](https://github.com/scoutui/scout/pull/297) [`b54133a`](https://github.com/scoutui/scout/commit/b54133ab533e91ff234f44dbef45f5c79871320d) Thanks [@siggerzz](https://github.com/siggerzz)! - Secondary text is easier to read: counts, metadata, hints and chips are now 13px rather than 12px, and column headers and chart axis labels are 12px rather than 11px. Page headers line up the same way on every page, and a long search term no longer runs underneath the search box's clear button.

- [#297](https://github.com/scoutui/scout/pull/297) [`b54133a`](https://github.com/scoutui/scout/commit/b54133ab533e91ff234f44dbef45f5c79871320d) Thanks [@siggerzz](https://github.com/siggerzz)! - Tidier wording across the dashboard. A page that fails to load says what couldn't load and offers **Try again**, without a second line repeating it. Search boxes all say **Search** and end in an ellipsis, so the Adoption tab's box now reads **Search components and packages…**. The empty Packages page says packages appear once a scan is uploaded, and empty-state titles all end in a full stop. Two upload errors that could show without their details now say why the upload failed and what to do, like the others.

## 0.13.1

### Patch Changes

- [#282](https://github.com/scoutui/scout/pull/282) [`8d5170d`](https://github.com/scoutui/scout/commit/8d5170da13425acfe4e6355e9a058e9ad141a2e1) Thanks [@nhunsaker](https://github.com/nhunsaker)! - The dashboard has Scout's new icon: four quadrants of design-system building blocks, with an S on a disc at the centre, in Benzol Green and Light Glaucous Blue. It shows in the top bar, on the sign-in page and, as the centre disc alone, in the browser tab. The logo files, wordmark and colours are in the repository's `branding/` folder.

## 0.13.0

### Minor Changes

- [#255](https://github.com/scoutui/scout/pull/255) [`5402b3d`](https://github.com/scoutui/scout/commit/5402b3dca099ee14505c710885715e96da16c48e) Thanks [@siggerzz](https://github.com/siggerzz)! - The details panel's **Unused props** now lists only the declared props that no use sets and that declare no default. A new **Possibly unused props** section lists the ones that something Scout can't read might set or give a default: a use that spreads props, passes the component to a function or comes through a wrapper that can add props, or a default the scan didn't read. A prop with a default that no use sets isn't listed, and a component with no uses shows neither section. Like **Top props**, both leave out styling props such as `className`, test IDs and attributes such as `data-*`, and past five names, **Show N more** shows the rest. **Has unused props** and its count now include only unused props. Its badge reads, for example, `2 unused · 3 possibly unused`. **Top props** counts the uses Scout sees in full that leave a prop out on the prop's default, for example `md (default) 28`, and no longer shows a bar or a count beside each prop. Scans from a CLI that doesn't say whether a prop has a default show those props as possibly unused until the repo upgrades the CLI. The dashboard rebuilds every stored scan's data after the upgrade.

- [#258](https://github.com/scoutui/scout/pull/258) [`9ae28c9`](https://github.com/scoutui/scout/commit/9ae28c9bf4d61ca09d68f0a5add671134af3a7e5) Thanks [@siggerzz](https://github.com/siggerzz)! - On a component with declared props, the names its uses set that it doesn't declare are now listed under **Attributes** on the Usage tab, and left out of **Top props** and the file list's prop columns. For example, a use written `<MainContent grid gap-3>` with UnoCSS attributify classes no longer lists `grid` and `gap-3` as props. The **Undeclared** label beside a prop's name is gone.

- [#260](https://github.com/scoutui/scout/pull/260) [`1c0c59e`](https://github.com/scoutui/scout/commit/1c0c59e6a9413f1f7f8686ede0f791790579bfd2) Thanks [@siggerzz](https://github.com/siggerzz)! - On the Usage tab, **Styling** lists a `className` or `class` one class at a time, such as `w-full 21`, counting every use whose class list includes it, instead of one row per whole string. Picking a class keeps those uses, and its pill reads `className has w-full`. `style`, `sx` and `css` keep their whole values.

- [#258](https://github.com/scoutui/scout/pull/258) [`9ae28c9`](https://github.com/scoutui/scout/commit/9ae28c9bf4d61ca09d68f0a5add671134af3a7e5) Thanks [@siggerzz](https://github.com/siggerzz)! - The Usage tab now says what every use gets for a prop, and groups props as the details panel does. Each prop opens to its values, most used first, then **Expression**, **Unknown** and **Not set**:

  - A value that's also the prop's default reads, for example, `md (default)`. It counts the uses that write `md` and the uses Scout sees in full that leave the prop out. A default that's a variable reads, for example, `{defaultIcon} (default)`.
  - **Expression**: uses that set the prop to a variable or an expression. It replaces `{…}` in the prop values and the details panel. The file list still shows code, as in `label={…}`.
  - **Unknown**: uses that leave the prop out but might set it another way, through a spread, a function the component is passed to, or a wrapper that can add props.
  - **Not set**: uses Scout sees in full that leave out a prop with no known default.

  Props no longer show a count or a bar, values no longer show a bar, and an open prop no longer shows its type, default and whether it's required. Below **Prop values** sit **Possibly unused props** and **Unused props**, which hold the same props as the details panel's lists, then **Styling**, **Events** and **Attributes**. Each group starts closed. Press a possibly unused name to keep its **Unknown** uses. **Unused props** names, and possibly unused names with no **Unknown** uses, are dimmed, and names under **Unused props**, **Events** and **Attributes** have nothing to open. **Styling** still opens to its values, and like events and attributes, its names no longer show a count.

  In the file list, a file's prop cells show the row its uses count on: the default's value dimmed (`md`), **Unknown**, or a dash for **Not set**. Before, a file whose uses left a prop out showed a dash.

  On a file's lines, a dash still marks a use that leaves the prop out. A column sorts a default with its value, and puts **Unknown**, then **Not set**, last in either order. A **Not set** filter's pill reads like the others, for example `size = Not set`.

  In the details panel, **Top props** shows a value that's also the default as one value, for example `true (default) 4`, and links it to its row. **Unused props** shows plain names, and neither it nor **Possibly unused props** shows a count in its heading. When the component has uses Scout can't fully see, each possibly unused name is a link that opens its **Unknown** uses on the Usage tab; otherwise the names are plain too. **ⓘ** beside **Possibly unused props** says why props on this component might be unused. Wrappers such as `memo` and `forwardRef`, which pass props through, no longer make a prop possibly unused. On a prop with a known default, a link to its **Not set** row or to the default's value, such as `md`, opens `md (default)`. The dashboard rebuilds every stored scan's data after the upgrade.

### Patch Changes

- [#275](https://github.com/scoutui/scout/pull/275) [`7973f53`](https://github.com/scoutui/scout/commit/7973f53b5f1b7a4a007b63f482f637fbc43f45c1) Thanks [@nhunsaker](https://github.com/nhunsaker)! - **Has unused props** under **Filter** › **Props**, its count and the row's `N unused props` pill now cover components from your repo only. A component from an installed package, such as sonner's `Toaster`, no longer shows up there: your repo can't drop a prop from a component it doesn't own, and a prop it never passes only means it uses the default. That component's unused props stay on its own page and in the details panel.

- [#258](https://github.com/scoutui/scout/pull/258) [`9ae28c9`](https://github.com/scoutui/scout/commit/9ae28c9bf4d61ca09d68f0a5add671134af3a7e5) Thanks [@siggerzz](https://github.com/siggerzz)! - The Usage tab shows each count once. Without filters, the count above the file list reads only the files, such as `36 files`, because the tab's label already counts the uses. Under filters it still reads, for example, `8 of 10 uses · 8 files`. A folder or package heading in a grouped file list shows its uses under **Uses** in place of `32 uses in 23 files`, and the heading over an ungrouped list shows only the folders its files share. When every use is in one folder, **Used in** reads, for example, `All in availability/`.

- [#260](https://github.com/scoutui/scout/pull/260) [`1c0c59e`](https://github.com/scoutui/scout/commit/1c0c59e6a9413f1f7f8686ede0f791790579bfd2) Thanks [@siggerzz](https://github.com/siggerzz)! - The Usage tab's file list tells a use that writes a prop's default from one that leaves the prop out. A value column shows a written default as a value, such as `md`, and a use Scout sees in full that leaves the prop out as `md (default)`, dimmed, on the file and on its lines. Picking only a prop's default, such as `true (default)`, keeps that prop's column, first, even for a component with only a few uses, so each file shows which of its uses write `true` and which get it by default.

  Names under **Events** and **Attributes** open to their values again, as under **Styling**, so you can filter by them, such as `data-testid="pay"`.

## 0.12.0

### Minor Changes

- [#252](https://github.com/scoutui/scout/pull/252) [`c7623f7`](https://github.com/scoutui/scout/commit/c7623f7fc9c4a5d1d2c72b24815ca47c8b675f38) Thanks [@siggerzz](https://github.com/siggerzz)! - New: set `SCOUTUI_EDITOR_GROUP` (chart: `auth.editorGroup`) to a group in your sign-in provider, and its members are Editors, checked at each browser sign-in like the admin group. They show on **People** as **Editor (from SSO group)**, and their role can't be changed there. It doesn't count as an admin setting.

  New: set `SCOUTUI_ROLES_FROM_GROUPS_ONLY=true` (chart: `auth.rolesFromGroupsOnly`) to take roles only from your groups and `SCOUTUI_ADMINS`. Nobody's role can be changed on **People**, anyone in neither group is a Viewer, and roles set on **People** before are kept for if you turn it off. It needs `SCOUTUI_ADMIN_GROUP` or `SCOUTUI_EDITOR_GROUP`, and any value other than `true` or `false` stops the web server from starting, so a typo can't leave roles on the People page counting.

  The `[auth]` line logged when the dashboard can't read someone's groups now reads `Couldn't read <email>'s groups, so they get no role from SCOUTUI_ADMIN_GROUP or SCOUTUI_EDITOR_GROUP until they sign in again: <reason>`.

## 0.11.0

### Minor Changes

- [#179](https://github.com/scoutui/scout/pull/179) [`ac0de31`](https://github.com/scoutui/scout/commit/ac0de31d69d587d76e8d8687011afdefb7978a71) Thanks [@nhunsaker](https://github.com/nhunsaker)! - New: on a repo page's components table, pick **Filter** > **Props** > **Has unused props** to show only components with a declared prop the scan never saw passed. Each row then reads, for example, `3 unused props` beside its name. It's also in the page URL as `unused-props=true`. A component's details also list its unused props by name, under **Unused props**, in place of the count of props never set.

- [#229](https://github.com/scoutui/scout/pull/229) [`f5e2a38`](https://github.com/scoutui/scout/commit/f5e2a3840a441687de3c8111e887b5df882bd4bd) Thanks [@siggerzz](https://github.com/siggerzz)! - The chart builder lists series as checkboxes in the **Series** column, under **Tags**, **Your code** and **Packages**, instead of in a list that opened over the page. Check a row to add its series and uncheck it to remove it; pressing Enter in **Add a series** no longer adds the first match. Typing in **Add a series** lists the tags that match, and each matching component under its package, whose count reads, for example, **4 of 126**. A component defined in your code reads **Local** and its repo instead of its workspace package. A package's component count, such as **52 components**, now opens the package in place, with its five most used components under it and **Show all 52** for the rest, instead of narrowing the search to that package. To find a component in one package, type a word from each name, such as `icons arrow`. The **Series** column scrolls on its own beside the chart.

  The series you've added are listed in a table under the preview instead of at the top of the **Series** column, in the order you added them, with each one's latest uses or share and its **×** and **Only deprecated components** controls. On a **Table** chart, that table is the preview. Past about ten series, the table scrolls on its own.

  **Cancel** and **Save chart** now sit beside the page's title, and pressing Enter in **Name** saves the chart. **Save chart** no longer greys out: saving without a name or a series says what's missing beside it. Screen readers now hear **Chart type**, **Metric** and **Visibility** as groups of options to choose one from.

- [#227](https://github.com/scoutui/scout/pull/227) [`a893dff`](https://github.com/scoutui/scout/commit/a893dff41b90ecdf7c57395aa7c927ea58ec0330) Thanks [@siggerzz](https://github.com/siggerzz)! - On the governance page, Add record and a record's Edit now open a dialog instead of a form on the page. Once you pick a package or component it shows as a card, with Change to pick another. The Replaced and Retired toggle is now a choice of what teams should do instead, "Move to a replacement" or "Retire it", and the chosen one shows its Replacement or Reason field. Create record keeps the dialog open for the next record and counts what you've added; Show lists those records. Closing the dialog with unsaved changes asks whether to discard them first. With no records yet, the form no longer opens on its own: press Add record.

- [#222](https://github.com/scoutui/scout/pull/222) [`677ac45`](https://github.com/scoutui/scout/commit/677ac458d53d4440bbf57ee75793c6abad0a8e07) Thanks [@siggerzz](https://github.com/siggerzz)! - The dashboard now asks search engines not to list its pages, so a dashboard with guest view turned on stays out of search results. Pages a search engine has already listed drop out the next time it visits them. Anyone with the dashboard's address can still open it.

- [#230](https://github.com/scoutui/scout/pull/230) [`877d3a2`](https://github.com/scoutui/scout/commit/877d3a2a8bc4a79d384b1e79ab6f193b999f34ea) Thanks [@siggerzz](https://github.com/siggerzz)! - In the governance record dialog, **Package or component** and **Replacement** now list their results inside the dialog, grouped by package as in the chart builder's **Series** column, instead of in a list that opened over the dialog. The dialog scrolls as one, and the search box you're typing in stays at its top. A new record starts with just **Package or component**, which lists the packages before you type, the most used first; the rest of the form appears once you've picked one. **Replacement** lists results once you type. Press a package's name to record the whole package, or press its component count, such as **129 components**, to open it and pick one component. While you type, each match shows under its package, whose count reads, for example, **4 of 126**. Packages written in your own repos are listed with the others by how much they're used, and their matching components show under them. A package or component that already has a record stays in the list, greyed out, with the reason, such as **Already recorded**. The search no longer narrows to a package, the **All of** row is gone, and pressing Enter in either search box no longer picks anything. Once picked, the replacement shows as a card with **Change**, like the package or component. **Change** clears the pick and opens the search again, keeping your other answers.

  Screen readers now hear how many results a search lists once you stop typing, in the record dialog and in the chart builder's **Add a series**.

### Patch Changes

- [#228](https://github.com/scoutui/scout/pull/228) [`68f4248`](https://github.com/scoutui/scout/commit/68f4248db87729ed4dfab298e55a7c75a41dc163) Thanks [@siggerzz](https://github.com/siggerzz)! - In the chart builder, a deprecated series now shows its deprecated marker and colour as soon as you add it. Before, it first showed as an ordinary series and changed a moment later, and the series after it could change colour too.

- [#226](https://github.com/scoutui/scout/pull/226) [`c596e27`](https://github.com/scoutui/scout/commit/c596e27f3d2df6b583f9317a0201a9881afe8b63) Thanks [@siggerzz](https://github.com/siggerzz)! - Keyboard focus rings on list and table rows now round to the panel's corners, so the first and last rows' rings are no longer cut off where the panel's rounded corners clip them. This covers the repos, packages and components tables, the charts list, the governance records and the search lists' highlighted option.

- [#225](https://github.com/scoutui/scout/pull/225) [`f2d65bd`](https://github.com/scoutui/scout/commit/f2d65bd7a4ee111d2f43914cf91bc3ae12a169bb) Thanks [@siggerzz](https://github.com/siggerzz)! - Screen readers now hear which column is sorted, and in which direction, in the packages list, a package's "Used in" and "Components" tables, a component's "Used in" table and dashboard charts shown as a table. Names with numbers in them sort by number, so `Button2` comes before `Button10`. In the package and component searches of the chart builder and governance, and the Find box on a component's composition tab, pressing Enter to confirm Japanese, Chinese or Korean text no longer picks a result. When the browser refuses to copy a file list on the Usage tab, the Copy button now reads "Couldn't copy" and screen readers hear "Couldn't copy the list. Try again.", where before nothing happened. Where the browser doesn't allow copying at all, such as a dashboard served over plain http, the Copy buttons no longer show.

## 0.10.0

### Minor Changes

- [#219](https://github.com/scoutui/scout/pull/219) [`712a381`](https://github.com/scoutui/scout/commit/712a38179dca8e1319b335c5719bc994458acccd) Thanks [@siggerzz](https://github.com/siggerzz)! - The repo page's components table has a details panel beside it. Select a row to see the component's replacement or retirement, how many other repos use it, a chart of its uses or its migration, its most-set props and values, and the packages that use it most, each linking to its usage already filtered. ↑ and ↓ move between components. In a narrow window or on a phone, the details open in a sheet. Component names get more room in the table, the **since previous scan** view has its own **Change** column, and a deprecated component's replacement is easier to spot.

- [#215](https://github.com/scoutui/scout/pull/215) [`032cd9a`](https://github.com/scoutui/scout/commit/032cd9a0ee9690e9f38d9cbc6b8f447a816f3524) Thanks [@siggerzz](https://github.com/siggerzz)! - The repo page has a shorter header. Under the repo's name, one status line shows the repo's git remote, the commit and branch, how many deprecated components are in use, what changed since the previous scan (for example `+3 added · −1 removed · 4 changed since previous scan`), and, when the scan couldn't see everything, "Some uses may be missing" with a button that lists the gaps. ‹ and › beside the scan button step to the previous and next scan, and the scan button's menu lists recent scans followed by the scan ID, package count and scanner version. On an older scan, a "Back to latest" button sits beside the scan button. Settings is now a labelled button in the header instead of an item in the "⋯" menu.

- [#214](https://github.com/scoutui/scout/pull/214) [`55eac69`](https://github.com/scoutui/scout/commit/55eac694fa1d80c9e2f29bc1ac7de37532e0aae8) Thanks [@siggerzz](https://github.com/siggerzz)! - The repos list has a **Last scan** column, showing when the dashboard received each repo's latest scan, and lists the most recently scanned repos first. **Committed** stays beside it. The branch and commit now sit under the repo's name, so a long branch name no longer pushes the other columns off the edge. **Changes** always reads in words, such as **+3 added · −16 removed**, at every width, and the filter button now reads **Changed since previous scan**. On a phone, each repo starts with when it was scanned and spells out what changed since its previous scan.

### Patch Changes

- [#219](https://github.com/scoutui/scout/pull/219) [`712a381`](https://github.com/scoutui/scout/commit/712a38179dca8e1319b335c5719bc994458acccd) Thanks [@siggerzz](https://github.com/siggerzz)! - On a component's **Usage** tab, a prop set to one of several values, such as `size={open ? "small" : "medium"}`, now reads the same on every row, whichever order its values were written in. After the upgrade, the dashboard rebuilds its stored scans in the background.

- [#219](https://github.com/scoutui/scout/pull/219) [`712a381`](https://github.com/scoutui/scout/commit/712a38179dca8e1319b335c5719bc994458acccd) Thanks [@siggerzz](https://github.com/siggerzz)! - Stepping back through a repo's scans no longer moves the scan button: **Back to latest** now sits beside it.

- [#213](https://github.com/scoutui/scout/pull/213) [`6942413`](https://github.com/scoutui/scout/commit/694241343904e9fa9ea4d495a00b440cb9ec3700) Thanks [@siggerzz](https://github.com/siggerzz)! - A chart page now has an **Export** button for its image and table, and the **⋯** menu holds only sharing and **Duplicate**, so it's hidden for people who can't use either. In bar charts, a package under a bar's name is no longer cut off at its start, and one too long for the label column breaks after its scope onto another line. The components table on a repo page keeps its **Version**, **Files** and **Uses** headings whole at narrow widths, and on a phone a long component or package name ends in an ellipsis instead of running off the row. A component's **Usage** tab calls its packages or folders **Used in** throughout, the folder or package filter chip says **Used in** too, and on a phone the props under each file wrap instead of being cut off. The Governance page's description and the roles on **Settings → People** are shorter, and the roles now say that Viewers can see governance.

- [#212](https://github.com/scoutui/scout/pull/212) [`62a6e3d`](https://github.com/scoutui/scout/commit/62a6e3d1c0f704f2ea3926f05606a9b52b3384d0) Thanks [@siggerzz](https://github.com/siggerzz)! - Column headings and labels are no longer in capitals; they read in sentence case, such as **Uses** and **Chart type**. Words that were shown in the faintest grey, such as a package's scope, a file's folders and **first scan**, now use the same grey as other secondary text, and the faintest grey is kept for dashes and separators. On a repo page, the **Components** and **Adoption** tabs show how many each holds, and on a component's page the **Composition** tab shows how many components render it or are rendered by it. The Governance and Settings pages now sit on the same page width as the other pages, so their titles line up with the rest, while the record form and the people table keep a comfortable width. A repo page's tabs now line up with its title and sit on a rule, like the tabs on a component's page.

## 0.9.1

### Patch Changes

- [#202](https://github.com/scoutui/scout/pull/202) [`cfb439b`](https://github.com/scoutui/scout/commit/cfb439ba083b6261e54d61fa052a28bd433804ca) Thanks [@siggerzz](https://github.com/siggerzz)! - Fix: browser sign-in now sends a `state` to your sign-in provider as well as PKCE. Providers that require one, such as Okta, rejected the sign-in without it, and the dashboard showed `OAuthCallbackError`.

## 0.9.0

### Minor Changes

- [#190](https://github.com/scoutui/scout/pull/190) [`d178731`](https://github.com/scoutui/scout/commit/d178731e0548b7c5959b221be26e2137c0613197) Thanks [@siggerzz](https://github.com/siggerzz)! - Adds a guest view, off by default. Set `SCOUTUI_GUEST_VIEW=true`, or `auth.guestView: true` in the Helm chart, to let anyone view the dashboard without signing in, read-only. Guests see repos, packages, components, governance and charts shared with everyone, and can't change anything. Turning it on makes every repo on the dashboard public. People still sign in at `/login`.

  Viewers can now see the governance page too: its records, uses left and tags, without the controls to add or change them.

- [#185](https://github.com/scoutui/scout/pull/185) [`c0238d8`](https://github.com/scoutui/scout/commit/c0238d8e1a65afc1d8a0580407409600f31e576e) Thanks [@siggerzz](https://github.com/siggerzz)! - The packages list, package pages and a component's page across repos now show the versions in use as a range, such as `3.1.0 – 4.2.0`, instead of a count or a version bar. The version bar and the coloured dots in the **Used in** tables are gone: they marked the highest version found in your scans, which isn't necessarily the newest one published. Sorting the **Used in** tables by **Version** now orders versions correctly, so `1.5.0` comes before `1.14.0`.

  Chart pages now have the same back link above the title as other detail pages, in place of the `Charts / <chart name>` trail.

  The **Repos** picker when building a chart, the role picker in settings and the dev sign-in role picker now open a menu in the dashboard's own style, and their arrow no longer sits against the edge.

### Patch Changes

- [#186](https://github.com/scoutui/scout/pull/186) [`b173e56`](https://github.com/scoutui/scout/commit/b173e568795defbbe9b6861b5c4366fda556ed5d) Thanks [@siggerzz](https://github.com/siggerzz)! - A saved chart that leaves out some of its series now says so above the chart, for example **2 series are left out · not in checkout**. Open the notice to see which series and how to get them back.

- [#189](https://github.com/scoutui/scout/pull/189) [`6f3dfc7`](https://github.com/scoutui/scout/commit/6f3dfc7250aab84cb583d906ca554cb41889b1e7) Thanks [@siggerzz](https://github.com/siggerzz)! - Repo, package and component page headers name a component's type the way its badge and the **Type** filter do: **React**, **Vue**, **Web component** and **Undefined element**. A single web component's page no longer reads **web components**.

- [#189](https://github.com/scoutui/scout/pull/189) [`6f3dfc7`](https://github.com/scoutui/scout/commit/6f3dfc7250aab84cb583d906ca554cb41889b1e7) Thanks [@siggerzz](https://github.com/siggerzz)! - A repo page showing an older scan says less: the notice reads **Viewing an older scan from 3 days ago.** without when the scan arrived, and the **Components** table drops the **not in the latest scan** label and the **0 uses** note beside **Added**. A row without a component page still has no link, and the **Uses** column still shows 0.

- [#186](https://github.com/scoutui/scout/pull/186) [`b173e56`](https://github.com/scoutui/scout/commit/b173e568795defbbe9b6861b5c4366fda556ed5d) Thanks [@siggerzz](https://github.com/siggerzz)! - When building a chart scoped to one repo, a component series that repo doesn't have now reads, for example, **Not in checkout** under its name, so it no longer looks like a component the dashboard can't find.

## 0.8.0

### Minor Changes

- [#174](https://github.com/scoutui/scout/pull/174) [`4e1bc87`](https://github.com/scoutui/scout/commit/4e1bc87746918d7e05bcc119305a6cff082c0e38) Thanks [@nhunsaker](https://github.com/nhunsaker)! - The dashboard now accepts a scan with a framework it doesn't know by name (not just React and Vue), and shows those components under their own framework name instead of counting them as React.

### Patch Changes

- [#182](https://github.com/scoutui/scout/pull/182) [`60d946c`](https://github.com/scoutui/scout/commit/60d946cc47ff9ed8b3f4675daeb4d7901405ddc5) Thanks [@siggerzz](https://github.com/siggerzz)! - The chart builder's series list now scrolls on its own once it is taller than the chart, so a chart with many series no longer stretches the page, and the "Add a series" box stays in place while you pick.

## 0.7.0

### Minor Changes

- [#157](https://github.com/scoutui/scout/pull/157) [`15223e1`](https://github.com/scoutui/scout/commit/15223e1e922c53b83d948df378440ec59b777b45) Thanks [@siggerzz](https://github.com/siggerzz)! - New: `OIDC_EXTRA_SCOPES`, scopes for the dashboard to ask your sign-in provider for on top of `openid profile email`, separated by spaces. Set it to `groups` when your provider sends groups only when asked, as Okta does, so `SCOUTUI_ADMIN_GROUP` works. With the Helm chart, set `auth.oidc.extraScopes`.

## 0.6.0

### Minor Changes

- [#156](https://github.com/scoutui/scout/pull/156) [`0d83505`](https://github.com/scoutui/scout/commit/0d8350500b211450a2d487d3da880103674994e7) Thanks [@siggerzz](https://github.com/siggerzz)! - Each repo has its own CI upload token, made on the repo's new Settings page: open the repo's **⋯** menu and choose **Settings**. Editors and Admins create a token there, see it once, and can regenerate or revoke it. A token uploads scans of its own repo only. **Delete repo** moves onto the same page.

  **Breaking:** the dashboard no longer reads `SCOUTUI_CI_UPLOAD_TOKEN`, so CI jobs that upload with it stop working. After upgrading, create a token on the Settings page of each repo that uploads from CI, save it as that repo's `SCOUTUI_TOKEN` CI secret, and remove `SCOUTUI_CI_UPLOAD_TOKEN` from the dashboard's environment.

### Patch Changes

- [#154](https://github.com/scoutui/scout/pull/154) [`f9efeb4`](https://github.com/scoutui/scout/commit/f9efeb41e9c676d8f5b15c67dbdd802dd88ec95d) Thanks [@siggerzz](https://github.com/siggerzz)! - The dashboard image updates postcss-selector-parser to 7.1.6, which fixes a denial-of-service advisory (GHSA-rj75-hqrm-r3gf).

## 0.5.0

### Minor Changes

- [#151](https://github.com/scoutui/scout/pull/151) [`2441a01`](https://github.com/scoutui/scout/commit/2441a018903c59706e00e8ba595a456990fc6301) Thanks [@siggerzz](https://github.com/siggerzz)! - Lines past the seventh in a trend or stacked chart now take all five line colours in turn, instead of only two. The first seven keep theirs.

  Hovering a line, or hovering or focusing its row or its name, lights that line and dims the rest. With up to four lines, each line's full name sits at its end. Press a line's name, or anywhere in its row in the table, to see it on its own, and press it again to see every line. The time axis labels the chart's first day.

  The CSV, the copied table and the image take only the lines drawn: the ones your search finds, or the one line shown on its own. A chart's image names its ten largest lines, or a stacked chart's legend its ten largest bands, and no longer says how many more there are.

  On a phone, the table under a trend chart shows each line's change under its uses, so component and package names fit without breaking mid-word, and the names under a chart are easier to tap. In a narrow chart, such as the builder's preview, the table puts each package under its component's name.

## 0.4.0

### Minor Changes

- [#129](https://github.com/scoutui/scout/pull/129) [`5080e42`](https://github.com/scoutui/scout/commit/5080e425d6aff95dc16d3701f6efff2ece6361f0) Thanks [@siggerzz](https://github.com/siggerzz)! - The chart builder's **Add a series** box now offers components and packages your repos no longer use, after the ones in use, most recently used first. You can chart a component your teams have moved off and watch its uses fall to zero. With one repo picked, the box offers what that repo uses or has used. A package's count now includes the components it no longer uses, so it matches the list you see when you pick the package.

- [#125](https://github.com/scoutui/scout/pull/125) [`08b3773`](https://github.com/scoutui/scout/commit/08b37734c0de46d88d891e8e59234fffe6011468) Thanks [@siggerzz](https://github.com/siggerzz)! - In the chart builder, one **Add a series** box replaces the Tags, Packages and Components tabs. It searches the way Governance's boxes do: the best match comes first, tags and packages before components, and picking a package narrows the search to it, with a row that adds the whole package. The list stays open while you add series. In both places, a long package name shortens its scope rather than losing its end.

- [#135](https://github.com/scoutui/scout/pull/135) [`9707870`](https://github.com/scoutui/scout/commit/97078709808b7187cfc04c1e5b288733bb59ba21) Thanks [@siggerzz](https://github.com/siggerzz)! - A chart's tooltip lists every line, scrolling past 11, with the line under the pointer in bold, instead of stopping at 10 with "N more series". Click or tap a chart, or press Enter on it, to pin its tooltip so the list can be scrolled; Escape or a click elsewhere unpins it. The pointer turns into a hand where a click pins, and clicking or tapping a chart no longer leaves a ring around it or its dots. A stacked chart's tooltip names the repos that join, bars are solid on screen, a bar chart's image grows to fit its bars, and the previews on the Charts page follow dates and each chart's saved range. The versions bar on a package or component page reads the latest version and "other" instead of "+N more".

- [#132](https://github.com/scoutui/scout/pull/132) [`eaacfc8`](https://github.com/scoutui/scout/commit/eaacfc8adefadd1d98ef9bf1d4ded97f335a039c) Thanks [@siggerzz](https://github.com/siggerzz)! - The Charts page lists migrations and retirements together, grouped by the package each one moves away from. Each package shows its uses left, how they changed over the last 30 days and its trend, and opens onto every migration and retirement in it. **In progress** and **Complete** switch between unfinished and finished work, and with more than 10 a search finds a component or package. A migration or retirement of several components now names every one of them instead of four and "+N more". While you scroll, the column headings and an open package stay in view, and so do the headings of the table of lines under a saved trend chart. The dashboard recalculates its migration and retirement results after the upgrade.

- [#127](https://github.com/scoutui/scout/pull/127) [`c9d98b3`](https://github.com/scoutui/scout/commit/c9d98b30662e94f1ef95d066986264fba69f8e29) Thanks [@siggerzz](https://github.com/siggerzz)! - A migration's **% migrated** and its chart count the replacement only in repos that have used the component or package it replaces, so repos that never needed to migrate no longer raise them. A repo that finished migrating before its first scan isn't counted until scans of older commits that still use the old one are uploaded. A migration whose old component no repo has used shows no percentage and says there's nothing to migrate. The dashboard recalculates its migration charts after the upgrade.

- [#137](https://github.com/scoutui/scout/pull/137) [`2fb32e5`](https://github.com/scoutui/scout/commit/2fb32e50af522fd95954035db9ac682d1134554c) Thanks [@siggerzz](https://github.com/siggerzz)! - The chart of a migration of several components draws each old component as its own line beside the replacement's, so you can see which one still has the most uses. A table under the chart lists each line's uses and how much they changed over the period you picked: green when an old component's uses went down or the replacement's went up, red the other way. Its row on the Charts page still shows the migration as a whole. The dashboard recalculates its migration and retirement results after the upgrade.

- [#141](https://github.com/scoutui/scout/pull/141) [`ddf5d79`](https://github.com/scoutui/scout/commit/ddf5d797ed682c1aa5162b40fc22ea12dbe29667) Thanks [@siggerzz](https://github.com/siggerzz)! - A repo's **Adoption** tab now lists its migrations and retirements the way the **Charts** page does: grouped by the package they move away from, split into **In progress** and **Complete**, with a search once there are more than 10. Each row opens its chart for that repo alone, and the chart page names the repo where it shows the chart's scope.

- [#128](https://github.com/scoutui/scout/pull/128) [`7eff26e`](https://github.com/scoutui/scout/commit/7eff26eb7ee7c8163a5cf6727f6a8adf62a92f2f) Thanks [@siggerzz](https://github.com/siggerzz)! - On a saved chart's page, a Trend chart with two or more lines lists them in a table under the chart, with each line's latest uses or share and its change over the period picked above the chart, under a heading such as "Change since 2 Jul". With more than 10 lines, the table lists the first 10, with Show all and a search by component or package name; while you search, the chart and its export show only the matching lines. When two components on the chart have the same name, each row shows the folder or file that tells them apart.

### Patch Changes

- [#133](https://github.com/scoutui/scout/pull/133) [`47147e1`](https://github.com/scoutui/scout/commit/47147e1c1fdfd111b0806ebd4b50daf94c0c78b8) Thanks [@siggerzz](https://github.com/siggerzz)! - A Trend chart's image (**Download PNG** and **Copy image**) now names every line in full. When a package is too long to fit beside its component's name, every package goes on the line beneath its name, so the names read as one list. Two named lines with the same name show the folder that tells them apart. A name is joined to its line only when it had to move clear of another name, and then in that line's colour. The time axis labels the chart's first and last day, on a Stacked chart's image too, and the dot at a line's end no longer cuts a gap in the lines around it.

- [#140](https://github.com/scoutui/scout/pull/140) [`805787f`](https://github.com/scoutui/scout/commit/805787f792059254307d90942ef018a412f2782b) Thanks [@siggerzz](https://github.com/siggerzz)! - A chart's image (**Download PNG** and **Copy image**) shows its whole title, wrapping a long one onto more lines instead of cutting it short, and the image grows taller to fit. When a chart's data covers one repo, the image names that repo instead of saying "1 repo".

- [#122](https://github.com/scoutui/scout/pull/122) [`f607183`](https://github.com/scoutui/scout/commit/f607183ff84abea755b659dffac69b1df41da966) Thanks [@siggerzz](https://github.com/siggerzz)! - Charts with many series are easier to read. Hovering a chart, the tooltip stays with the pointer and lists the ten largest values at that scan, then how many series it leaves out. A chart's exported image keeps its plot readable however many series it has: a trend names its ten largest lines at their ends with their latest values, a stacked chart's legend lists its eight largest series, and both say how many more there are. When every series comes from one package, the image names that package once under the title.

- [#121](https://github.com/scoutui/scout/pull/121) [`05776ae`](https://github.com/scoutui/scout/commit/05776ae97cf7dd92544357497c9b1199b568aee6) Thanks [@siggerzz](https://github.com/siggerzz)! - On a component's Usage tab, a component whose uses all sit in one package of a monorepo now names that package above its folders, as in **Used in** `@acme/web`. In the **Used in** list, a package name too long for the column keeps the part that tells it apart: its scope reads `@…`, as in `@…/purchase-status`, so two long names that share a scope no longer look the same. On the Composition tab, the component's own box shows its name in full, with no package or path after it.

- [#130](https://github.com/scoutui/scout/pull/130) [`8493eb5`](https://github.com/scoutui/scout/commit/8493eb5a5d31367fe3ead1b93bc0765fdb23d274) Thanks [@siggerzz](https://github.com/siggerzz)! - The dashboard fits a phone better: a component's **Used in** list, a repo's **Scan history** and a package's repos no longer scroll sideways, column headers and the scan switcher are easier to tap, tabs, toggles and filter chips respond when pressed, the sign-in pages fit the screen, and a count of one reads "1 use".

- [#142](https://github.com/scoutui/scout/pull/142) [`bc4b85a`](https://github.com/scoutui/scout/commit/bc4b85a537f64e986e9cd965da26f5a5a494fa26) Thanks [@siggerzz](https://github.com/siggerzz)! - **Deprecated components in use** now counts only deprecated components with at least one use. A deprecated component a scan lists but nothing uses, such as one the repo defines and never renders, keeps its warning icon but is no longer counted. This applies to the repo page's header and its change since the previous scan, the **Deprecated** column on the repos and packages lists, a package page's header, and every **deprecated** chip. The chip now shows only the components it counts.

- [#123](https://github.com/scoutui/scout/pull/123) [`98aee60`](https://github.com/scoutui/scout/commit/98aee60797ee01cdffe99bf2f9eb716f810f725e) Thanks [@siggerzz](https://github.com/siggerzz)! - The Governance page now opens with each package's records folded, one line per package. Open a package to see its records. A search still shows every record that matches, a record you add or follow a link to opens its package, and packages under **Show N complete** open with that section.

- [#141](https://github.com/scoutui/scout/pull/141) [`ddf5d79`](https://github.com/scoutui/scout/commit/ddf5d797ed682c1aa5162b40fc22ea12dbe29667) Thanks [@siggerzz](https://github.com/siggerzz)! - The keyboard focus ring now shows on the **Charts** page's saved charts and on the Scout link in the header.

- [#143](https://github.com/scoutui/scout/pull/143) [`cb6a8d4`](https://github.com/scoutui/scout/commit/cb6a8d45370fa502ee8b337fa5b570d03a5694c9) Thanks [@siggerzz](https://github.com/siggerzz)! - The chart of a migration of more than two components says how many in its heading, such as "Migration: 8 components · @acme/ui-legacy → @acme/ui", instead of naming every one. The table under the chart still names each component. The chart's image and the page's breadcrumb use the same shorter title, and the breadcrumb of a migration of two components from different packages now names both. On a phone, a package name in the heading moves to the next line whole instead of breaking after its scope. The dashboard recalculates its migration and retirement results after the upgrade.

- [#139](https://github.com/scoutui/scout/pull/139) [`f3d75d3`](https://github.com/scoutui/scout/commit/f3d75d344ffed7eb63dace17c03f3c49a35a5da4) Thanks [@siggerzz](https://github.com/siggerzz)! - On a phone, the header shows a Menu button, the Scout logo and your account. Menu opens a list of the pages you can see, with the one you're on marked. The theme moves from its own button into the account menu, on every screen size. The account menu shows your full name and email, with your role under them. A component's page now marks packages as the current page.

- [#134](https://github.com/scoutui/scout/pull/134) [`1a2de59`](https://github.com/scoutui/scout/commit/1a2de598911c4903118603dd8b907a1766f1c7f1) Thanks [@siggerzz](https://github.com/siggerzz)! - On a phone, the header now shows one button named after the page you're on, such as **packages**, which opens a menu of every page, so no page is cut off at the edge of the screen. Screen readers name the logo Scout, the keyboard focus ring on a tab is no longer cut off, and menus, popovers and dialogs only fade in when your device asks for reduced motion.

- [#124](https://github.com/scoutui/scout/pull/124) [`6b6bd9c`](https://github.com/scoutui/scout/commit/6b6bd9c86b72fc56c08ba341fd092d289c9c09cb) Thanks [@siggerzz](https://github.com/siggerzz)! - On a component's Usage tab, a component that declares no props and whose uses set none no longer shows an empty **Prop values** heading, and on a narrow window the button that shows the filters reads **Where it’s used**. On the Composition tab, boxes show component names in full up to 48 characters, where names longer than about 25 were cut short.

- [#126](https://github.com/scoutui/scout/pull/126) [`7d48cf7`](https://github.com/scoutui/scout/commit/7d48cf7246bcef0c31b64531e213ab3b8188468e) Thanks [@siggerzz](https://github.com/siggerzz)! - On a repo's page, **This scan couldn't see everything** now adds up the problems you can fix, such as **16 things to fix** above rows of 15 and 1, instead of counting how many kinds there are. The row for components passed in as a prop or argument now says it counts uses, as in **41 uses of components passed in as a prop or argument weren't counted**.

- [#144](https://github.com/scoutui/scout/pull/144) [`a876633`](https://github.com/scoutui/scout/commit/a876633fb710483c016a8a41c3ef7adcb2800c80) Thanks [@siggerzz](https://github.com/siggerzz)! - A chart's tooltip no longer draws its scrollbar over the values when its list scrolls, on a Mac or a phone where scrollbars show only while scrolling. A tooltip whose rows all fit no longer scrolls by a few pixels or dims its last row.

## 0.3.0

### Minor Changes

- [#80](https://github.com/scoutui/scout/pull/80) [`6d68031`](https://github.com/scoutui/scout/commit/6d68031582347f122dfd805e1e3b2ffab1efce18) Thanks [@siggerzz](https://github.com/siggerzz)! - Charts over time offer a date range (3 months, 6 months, 1 year or All) once their scans span more than 3 months. The range you pick stays in the chart's link, and a saved chart opens at the range picked in the builder when it was saved. Clicking a name in a Trend chart's legend shows only that line. A Trend chart with six or more lines now shows them all on one chart, with a sortable table of each line's latest value in place of the separate small charts.

- [#102](https://github.com/scoutui/scout/pull/102) [`d4b78e4`](https://github.com/scoutui/scout/commit/d4b78e4d8564ba87bbe0563d0f3bbf44e600aa5d) Thanks [@siggerzz](https://github.com/siggerzz)! - A saved chart's **⋯** menu has a new **Export** submenu: **Download PNG** and **Copy image** for a slide or a document, and **Download CSV** and **Copy table** for a spreadsheet. The image is always light, and shows the chart's name, the repos and period it covers, and each series with its latest value. Exports cover the period picked above the chart. Migration and retirement charts list the same items in their **⋯** menu, and everyone who can open a chart can export it.

- [#78](https://github.com/scoutui/scout/pull/78) [`6e621b8`](https://github.com/scoutui/scout/commit/6e621b81d25390a1cf6d57c761616bb1fe31bb9c) Thanks [@siggerzz](https://github.com/siggerzz)! - Charts now belong to the person who made them. Only they or an Admin can change or delete a chart, and its page shows who created it.

  A new chart is private: only its creator and Admins can open it, and it's listed under **Private** on the charts page. **Share with everyone** in the chart's **⋯** menu lists it under **Shared charts** for everyone; **Make private** takes it back. The same menu has **Duplicate**, which opens a copy in the chart builder to save as your own. Admins see everyone else's private charts under **Other people's charts**.

  Charts saved before this release are shared with everyone, so the charts page lists the same charts as before.

- [#110](https://github.com/scoutui/scout/pull/110) [`779a800`](https://github.com/scoutui/scout/commit/779a800b7015502c04c7a6452eec68b203a5a8a8) Thanks [@siggerzz](https://github.com/siggerzz)! - The chart builder has a **Visibility** choice, **Private** or **Shared**, so you can share a chart as you create it. A new chart and a copy start as **Private**; editing a chart shows who can see it now and lets its creator or an Admin change it. A saved chart's page now always says **Private** or **Shared** under its name.

- [#73](https://github.com/scoutui/scout/pull/73) [`034fe05`](https://github.com/scoutui/scout/commit/034fe054e18af326428cde72a67698b1946f6045) Thanks [@siggerzz](https://github.com/siggerzz)! - Migration and retirement rows now say whether the work moved:

  - Each row shows how many uses of the old component are left, such as **24 left**, and how that number changed, such as **6 fewer** in green or **2 more** in red. Deleting uses of the replacement no longer reads as a step back.
  - On the **charts** page the change covers the last 30 days, comparing each repo with itself, so a repo scanned for the first time is not counted as a change. The row says when one joined, as in **3 fewer · 1 repo added**. A repo's **Adoption** tab shows the change since its previous scan.
  - Records that name the same replacement, such as one for each part of a compound component, are one migration with one row and one chart. Links to either record's chart open it.
  - A migration or retirement's chart page shows the row's numbers above the chart.

  Charts over time also start each line at the first scan of a repo that uses it instead of rising from 0, and a small ring marks where another repo joins a line, with the repo named in the tooltip. For a few minutes after upgrading, while the dashboard works out the stored figures again, these pages read **Preparing scan data**.

- [#63](https://github.com/scoutui/scout/pull/63) [`c12db47`](https://github.com/scoutui/scout/commit/c12db478a75de725779f4ab945ad55a9960e3ab8) Thanks [@siggerzz](https://github.com/siggerzz)! - A component's **Composition** tab is now one diagram you can explore, in place of the two lists and the render tree:

  - One line above it says how many components render the component, directly and in total, and how many it renders.
  - What renders the component is on its left, and what it renders is on its right, with a column for each number of steps away.
  - **+N more** opens a list inside the diagram that you can filter.
  - A search box above the diagram finds any component that renders it or that it renders, however far away, and picking one selects it.
  - Clicking a box selects it and shows the components one step further out. A bar above the diagram writes its route out as a sentence, such as "ProductGrid renders ProductCard 5 times.", with a link to open that component. Links that open the tab with a route drawn still work.
  - On a phone the tab opens on the list of components, with the diagram as a second view.
  - The zoom buttons are gone. Scroll or pinch to zoom.

- [#62](https://github.com/scoutui/scout/pull/62) [`1078322`](https://github.com/scoutui/scout/commit/1078322615b83dbb6858fa061462bb7cf33c12c1) Thanks [@siggerzz](https://github.com/siggerzz)! - Adds roles. Viewers can look around; Editors can also upload scans and change charts, governance and tags; Admins can also set people's roles on Settings → People, where they can remove someone too. Everyone who has already signed in becomes an Editor; people who sign in for the first time are Viewers.

  Before upgrading, set `SCOUTUI_ADMINS` (chart `auth.admins`) to your admins' email addresses, or `SCOUTUI_ADMIN_GROUP` (chart `auth.adminGroup`) to a group in your sign-in provider. The dashboard won't start without one of them. An email counts only when your sign-in provider marks it verified. Named admins become Admins at their next browser sign-in, so after upgrading, have them sign out and sign in again: until one of them does, nobody is an Admin.

- [#97](https://github.com/scoutui/scout/pull/97) [`9fca488`](https://github.com/scoutui/scout/commit/9fca4882850c852bf421f52716f46d33d3ca2d90) Thanks [@siggerzz](https://github.com/siggerzz)! - A migration counts only the replacement its record names. Before, when no repo used a replacement component yet, the migration counted every component of the replacement's package instead and read as partly migrated; now it reads **0% migrated** and names the component, such as `Table · tdesign-vue-next`, until a repo uses it.

- [#68](https://github.com/scoutui/scout/pull/68) [`b9a9e40`](https://github.com/scoutui/scout/commit/b9a9e40f8da57739ac255511b080497545c86ef9) Thanks [@siggerzz](https://github.com/siggerzz)! - Removes `SCOUTUI_REQUIRED_GROUP` (chart `auth.requiredGroup`), the group people had to be in to sign in. To limit who can sign in, assign people to the dashboard's application in your sign-in provider, or set `OIDC_ALLOWED_DOMAINS` (chart `auth.oidc.allowedDomains`). People who sign in for the first time are Viewers until an Admin gives them another role on Settings → People.

- [#75](https://github.com/scoutui/scout/pull/75) [`283d7b6`](https://github.com/scoutui/scout/commit/283d7b6b2aeb00da78d200773bc3205ad6c6ab96) Thanks [@siggerzz](https://github.com/siggerzz)! - Admins can now remove a scan, such as a test run or a scan of the wrong branch, from a repo's **Scan history**, and delete a repo from its page. Charts leave out what was removed, and **History** on the **Settings** page records who removed or deleted what. A deleted repo comes back the next time a scan of it is uploaded.

- [#66](https://github.com/scoutui/scout/pull/66) [`2db8119`](https://github.com/scoutui/scout/commit/2db81199abee67562eff5010ccc454ff84ae602a) Thanks [@siggerzz](https://github.com/siggerzz)! - In a monorepo, the dashboard now shows which package each use sits in:

  - The Components table's **Used in** filter shows only the components used in one package, with that package's uses and files. Its link keeps the package in `used-in=`; after a package is renamed, a saved link matches nothing until you pick the new name. Opening a component while a package is picked keeps it picked on the component's Usage tab.
  - A component's Usage tab lists its uses by package when they sit in more than one.

  Scans uploaded by older CLI versions show none of these. A component's page now also names its package after **From**, as in **From** `@acme/ui`. For a few minutes after upgrading, while the dashboard prepares every stored scan again, pages read **Preparing scan data**.

- [#74](https://github.com/scoutui/scout/pull/74) [`8900f2b`](https://github.com/scoutui/scout/commit/8900f2b8f3027b563a84cc66477e55a4850f9685) Thanks [@siggerzz](https://github.com/siggerzz)! - Tags take one of five colours: teal, violet, blue, berry and orchid. Every pair stays easy to tell apart, including for colour-blind readers, in light and dark mode.

  - Teal, violet and blue tags keep their colour, though violet and blue are now deeper.
  - Grey tags, and tags with a colour from outside the set, change to a colour no other tag uses, or to the one fewest tags use.
  - Chart lines without a tag's colour, such as packages and components, take the same five, so a chart repeats a colour only from its sixth line.
  - In dark mode, Local's ring on the **Composition** tab and the dots for older versions are easier to see.

- [#59](https://github.com/scoutui/scout/pull/59) [`4b825f6`](https://github.com/scoutui/scout/commit/4b825f6141b60e4da57ff3c6502cdf3803db9fe8) Thanks [@siggerzz](https://github.com/siggerzz)! - The dashboard now uses one word for each thing, the same on every page:

  - **Uses.** Each place a component is used is a **use**. The **Occurrences** columns are now **Uses**, the Usage tab counts uses instead of calls, the Composition tab's tooltips count uses instead of call sites, the governance table shows **Uses left**, and the charts' **Count** toggle is now **Uses**.
  - **Type.** On a repo page, the **Framework** filter is now **Type**, and its pill reads `type`. Its **Tag** value is now **Undefined element**: a web component that nothing in the scan defines. **Tag** now means only your library tags.
  - **Replaced.** On Governance, the record type **Superseded** is now **Replaced**, rows read **Replaced by**, and the warning reads **Replacement deprecated**. Migrations and retirements read **in progress** instead of **active**, and a retirement counts the uses **left** instead of **remaining**.
  - **External and Local.** The **Origin** filter says what each value means: **From outside this repo** or **Defined in this repo**. A component's **External** or **Local** badge says the same on hover, and badges are capitalised.
  - **Smaller changes.** Commit dates are under **Committed** instead of **Updated**, a package's components count **Repos** instead of **Consumers**, the repo page's changed view counts **changes** instead of **moved**, and the change since the previous scan reads `±0 since previous scan` or `up from 34.8% previously`.

  Four keys in links and queries change with it, and the old ones no longer work:

  - The repo page's uses filter: `?occurrences=gte:10` is now `?uses=gte:10`. A saved link with `occurrences=` opens the page without that filter.
  - The repo page's type filter: `?kind=tag` is now `?kind=undefined-element`. A saved link with `kind=tag` opens the page without that filter.
  - The Usage tab's sort: `sort=calls~asc` is now `sort=uses~asc`. A saved link with `calls~` opens the tab in its default order.
  - The `q` query on `/api/repos/<repo>/components`: `occurrences:>10` is now `uses:>10`, and `kind:tag` is now `kind:undefined-element`. A query with the old ones matches no components.

- [#108](https://github.com/scoutui/scout/pull/108) [`1a9254e`](https://github.com/scoutui/scout/commit/1a9254ee87a435e2a57b2d5fb74f30ea5f747e8f) Thanks [@siggerzz](https://github.com/siggerzz)! - A repo's page now says when its scan couldn't see everything, such as uses of components that aren't imported or web components that no package defines, and what to change for each. For a few minutes after upgrading, while the dashboard prepares every stored scan again, pages read **Preparing scan data**.

- [#50](https://github.com/scoutui/scout/pull/50) [`cbe9174`](https://github.com/scoutui/scout/commit/cbe91740c55b7e46394f00dfd6be804051312986) Thanks [@siggerzz](https://github.com/siggerzz)! - Lifecycle records now cover packages written in the same monorepo as the apps that use them. The record pickers list these packages after the installed ones, and their components once you search in one. Typing a component name lists the packages that have it after the results. A record on such a package marks its components deprecated in that monorepo too, back to the first scan, with no rescan. After upgrading, the governance page reads Preparing scan data until the dashboard has recalculated, and monorepo components show as deprecated once each repo's scans have been rebuilt.

### Patch Changes

- [#68](https://github.com/scoutui/scout/pull/68) [`b9a9e40`](https://github.com/scoutui/scout/commit/b9a9e40f8da57739ac255511b080497545c86ef9) Thanks [@siggerzz](https://github.com/siggerzz)! - The allowed email domains rule (`OIDC_ALLOWED_DOMAINS`, chart `auth.oidc.allowedDomains`) now counts your sign-in provider's verified mark only when the provider's email is the one the dashboard has on record for that person, ignoring letter case. Admin emails already worked this way.

- [#109](https://github.com/scoutui/scout/pull/109) [`759cd6c`](https://github.com/scoutui/scout/commit/759cd6caf32a63d903f5fbdefd1fcbceb710df08) Thanks [@siggerzz](https://github.com/siggerzz)! - A repo's **Adoption** tab and a table chart of one repo now show the change over the last 30 days, as the **charts** page does, instead of the change since the previous scan.

- [#70](https://github.com/scoutui/scout/pull/70) [`536d36a`](https://github.com/scoutui/scout/commit/536d36a77c77beeaa103a5f2c89012c03b247eb6) Thanks [@siggerzz](https://github.com/siggerzz)! - Text fields, menus and checkboxes have a clearer border, the top bar is solid, the labels on red buttons are easier to read, warnings stay readable on a selected Governance record, and the chart builder's example chart follows dark mode.

- [#72](https://github.com/scoutui/scout/pull/72) [`ca846d4`](https://github.com/scoutui/scout/commit/ca846d429716419b29135db3f78874beef772ed5) Thanks [@siggerzz](https://github.com/siggerzz)! - On the **Composition** tab:

  - The selected box now shows a focus ring when it has keyboard focus.
  - **Find**'s results close when you tab away.
  - In **Find**, the result the arrow keys are on is outlined and scrolls into view.
  - Clearing a route keeps keyboard focus on the diagram instead of losing it.
  - Long names show in full when you hover them.
  - File paths in lists and **Find** are easier to read.
  - On a phone, tapping a search box no longer zooms the page.
  - A filter with no results says what you searched for.
  - Box and button animations stop when your system asks for reduced motion.

  On **Governance**, the record picker outlines the result the arrow keys are on.

- [#67](https://github.com/scoutui/scout/pull/67) [`2545036`](https://github.com/scoutui/scout/commit/2545036f08b74f5fae8650dc2ebcf8bf544a31c6) Thanks [@siggerzz](https://github.com/siggerzz)! - On the **Composition** tab, a list opened from **+N more** is no longer greyed out while a route is selected, and lists open in neighbouring columns no longer overlap: the next column moves out to make room. Boxes off a selected route now show their names in grey instead of fading, so they stay readable. A list opened while a route is selected is shown in full, and tabbing through a list keeps it in view.

- [#49](https://github.com/scoutui/scout/pull/49) [`24fb33c`](https://github.com/scoutui/scout/commit/24fb33c3ad2c381cd2146dca3619eb6aa23ad186) Thanks [@siggerzz](https://github.com/siggerzz)! - A long "defined at" path now wraps, so a component's page fits a phone screen.

- [#69](https://github.com/scoutui/scout/pull/69) [`cb445f3`](https://github.com/scoutui/scout/commit/cb445f3f0bf1ae4b4b9b9030754cd4f02ef046b9) Thanks [@siggerzz](https://github.com/siggerzz)! - Clearer wording across the dashboard:

  - The commands shown on an empty Repos or Packages page start with `scout init`.
  - Error pages say what couldn't load, such as "Couldn't load charts.", and to try again or reload the page.
  - The Repos table's **Δ components** column is now **Changes**.
  - Lines that explained how numbers are counted are gone from Governance, trend charts, the chart builder and the older-scan banner.
  - Pages that need another role say to ask an Admin, including Settings and role changes. Settings says what each role can see.
  - Clearer empty states on package pages and charts, and no hover text on the Charts list's small previews.

- [#96](https://github.com/scoutui/scout/pull/96) [`7024e52`](https://github.com/scoutui/scout/commit/7024e52f4a89727c3a66cccb218de93c80f81308) Thanks [@siggerzz](https://github.com/siggerzz)! - A web component your repo registers in two places now counts as Local, as one registered once does, instead of External. After the upgrade, the dashboard rebuilds its stored scans in the background to apply it to earlier scans.

- [#100](https://github.com/scoutui/scout/pull/100) [`394ab44`](https://github.com/scoutui/scout/commit/394ab4457ebc4239f04d1d17007c145c178f4a4c) Thanks [@siggerzz](https://github.com/siggerzz)! - A scan whose repository address has an unusually long run of slashes no longer slows the dashboard.

- [#64](https://github.com/scoutui/scout/pull/64) [`a05f7c2`](https://github.com/scoutui/scout/commit/a05f7c26d06062ef1fb6feed6fd9afe570273b3b) Thanks [@siggerzz](https://github.com/siggerzz)! - A component with no package shows a dash under its name, as the components table does, in place of `<no package>`. A search box over a single repo, package or component says so in the singular, such as `Search 1 repo…` or `Search 1 component by name…`.

- [#81](https://github.com/scoutui/scout/pull/81) [`7c2086e`](https://github.com/scoutui/scout/commit/7c2086ebfdaf4a2d84197ac47fec191e0284c260) Thanks [@siggerzz](https://github.com/siggerzz)! - Keyboard focus looks the same on every control: a solid 2px line around it, in the text colour. It shows only when you move with the keyboard; a text field also shows it, on its own edge, when you click into it. A row in the Packages tables is now one Tab stop instead of one per column, and a chart shows focus when you tab to it.

- [#86](https://github.com/scoutui/scout/pull/86) [`44ffa7f`](https://github.com/scoutui/scout/commit/44ffa7f70b437f8399365a154791e2f18df54025) Thanks [@siggerzz](https://github.com/siggerzz)! - The **Deprecated** column on the Packages page and the **deprecated components in use** line on a package page count each deprecated component once, as the package's **deprecated** chip does. Before, a component used in three repos counted three times. Components that share a name, such as `Button` from `@acme/ui` and from `@acme/ui/button`, show their entry point under the name on a package page's **Components** table and beside the package in the chart picker, as a repo's **Components** tab already does.

- [#105](https://github.com/scoutui/scout/pull/105) [`3e23173`](https://github.com/scoutui/scout/commit/3e23173e9103d69c0aabe75ec49e030f1b159a2b) Thanks [@siggerzz](https://github.com/siggerzz)! - A chart's **Share** metric is now called **% of uses**, so the switch reads **Uses | % of uses** and no longer looks like a button that shares the chart. Its table column and the exported CSV and copied table use the same name.

- [#89](https://github.com/scoutui/scout/pull/89) [`a89e192`](https://github.com/scoutui/scout/commit/a89e192789f2c1a77173c56e412be30878211b99) Thanks [@siggerzz](https://github.com/siggerzz)! - A release now counts as newer than its prereleases. Before, `5.0.0-beta.1` took the colour in a version bar as the highest version and `5.0.0` showed as older; the **Version** column on a repo's **Components** tab sorts the same way.

- [#52](https://github.com/scoutui/scout/pull/52) [`b4d0984`](https://github.com/scoutui/scout/commit/b4d09845c957927843aec4e9c7024c9caf9ce88b) Thanks [@siggerzz](https://github.com/siggerzz)! - In the lifecycle record form, **Package or component** and **Superseded by** now show a package only while you search in it or once you've picked it. After you create a record, both start blank for the next one. Selecting a package to search in it and then clicking away also leaves the field blank, instead of keeping the package as a chip that looked like a pick. Before, Create could refuse with "Choose what supersedes it." while a package still showed in the field.

- [#57](https://github.com/scoutui/scout/pull/57) [`b31629d`](https://github.com/scoutui/scout/commit/b31629d5fd3e65a6a2d8ded8cb9c7dc1fb34b475) Thanks [@siggerzz](https://github.com/siggerzz)! - The dashboard now tells the CLI which scan formats it reads when the CLI checks a scan before uploading it, so the CLI can tell people not to update to a version whose scans the dashboard can't read yet.

- [#82](https://github.com/scoutui/scout/pull/82) [`82423f4`](https://github.com/scoutui/scout/commit/82423f48fb35182f4dcd6103783bfbd0fee6c87a) Thanks [@siggerzz](https://github.com/siggerzz)! - When the database refuses the connection, the web server and the worker log why they couldn't start, such as `[worker] couldn't start: connect ECONNREFUSED 127.0.0.1:5432`. Before, a database at `localhost` left the reason empty.

- [#106](https://github.com/scoutui/scout/pull/106) [`5143e39`](https://github.com/scoutui/scout/commit/5143e39630414731b840d15f666f17ca04ca4b8e) Thanks [@siggerzz](https://github.com/siggerzz)! - A table chart's **Change** column no longer reads 0 just because another repo was scanned last. For a chart of all repos it now shows the change over the last 30 days, each repo compared with itself, as the migration and retirement rows do; for a chart of one repo it is still the change since that repo's previous scan. A repo's first scan no longer reads **repo added**, and a series with nothing to compare yet reads **—**.

- [#71](https://github.com/scoutui/scout/pull/71) [`8789cfb`](https://github.com/scoutui/scout/commit/8789cfbdd9569167748829311d6b639e402527a6) Thanks [@siggerzz](https://github.com/siggerzz)! - On a phone, tapping into a search box, the **Repos** menu in the chart builder or a role menu on **People** no longer zooms the page. Small text is easier to read: hints, counts and details that were 11px are now 12px, and chart axis labels are 11px. On a phone, a chart's title is smaller and breaks a scoped package name after its scope, and the names in a migration or retirement row wrap instead of being cut off. The separators in a repo's details line no longer start or end a line when it wraps.

- [#99](https://github.com/scoutui/scout/pull/99) [`e41168c`](https://github.com/scoutui/scout/commit/e41168c0094c073f3b3cb1098fa029b7bc694f3a) Thanks [@siggerzz](https://github.com/siggerzz)! - After you save or delete a lifecycle record, tag or chart, or a new scan arrives, the **governance** page, the **charts** page, a migration's chart and a repo's **Adoption** tab show **Preparing scan data** above their numbers until the new ones are worked out, then update by themselves. Before, they kept the old numbers with no sign they were out of date until you reloaded. A deleted record's chart now says the page isn't found.

- [#90](https://github.com/scoutui/scout/pull/90) [`6667e6c`](https://github.com/scoutui/scout/commit/6667e6c6ee47cacf43904092a20204fee1c0960d) Thanks [@siggerzz](https://github.com/siggerzz)! - The Usage tab lists a prop under **Events** only when the scan counted it as an event. A prop such as `onLabel="On"` from a newer CLI now shows its values with the other props, and can be a value column.

- [#85](https://github.com/scoutui/scout/pull/85) [`9fb9982`](https://github.com/scoutui/scout/commit/9fb9982b2ab8edfac38e74e18984174d29baab70) Thanks [@siggerzz](https://github.com/siggerzz)! - A web component that more than one package or file defines now names each of them on its page, such as `From @acme/ui or @other/ui`, instead of showing a dash.

## 0.2.0

### Minor Changes

- [#47](https://github.com/scoutui/scout/pull/47) [`bde4a34`](https://github.com/scoutui/scout/commit/bde4a3490ea55d924e7874a5a2f302780959f5e6) Thanks [@siggerzz](https://github.com/siggerzz)! - **Only deprecated components** replaces **deprecated only** in the chart builder. It's in the options of a tag or package series, and only when some, but not all, of the series' components are deprecated. It says how many are. A series with it on reads **deprecated only** on every chart type and in its tooltip.

  Also:

  - A chart can have a **Description**, shown under its name on its page.
  - The chart builder has **Cancel**, and says the chart needs a name before you press **Save chart**.
  - **Metric** shows **Share** while **Stacked** is picked, instead of disappearing.
  - With one repo picked, the **Tags** tab lists only the libraries that repo uses.
  - The note that series share components shows only when they can.

- [#33](https://github.com/scoutui/scout/pull/33) [`334c184`](https://github.com/scoutui/scout/commit/334c184564259a3408cc1eb1fd3af36ddc190fe8) Thanks [@siggerzz](https://github.com/siggerzz)! - CLI sign-ins now end after 30 days without use or 90 days after signing in, so sign-ins already older than 90 days stop working on upgrade, and a back-channel logout from the identity provider ends them too.

- [#44](https://github.com/scoutui/scout/pull/44) [`d165a0b`](https://github.com/scoutui/scout/commit/d165a0b021c8b9d6fdc9a2716c80b6b7eac06162) Thanks [@siggerzz](https://github.com/siggerzz)! - The governance page now lists every record in one table, grouped by the package it comes from. Occurrences left shows how much of each record's package or component is still used in each repo's latest scan and links to its trend, and a record's name links to its component or package page. Packages with nothing left fold behind Show N complete, and following a link to a record marks its row. Edit opens the form in place of the row, with Delete inside it and a line saying who added and last changed the record. Tags are a table showing each tag's colour, its packages (long lists fold behind +N more) and how many scanned packages it matches, and the tag form previews its matches as you type. For a few minutes after upgrading, while the dashboard rebuilds its stored results, counts on the governance page read No data, and the charts page's migration and retirement rows and each repo's Adoption tab show Preparing scan data.

- [#45](https://github.com/scoutui/scout/pull/45) [`5855dc5`](https://github.com/scoutui/scout/commit/5855dc50274f1934a6f23b4064963818f572dafe) Thanks [@siggerzz](https://github.com/siggerzz)! - In the governance form, Package or component and Superseded by are now search boxes that name each component's package. Pick a package to search only in it or to record all of it, and Create keeps the form open so you can add one record after another. For a few minutes after upgrading, the governance page reads Preparing scan data.

- [#32](https://github.com/scoutui/scout/pull/32) [`390833f`](https://github.com/scoutui/scout/commit/390833f63d7bacfafb428d6c024e0c0fa0ed8feb) Thanks [@siggerzz](https://github.com/siggerzz)! - Filtered pages keep each filter in its own readable URL parameter, such as `/repos/acme-web?package=@acme/ui&deprecated=true&occurrences=gte:10`, and `q` is only ever the search text. Links shared in the old `?q=` form open the page without their filters.

- [#35](https://github.com/scoutui/scout/pull/35) [`787c4f9`](https://github.com/scoutui/scout/commit/787c4f9b174dc925d8fb16d141d4ba9fff0ac0e8) Thanks [@siggerzz](https://github.com/siggerzz)! - A repo's Scan history page shows who uploaded each scan in a new **Scanned by** column: the person's name, or their email if their account has no name, and **—** for a scan uploaded with a CI upload token. Column headers are now in capitals on every table; sortable ones used to show in normal case.

### Patch Changes

- [`e808e58`](https://github.com/scoutui/scout/commit/e808e588f2675c7019f6e1d569e41fde4a42eba1) Thanks [@siggerzz](https://github.com/siggerzz)! - The dashboard's JSON API names a scan's commit date `committedAt` instead of `scannedAt`: in `/api/repos`, `/api/repos/{repoId}` (and its `diff.baselineCommittedAt`), `/api/repos/{repoId}/scans` and the `cells` of `/api/packages/{packageName}`.

- [`e808e58`](https://github.com/scoutui/scout/commit/e808e588f2675c7019f6e1d569e41fde4a42eba1) Thanks [@siggerzz](https://github.com/siggerzz)! - The dashboard now treats the SSH and HTTPS remotes of one Bitbucket Data Center or Azure DevOps repository as the same repository, so a teammate who cloned the other way can upload. A Bitbucket Data Center repository cloned over HTTPS links to its repository page.

- [#37](https://github.com/scoutui/scout/pull/37) [`a5ed1bb`](https://github.com/scoutui/scout/commit/a5ed1bb54d621e18cc1be4eeaa8fa53d2a6a82d8) Thanks [@siggerzz](https://github.com/siggerzz)! - Charts now pick each line's colour, and every line follows dark mode. A tag keeps its colour unless a deprecated, successor or Local line, or a tag earlier on the chart, already has it or one like it. Other lines take the next chart colour that looks unlike those already drawn, and once those run out, neighbouring bands still differ. Lines no longer dash: their colour, end label and legend entry tell them apart.

- [`e808e58`](https://github.com/scoutui/scout/commit/e808e588f2675c7019f6e1d569e41fde4a42eba1) Thanks [@siggerzz](https://github.com/siggerzz)! - When the dashboard refuses a CLI that's too old, or a rescan from an older CLI, the message now names the CLI version to use and an `npx` command that runs it. A sign-in refused because of the CLI's version now starts "Couldn't sign in" instead of "Couldn't upload the scan".

- [`e808e58`](https://github.com/scoutui/scout/commit/e808e588f2675c7019f6e1d569e41fde4a42eba1) Thanks [@siggerzz](https://github.com/siggerzz)! - The Scans page now shows when each commit was made and when its scan reached the dashboard, and the banner on an older scan shows both. The **Last scan** columns are now called **Updated**: they show the date of the repo's latest commit, as before. A commit dated in the future no longer stays a repo's latest scan until that date passes: the dashboard places it by when its scan arrived.

- [#4](https://github.com/scoutui/scout/pull/4) [`43e0078`](https://github.com/scoutui/scout/commit/43e0078bdfa33659e325cebb9ac4840e9b25952b) Thanks [@siggerzz](https://github.com/siggerzz)! - Scrollbars and native controls, such as the chart builder's repo list, now match the dashboard's theme, including when you pick a theme different from your system's. Every scrolling area uses the same quiet scrollbar, so dark mode no longer shows white scrollbar tracks.

- [#6](https://github.com/scoutui/scout/pull/6) [`9149a9f`](https://github.com/scoutui/scout/commit/9149a9f1215566eaa3cfb989e969fa06ca5d5dbd) Thanks [@siggerzz](https://github.com/siggerzz)! - The **deprecated** chip on a repo's Components tab and the Packages page now agrees with the warning line above the table: with other filters on it reads, for example, **deprecated 11 of 12**. When the filters leave nothing to show, the **deprecated** and **since previous scan** chips stay in place, dimmed, instead of disappearing and moving the Filter button. A filter pill's remove button now tells screen readers which filter it removes, and the Packages count reads **162 packages**.

- [#39](https://github.com/scoutui/scout/pull/39) [`d8e76a4`](https://github.com/scoutui/scout/commit/d8e76a4cbe3d311af5070d8c6079b73120aaa5ff) Thanks [@siggerzz](https://github.com/siggerzz)! - Every chart type now marks a deprecated series with the warning triangle next to its name, as the trend chart's legend already did: the share bar above a share-over-time chart, the table, the bar chart and the chart builder's series list. Screen readers hear "deprecated" with the name, so colour is no longer the only sign.

- [#42](https://github.com/scoutui/scout/pull/42) [`b078916`](https://github.com/scoutui/scout/commit/b078916f64d2c988d0722fc1529bc65f859860e5) Thanks [@siggerzz](https://github.com/siggerzz)! - Charts over time no longer pass off a repo's first scan as a change. A chart across several repos says in its tooltip how many of them each point covers, for example **3 of 4 repos**. When the latest change comes from a repo's first scan, a table chart's **Change** column and the migration and retirement rows read **repo added** instead of a change that only reflects the new repo. Every total stays as it was. Right after the upgrade, the migration and retirement rows show **Preparing scan data** until the dashboard has rebuilt them.

- [`e808e58`](https://github.com/scoutui/scout/commit/e808e588f2675c7019f6e1d569e41fde4a42eba1) Thanks [@siggerzz](https://github.com/siggerzz)! - Pages with no scans yet show `scout scan` as the command to run, since the CLI now uploads by default.

  - The repo page says what to check when a scan finds no components.

- [`e808e58`](https://github.com/scoutui/scout/commit/e808e588f2675c7019f6e1d569e41fde4a42eba1) Thanks [@siggerzz](https://github.com/siggerzz)! - Times less than a minute old read "just now" everywhere, instead of "0m ago" between 45 and 59 seconds. A scan diff against a scan from the same minute says "same time" instead of "0m earlier".

- [`e808e58`](https://github.com/scoutui/scout/commit/e808e588f2675c7019f6e1d569e41fde4a42eba1) Thanks [@siggerzz](https://github.com/siggerzz)! - A scan that fails or is still being prepared no longer blocks pages for other repos. Each page shows a repo's newest ready scan and says when a newer one isn't ready. A repo with no ready scan is left out of the pages that cover every repo and named above them. Charts leave out scans that couldn't be prepared instead of waiting for them. Pages still wait while the dashboard rebuilds its stored scans after an upgrade.

- [#40](https://github.com/scoutui/scout/pull/40) [`b61a3dd`](https://github.com/scoutui/scout/commit/b61a3dd2e5c93a663c07ceca3198cdbc9fe52843) Thanks [@siggerzz](https://github.com/siggerzz)! - On a repo page showing an older scan, a component that the latest scan doesn't have no longer links to a page that says it can't be found. Its row has no link and reads **not in the latest scan**.

- [`e808e58`](https://github.com/scoutui/scout/commit/e808e588f2675c7019f6e1d569e41fde4a42eba1) Thanks [@siggerzz](https://github.com/siggerzz)! - The Packages page's filter now works like the filter on a repo's page:

  - Its counts, the deprecated count included, follow the other filters.
  - Tags and version states that no package matches are hidden, and Versions leaves the menu when only one state is left.
  - With no library tags, the Tag list links to Governance.
  - Tag colours keep their dark-mode shade.
  - A long search no longer runs under the clear button.
  - Screen readers hear which options are selected.
  - The search box no longer stretches across wide screens, and phones show the package count on its own line.

- [`e808e58`](https://github.com/scoutui/scout/commit/e808e588f2675c7019f6e1d569e41fde4a42eba1) Thanks [@siggerzz](https://github.com/siggerzz)! - Dashboard messages and labels read in plain words: the governance form's search box, hints, errors and conflict messages, the Charts page's empty states, the device sign-in page, the page-not-found message and the composition canvas's "more" labels. The dot between items in a component's cross-repo header is now visible.

- [`e808e58`](https://github.com/scoutui/scout/commit/e808e588f2675c7019f6e1d569e41fde4a42eba1) Thanks [@siggerzz](https://github.com/siggerzz)! - The dashboard records which CLI made each scan. `scout scan --rescan` can now replace a scan made by the previous CLI whatever its version, and the dashboard refuses an upload from the previous CLI with a note to install `@scoutui/cli` and scan again.

- [`e808e58`](https://github.com/scoutui/scout/commit/e808e588f2675c7019f6e1d569e41fde4a42eba1) Thanks [@siggerzz](https://github.com/siggerzz)! - The dashboard now refuses a scan whose repository name it already has from a different git remote, and the message names that remote. A rescan from a release CLI is no longer refused because the commit was scanned with that version's prerelease. Repositories whose SSH remote is an `ssh://` URL or uses a user other than `git` now show their remote and link to their commits.

- [`e808e58`](https://github.com/scoutui/scout/commit/e808e588f2675c7019f6e1d569e41fde4a42eba1) Thanks [@siggerzz](https://github.com/siggerzz)! - Pages waiting for scan data now keep their heading, load on their own when the data is ready, and name the repo and commit to fix instead of scan ids.

- [#38](https://github.com/scoutui/scout/pull/38) [`5daa39b`](https://github.com/scoutui/scout/commit/5daa39b0390dadc582cacc4463d64213e1e66b0d) Thanks [@siggerzz](https://github.com/siggerzz)! - The Scan history page shows each scan ID in its short form, as the scan switcher does. Hover over it to see the full ID.

- [`e808e58`](https://github.com/scoutui/scout/commit/e808e588f2675c7019f6e1d569e41fde4a42eba1) Thanks [@siggerzz](https://github.com/siggerzz)! - A repo's Scan history page marks each scan that couldn't be prepared or can't be read, so you can find older scans to retry or scan again.

- [#12](https://github.com/scoutui/scout/pull/12) [`d6323da`](https://github.com/scoutui/scout/commit/d6323dad8c9d5683a85b1adfdcf6f5af1eb5292c) Thanks [@siggerzz](https://github.com/siggerzz)! - The name "Scout" on the sign-in pages is now set in Geologica, like the header.

- [#36](https://github.com/scoutui/scout/pull/36) [`4cf7ada`](https://github.com/scoutui/scout/commit/4cf7ada24caaff8bd57203faf6cf9bcffd57b4a5) Thanks [@siggerzz](https://github.com/siggerzz)! - Charts draw Local in a lighter grey, so a colour-blind reader can tell it apart from a teal line, and teal is a little brighter in light mode so it stands apart from blue. Dark mode is unchanged.

- [`e808e58`](https://github.com/scoutui/scout/commit/e808e588f2675c7019f6e1d569e41fde4a42eba1) Thanks [@siggerzz](https://github.com/siggerzz)! - Every page now sends a Content-Security-Policy, so browsers only run scripts the dashboard sent.

  Behind more than one proxy, such as a CDN in front of the ingress, set `SCOUTUI_TRUSTED_PROXY_HOPS` to the number of proxies that add an address to `X-Forwarded-For`, so rate limits apply to each client instead of everyone at once. It defaults to 1, and the deploy guide shows how to check it.

- [`e808e58`](https://github.com/scoutui/scout/commit/e808e588f2675c7019f6e1d569e41fde4a42eba1) Thanks [@siggerzz](https://github.com/siggerzz)! - Updates Next.js to 15.5.24, which fixes a critical remote code execution flaw in the image optimizer that could be reached without signing in, request forgery through rewrites and Server Actions, and a Server Actions denial of service. The dashboard image also moves to Auth.js core 0.41.3, which fixes a crash on malformed `Authorization` headers.

- [`e808e58`](https://github.com/scoutui/scout/commit/e808e588f2675c7019f6e1d569e41fde4a42eba1) Thanks [@siggerzz](https://github.com/siggerzz)! - When the dashboard can't take a scan you upload, the CLI now says what went wrong and what to do, such as "Couldn't upload the scan: it arrived damaged. Try again.", instead of a short note like "Scan processing failed".

- [`e808e58`](https://github.com/scoutui/scout/commit/e808e588f2675c7019f6e1d569e41fde4a42eba1) Thanks [@siggerzz](https://github.com/siggerzz)! - When `SCOUTUI_UPLOAD_SLOT_WAIT_MS` plus `SCOUTUI_UPLOAD_RECEIVE_TIMEOUT_MS` is over 270000 ms, the web server's startup error now shows both values and their total in milliseconds, and the most they can add up to. Before, the message ran its words together and left out a unit.

- [`e808e58`](https://github.com/scoutui/scout/commit/e808e588f2675c7019f6e1d569e41fde4a42eba1) Thanks [@siggerzz](https://github.com/siggerzz)! - A component's page has a rebuilt Usage tab. Filter its calls by folder and by any prop's values, including styling props, events and attributes, each in its own section. Search, filters and sort are kept in the page URL, so a copied link opens the same view. A call made inside a component names the components that render it. **Copy list** copies the calls in view. The Events tab is now part of the Usage tab, and the props line under the component's name is gone.

- [`e808e58`](https://github.com/scoutui/scout/commit/e808e588f2675c7019f6e1d569e41fde4a42eba1) Thanks [@siggerzz](https://github.com/siggerzz)! - Tag, chart, and migration and retirement forms now refuse malformed input instead of storing it. Responses no longer name the web framework, and images you build yourself no longer pick up `.env` files from your checkout.

- [`e808e58`](https://github.com/scoutui/scout/commit/e808e588f2675c7019f6e1d569e41fde4a42eba1) Thanks [@siggerzz](https://github.com/siggerzz)! - The dashboard now declares its `ulid` dependency itself. Before, it only worked because the CLI's copy happened to be installed next to it.

- [#29](https://github.com/scoutui/scout/pull/29) [`156c6a9`](https://github.com/scoutui/scout/commit/156c6a91cb905807999f51116628977fb56e990f) Thanks [@siggerzz](https://github.com/siggerzz)! - Includes security fixes in its dependencies.

- [#30](https://github.com/scoutui/scout/pull/30) [`8d99305`](https://github.com/scoutui/scout/commit/8d99305f75f67c630c1502db86810c83207811ed) Thanks [@dependabot](https://github.com/apps/dependabot)! - The dashboard image now runs on Node 24.21.0.

- [`e808e58`](https://github.com/scoutui/scout/commit/e808e588f2675c7019f6e1d569e41fde4a42eba1) Thanks [@siggerzz](https://github.com/siggerzz)! - The dashboard image is smaller: it no longer includes the sharp image library, which the dashboard never used.

- [#5](https://github.com/scoutui/scout/pull/5) [`e2eaceb`](https://github.com/scoutui/scout/commit/e2eaceb23b14855365fb7de66223fe569c6f5e37) Thanks [@siggerzz](https://github.com/siggerzz)! - The name "Scout" in the header is now set in Geologica.

## 0.1.0

First public release. The Scout dashboard collects the scans your repos upload, so your team can see which repos use each component, where, and on which version, compare usage across repos and follow it over time. Tags group packages into libraries, and migration and retirement records follow each repo until a component is no longer used. People sign in through your OpenID Connect provider.
