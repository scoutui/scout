<div align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="./branding/banner/scout-banner-dark.svg">
    <img alt="Scout: see how your design system is used across every repo" src="./branding/banner/scout-banner-light.svg" width="640">
  </picture>
  <h3>What your code says about your components</h3>
  <p>
    Open source usage analytics for design-system teams. Scout scans React, Vue, and Angular repos<br>
    for every component, use, and prop value, and charts it all in a dashboard you host yourself.
  </p>
  <p>
    <a href="https://www.npmjs.com/package/@scoutui/cli"><img alt="npm" src="https://img.shields.io/npm/v/@scoutui/cli"></a>
    <a href="https://github.com/scoutui/scout/commits/main"><img alt="Commit activity" src="https://img.shields.io/github/commit-activity/m/scoutui/scout"></a>
    <a href="https://scorecard.dev/viewer/?uri=github.com/scoutui/scout"><img alt="OpenSSF Scorecard" src="https://api.scorecard.dev/projects/github.com/scoutui/scout/badge"></a>
    <a href="LICENSE"><img alt="License: MIT" src="https://img.shields.io/badge/license-MIT-blue"></a>
  </p>
  <p>
    <a href="https://demo.scoutui.dev"><b>Live demo</b></a> ·
    <a href="https://scoutui.dev/docs/overview">Docs</a> ·
    <a href="https://scoutui.dev/docs/tutorials/scan-your-first-repo">Quickstart</a> ·
    <a href="https://scoutui.dev/docs/guides/deploy-the-dashboard">Deploy</a> ·
    <a href="https://github.com/scoutui/scout/discussions">Discussions</a>
  </p>
</div>

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="./.github/assets/readme/hero-dark.png">
    <img width="90%" alt="The cal.diy web app in Scout: its components by number of uses, with the deprecated Button selected, its replacement, migration progress, and top props" src="./.github/assets/readme/hero-light.png">
  </picture>
</p>

Your design system has docs, a Figma library, and a changelog. What it rarely has is a clear picture of how it's used: which repos still import the old `Button`, which props teams pass, and whether adoption went up this quarter. Scout reads the code in every repo, at every scan, and shows you.

Every screenshot here comes from a real scan. [cal.diy](https://github.com/calcom/cal.diy), the open source community edition of Cal.com, is partway through a move from its own `@calcom/ui` library to `@coss/ui`, and it's one of 10 open source apps Scout scans every night. Explore it in the [live demo](https://demo.scoutui.dev).

## What Scout shows you

### Whether adoption is growing

Chart any component, package, or library across your repos, and compare your design system's share of uses with the libraries it replaces. In cal.diy, `@coss/ui` went from no uses in January to 17.1% of the two libraries' uses by April. See [Charts](https://scoutui.dev/docs/guides/dashboard/charts).

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="./.github/assets/readme/migration-dark.png">
    <img width="90%" alt="A chart of the cal.diy web app moving from its own UI library to a new one: the old library falling to 82.9% of uses, the new one rising to 17.1%" src="./.github/assets/readme/migration-light.png">
  </picture>
</p>

### What's left to migrate

Mark a package or component as replaced or retired, and every scan counts the uses left in each repo. Filter by a prop value to plan the work: 57 of cal.diy's 370 old `Button` uses pass `color="minimal"`, across 45 files. See [Migrations and retirements](https://scoutui.dev/docs/guides/dashboard/track-a-migration).

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="./.github/assets/readme/usage-dark.png">
    <img width="90%" alt="The Usage tab for the deprecated Button in the cal.diy web app: how often each value of its color prop is passed, filtered to the 57 uses that pass minimal, in 45 files" src="./.github/assets/readme/usage-light.png">
  </picture>
</p>

### What a change reaches

Before you change a component, see everything that renders it, at any depth, and every file and line that uses it. 200 components render cal.diy's `Button` directly, and 399 do in total. See [Composition](https://scoutui.dev/docs/explanation/composition-and-ownership).

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="./.github/assets/readme/impact-dark.png">
    <img width="75%" alt="The Composition tab for the deprecated cal.diy Button: rendered directly by 200 components, and by 399 in total" src="./.github/assets/readme/impact-light.png">
  </picture>
</p>

### History, versions, and CI

- **History from day one.** `scout backfill` scans one commit a week from the last six months, so a new repo's charts start with a trend. See [Fill in a repo's history](https://scoutui.dev/docs/guides/fill-in-a-repos-history).
- **Versions.** See which version of each package every repo is on.
- **Uploads from CI.** Upload a scan on every merge with the repo's upload token. See [Run in CI](https://scoutui.dev/docs/guides/run-in-ci).

## Why the numbers hold up

Counting imports tells you a package is installed. Scout tells you how it's used.

- **It finds the package behind every component,** through path aliases, workspace packages, and re-exports, so your own `Button` and the one from `@acme/ui` stay two components. See [How a scan finds components](https://scoutui.dev/docs/explanation/mental-model).
- **It reads React, Vue, and Angular 19 or later the way each compiles,** auto-imports and web components included. See [Framework support](https://scoutui.dev/docs/reference/framework-support).
- **It says what it couldn't read,** instead of dropping it, so a gap in the results shows up as a gap. See [Diagnostics](https://scoutui.dev/docs/reference/diagnostics).
- **There's nothing to add to your app.** The CLI reads source files without building or running them.
- **Your code stays with you.** Host the dashboard yourself, as one Docker image or a Helm chart with Postgres, and sign people in through your own OpenID Connect provider.

## Quickstart

Install the CLI in the repo you want to scan. It needs Node 24 or later:

```bash
npm i -D @scoutui/cli
npx scout init
npx scout scan --dry-run
```

The dry run scans without uploading and writes the result to `scout-scan.json`:

```console
scout 0.7.1 · acme/storefront at 8676019

Path aliases: tsconfig.json

Scanned 3 files in 0.1s: 6 components, 5 uses.

Most used:
  Button        @acme/ui                        2
  ProductCard   src/components/ProductCard.tsx  1
  Card          @acme/ui                        1
  LegacyButton  @acme/ui-legacy                 1

✓ Wrote scout-scan.json (not uploaded).
```

[Scan your first repo](https://scoutui.dev/docs/tutorials/scan-your-first-repo) walks through the result.

## Run the dashboard

- **See it first** in the [live demo](https://demo.scoutui.dev).
- **Try it on your machine:** [run the dashboard locally](https://scoutui.dev/docs/guides/run-the-dashboard-locally) with Postgres and a built-in dev sign-in.
- **Run it for your team:** [deploy the dashboard](https://scoutui.dev/docs/guides/deploy-the-dashboard) with the [Helm chart](charts/scout), then [upload scans from CI](https://scoutui.dev/docs/guides/run-in-ci).

## Contributing

Bug reports, ideas, and fixes are welcome in [GitHub Issues](https://github.com/scoutui/scout/issues), and questions in [GitHub Discussions](https://github.com/scoutui/scout/discussions). The [contributing guide](CONTRIBUTING.md) explains how to set up the repository. To report a security issue, follow [SECURITY.md](SECURITY.md).

If Scout is useful to your team, a star helps other design-system teams find it.

## License

[MIT](LICENSE).
