---
description: "Upload a scan to the dashboard, then find the repo, read its components and their uses, tag its libraries, record a migration, and watch it on a chart."
sidebar_label: "Explore the dashboard"
---

# Explore the dashboard

In this tutorial we'll upload a scan to the dashboard and walk through it. We'll find our repo, read what it uses, and follow one component down to the line that uses it. Then we'll tag our design-system libraries and record that a new button is replacing an old one. By the end we'll have a migration chart that updates every time a new scan arrives.

## Before we start

- **The repo from [Scan your first repo](/docs/tutorials/scan-your-first-repo)**, with its dependencies and the CLI installed and its `scout.config.json` in place.
- **That repo checked out on its default branch**, up to date with a remote we can push to, and with no uncommitted changes besides what the first tutorial added.
- **A running dashboard that we can sign in to as an Editor or Admin.** [Run the dashboard locally](/docs/guides/run-the-dashboard-locally) sets one up at `http://localhost:3000` and signs us in to it in the browser.
- **A browser window at least 1280 pixels wide**, such as a laptop screen at full width. On a narrower window, the pages in steps 3 and 4 fold their columns, so they don't match what we describe.

We'll keep following the `storefront` example from that tutorial. Its scan found:

- `Button` from `@acme/ui`, used twice, and `Card` from `@acme/ui`, used once.
- `LegacyButton` from `@acme/ui-legacy`, used once. This is the old button we want to get rid of.
- Three components the repo defines itself: `ProductCard`, used once, and `App` and `Checkout`, which nothing uses.

Our own repo shows its own components and numbers. Wherever the steps open `Button` or `LegacyButton`, we open a component our repo uses instead.

## 1. Upload our scan

To upload, the CLI first signs in to the dashboard. In the root of our repo we run:

```bash
npx scout auth login --host http://localhost:3000
```

We write the full address, including `http://`. For a dashboard our team already runs, we use its address instead. The CLI prints a link and a code, and opens our browser at the link:

```
To sign in, open:
  http://localhost:3000/login/device?code=HJKM-4TQX
Code: HJKM-4TQX
Opening your browser…
```

The code we see is different. If the browser doesn't open, we open the link ourselves. The browser shows an approval page with our email under **Signed in as** and the same code under **Device code**. We check that the code matches and press **Approve**. The terminal finishes with:

```
✓ Signed in as dev@acme.test to http://localhost:3000 as an Admin.
```

Now we scan and upload. `scan` takes only a commit that's on the remote's default branch, with the repo's dependencies installed and no uncommitted changes apart from the config and the scan file. In the first tutorial we added the CLI to `package.json`, so we commit that and push it.

