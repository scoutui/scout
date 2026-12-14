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

Your design system's docs say how its components should be used. Scout shows how they're used: in which repos, on which version, with which props, and rendered by what. It's tested on real code, too: every night it scans 10 open source apps, including cal.diy, Payload, Elk, and ng-alain. Every screenshot here comes from those scans, in the [live demo](https://demo.scoutui.dev).

## What you can do with it

- **Show what your design system is worth.** Chart the adoption of any component, package, or library across every repo, scan by scan, and compare your design system's share of uses with the libraries it replaces. See [Charts](https://scoutui.dev/docs/guides/dashboard/charts).

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="./.github/assets/readme/adoption-dark.png">
    <img width="90%" alt="A stacked chart of a Next.js app's component uses: the PIE design system's share rising from about 75% to 86.5% over a year, local components falling" src="./.github/assets/readme/adoption-light.png">
  </picture>
</p>

- **Find legacy components and clear them out.** Mark a package or component as replaced or retired, and every scan counts the uses left in each repo until there are none. See [Migrations and retirements](https://scoutui.dev/docs/guides/dashboard/track-a-migration).

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="./.github/assets/readme/migration-dark.png">
    <img width="90%" alt="A chart of the cal.diy web app moving from its own UI library to a new one: the old library falling to 82.9% of uses, the new one rising to 17.1%" src="./.github/assets/readme/migration-light.png">
  </picture>
</p>

- **See how components are composed.** Each component lists the components it renders and the components that render it. See [Composition](https://scoutui.dev/docs/explanation/composition-and-ownership).
- **Know what a change reaches before you make it.** See every component that renders it, at any depth, and every file and line that uses it.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="./.github/assets/readme/impact-dark.png">
    <img width="75%" alt="The Composition tab for the deprecated cal.diy Button: rendered directly by 200 components, and by 399 in total" src="./.github/assets/readme/impact-light.png">
  </picture>
</p>

- **See which props teams pass.** Every value of every prop, the props no use sets, and a filter that lists exactly the uses passing a value. See [Find where a component is used](https://scoutui.dev/docs/guides/dashboard/find-where-a-component-is-used).

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="./.github/assets/readme/usage-dark.png">
    <img width="90%" alt="The Usage tab for the deprecated Button in the cal.diy web app: how often each value of its color prop is passed, filtered to the 57 uses that pass minimal, in 45 files" src="./.github/assets/readme/usage-light.png">
  </picture>
</p>

- **Know which version each repo is on,** and where a deprecated component is still in use.
- **Start with history.** `scout backfill` scans one commit a week from a repo's past, so its charts show six months on day one. See [Fill in a repo's history](https://scoutui.dev/docs/guides/fill-in-a-repos-history).
- **Keep it current from CI.** Upload a scan on every merge with the repo's upload token. See [Run in CI](https://scoutui.dev/docs/guides/run-in-ci).

## Why Scout

Counting imports tells you a package is installed. Scout tells you how it's used.

- **It finds the package behind every component.** The scan follows imports through path aliases, workspace packages, and a package's own re-exports, so `Button` from `@acme/ui` and a `Button` your repo defines stay two components. See [How a scan finds components](https://scoutui.dev/docs/explanation/mental-model).
- **It reads each framework the way it compiles.** JSX through `lazy()`, `memo()`, and `forwardRef()`. Vue templates, with Nuxt and `unplugin-vue-components` auto-imports. Angular 19 and later templates, read with your repo's own `@angular/compiler`. Web components count in all three. See [Framework support](https://scoutui.dev/docs/reference/framework-support).
- **It tells you what it couldn't read.** A use it can't match to a definition stays in the results with the reason, and the scan reports what it couldn't follow, such as a component passed as a prop, instead of dropping it. See [Diagnostics](https://scoutui.dev/docs/reference/diagnostics).
- **Nothing to add to your app.** The CLI reads source files without building or running them: no runtime tracking, and no code in your bundle.
- **Your code stays with you.** The dashboard is one Docker image or a Helm chart with Postgres, and signs people in through your own OpenID Connect (OIDC) provider, such as Keycloak, Okta, or Google.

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