Then we install with `npm ci`, which doesn't change `package-lock.json`. With Yarn, we'd commit `yarn.lock` instead and install with `yarn install --immutable`. We name the host again, so the scan goes to this dashboard even if the CLI is signed in to another one. [Name the host you upload to](/docs/guides/authenticate-uploads#name-the-host-you-upload-to) explains why. We run:

```bash
git add package.json package-lock.json
git commit -m "Add the Scout CLI"
git push
npm ci
npx scout scan --host http://localhost:3000
```

It prints the same counts as before, without the list of most used components, then waits while the dashboard processes the scan. The last line gives the address of our repo's page:

```
✓ Uploaded the scan of a1c9e04: http://localhost:3000/repos/acme%2Fstorefront
```

## 2. Find our repo

We open the dashboard. It starts on the **repos** list, which reads `1 repo · 1 scan` and has one row, `acme/storefront`. That's our [repo id](/docs/reference/glossary#repo-id), from our config.

The row shows the branch and commit we scanned, with the commit's date. **Components** reads `6`, every component the scan found, including `App` and `Checkout`. **Changes** reads `first scan`, because there's no earlier scan to compare with yet.

![The repos list with its one storefront repo, reading first scan](/img/tutorial/repos-list.png)

## 3. Read the repo page

We click the `acme/storefront` row. The repo page opens on its **Components** tab. Near the top, the status line reads `First scan, nothing to compare`. After the next scan, it says what changed since this one.

The table has one row per component, sorted by **Uses**, highest first. A [use](/docs/reference/glossary#use) is one place in the code that uses a component. We see:

- `Button` first, with **Package** `@acme/ui`, **Version** `4.2.0`, and **Uses** `2`.
- `Card`, from `@acme/ui`, and `LegacyButton`, from `@acme/ui-legacy`, with `1` each.
- `ProductCard` with `1`, and `App` and `Checkout` with `0`. The repo defines these, so **Package** shows the name in our `package.json`, `storefront`, and **Version** shows `—`.

Beside the table, the details of the first row, `Button`, are open. Clicking anywhere on another row except its name shows that component's details instead.

![The storefront repo page on its Components tab, with the first scan status line, six components, and Button's details beside them](/img/tutorial/repo-page.png)

We click the **Migrations** tab. It reads `No migrations or retirements tracked yet.`, with an **Open Governance** link. We'll give it a migration in step 6. [Repos](/docs/guides/dashboard/repos#read-a-repo-page) describes the rest of this page.

## 4. Open a component and see where it's used

We go back to the **Components** tab and click `Button`'s name. The component page opens on its **Usage** tab, with `2` beside the tab's name. These are `Button`'s two uses.

The tab has a column of filters on the left and the list of files on the right:

- **Used in** has `src/` beside it, and lists two folders, `components` and `src/`, with `1` use each.
- **Prop values** lists `children`, the content between the component's tags, and `variant`. Both are set on both uses.
- The list has a row for each file, `src/App.tsx` and `ProductCard.tsx`, and the count at the top of the list reads `2 files`.

`Button` has only two uses, so both files are already open, with one line per use. `src/App.tsx` shows **Rendered by** `App` and `:8 children={…} variant="secondary"`. `ProductCard.tsx` shows **Rendered by** `ProductCard` and `:7 children={…} variant="primary"`. **Rendered by** names the component whose code renders that use.

We press `variant` under **Prop values** to open its values: `primary` and `secondary`, each with `1`. We press `primary`. A pill reading `variant = primary` appears at the top of the list, the count changes to `1 of 2 uses · 1 file`, and only `ProductCard.tsx` remains.

We select `:7`, which opens line 7 of `ProductCard.tsx` on GitHub, at the commit we scanned.

![The Button component page's Usage tab, with primary picked under variant, the variant = primary pill, and ProductCard.tsx open on line 7](/img/tutorial/component-page.png)

We press the × on the pill to remove the filter, and both files are back. A component with more uses also has a search box at the top of the list. [Find where a component is used](/docs/guides/dashboard/find-where-a-component-is-used#see-how-the-repo-uses-it) covers the rest of the tab, including search, sorting, and **Copy list**.

## 5. Tag our libraries

A [tag](/docs/reference/glossary#tag) groups packages under one name, so the dashboard can count a library as one thing. We'll make two: `acme-ui` for the current library and `acme-ui-legacy` for the old one.

We select **governance** in the top navigation and scroll down to the **Tags** section.

1. We press **Add tag**.
2. We type `acme-ui` into **Name** and keep the colour it offers.
3. In **Packages**, we enter `@acme/ui`. The form shows `Matches 1 package: @acme/ui`.
4. We press **Create**.

The tag list shows `acme-ui` with `1 package`. We repeat the steps for `acme-ui-legacy`, with the exact name `@acme/ui-legacy`.

We use exact names so each tag matches one package. A glob pattern such as `@acme/ui*` would match `@acme/ui-legacy` too, and the old library would count in both tags. [Tags](/docs/guides/dashboard/tag-your-libraries#match-packages-with-a-glob-pattern) covers glob patterns.

To see the tags at work, we select **packages** in the top navigation. `@acme/ui` now has an `acme-ui` chip beside its name, and `@acme/ui-legacy` has an `acme-ui-legacy` chip. From here on we can filter by library and compare the two libraries in a chart.

## 6. Record a migration

We want everyone to move from `LegacyButton` to `Button`. We record that with a [lifecycle record](/docs/reference/glossary#lifecycle-record). The dashboard then marks `LegacyButton` [deprecated](/docs/reference/glossary#deprecated) in every repo, including scans already uploaded.

We select **governance** again and press **Add record**. In the **New record** dialog:

1. We type `legacy button` in **Package or component**. The list under it shows `LegacyButton` under `@acme/ui-legacy`, and we pick it. It now shows in a card, with `@acme/ui-legacy · Component` under its name.
2. Under **What should teams do instead?**, we leave **Move to a replacement** chosen.
3. We type `button` in **Replacement** and pick `Button` under `@acme/ui`. It shows in a card too.
4. We press **Create record**. The dialog stays open for another record, and its foot reads `1 added · last LegacyButton`, so we press **Done**.

Under **Records**, `LegacyButton` now reads **Replaced by** `Button · @acme/ui`. Its count takes a moment, so we reload the page. The line under the **Governance** title now reads `1 in progress`. The page lists records by package, and each package starts folded to one line, so `LegacyButton` sits under `@acme/ui-legacy`. That line's **Uses left** reads `1`, because `acme/storefront` still uses `LegacyButton` once. If it reads **No data**, we wait a moment and reload again.

We select **repos** and open `acme/storefront`:

- The status line now includes `1 deprecated in use`.
- In the **Components** table, `LegacyButton` has a warning icon after its name.
- On the **Migrations** tab, **Migrations and retirements in this repo** has one row, `@acme/ui-legacy`, with `1` under **Uses left**. We select it, and its one migration, `LegacyButton` with `to Button · @acme/ui` under it, reads `66.7%` under **Migrated**. That's `Button`'s 2 uses out of the 3 uses of the two buttons together. [Reading the numbers](/docs/explanation/dashboard/reading-the-numbers#how-a-migrations-progress-is-counted) explains the count.

## 7. See the migration's chart

We select **charts** in the top navigation. Under **Migrations and retirements** is the same `@acme/ui-legacy` row. We select it, and `LegacyButton` reads `66.7%` under **Migrated** and `1` under **Uses left**. We didn't have to build this chart. The dashboard made it from our record.

We click `LegacyButton`. The chart page opens with the heading `Migration: LegacyButton · @acme/ui-legacy → Button · @acme/ui`. The chart area reads `Trends appear once these repos have been scanned more than once.` A trend needs two points in time, and so far there's one scan.

## 8. Scan again

We give the chart its second point. The dashboard keeps one scan per commit, so the new point needs a new commit, pushed like the one in step 1. In the root of our repo we commit the config file we created in the first tutorial, push it, and then scan and upload again:

```bash
git add scout.config.json
git commit -m "Add Scout config"
git push
npx scout scan --host http://localhost:3000
```

When it prints `Uploaded the scan`, we refresh the chart page. It now draws two lines across the two scans: `LegacyButton` at 1 and `Button` at 2. The lines are flat because the new commit changes no code.

![The LegacyButton to Button migration chart after two scans, with Button flat at 2 and LegacyButton flat at 1](/img/tutorial/migration-chart.png)

Back on the charts list, the row now reads `no change`. From here, each scan of a new commit adds a point. As the team replaces `LegacyButton` with `Button`, the `LegacyButton` line falls and the `Button` line rises. [Run in CI](/docs/guides/run-in-ci) scans and uploads from CI, so the chart keeps itself up to date.

## What we've done

We uploaded a scan, found our repo, read its components down to single lines of code, grouped its packages into two libraries, and recorded a migration that the dashboard tracks in every repo and charts on every scan.

Where to go next:

- [Migrations and retirements](/docs/guides/dashboard/track-a-migration) covers retirements, whole-package records, and finishing a migration.
- [Charts](/docs/guides/dashboard/charts) compares `acme-ui` and `acme-ui-legacy` side by side across repos.
- [Reading the numbers](/docs/explanation/dashboard/reading-the-numbers) explains what each count includes.
