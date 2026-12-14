<div align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="./branding/banner/scout-banner-dark.svg">
    <img alt="Scout: see how your design system is used across every repo" src="./branding/banner/scout-banner-light.svg" width="640">
  </picture>

### Open source usage analytics for design systems

Scout scans your React, Vue, and Angular repos for every component, use, and prop value. Its dashboard, which you host yourself, charts adoption across all of them, tracks legacy components until they're gone, and shows what a change reaches before you make it.

**[Try the live demo](https://demo.scoutui.dev)** • [Scan your first repo](https://scoutui.dev/docs/tutorials/scan-your-first-repo) • [Documentation](https://scoutui.dev/docs/overview) • [Discussions](https://github.com/scoutui/scout/discussions)

[![npm](https://img.shields.io/npm/v/@scoutui/cli)](https://www.npmjs.com/package/@scoutui/cli)
[![OpenSSF Scorecard](https://api.scorecard.dev/projects/github.com/scoutui/scout/badge)](https://scorecard.dev/viewer/?uri=github.com/scoutui/scout)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue)](LICENSE)

</div>

<p align="center">
  <img alt="The Scout dashboard listing every use of Payload's Button component, the values passed to each prop, and the file and line of each use" src="./apps/docs/static/img/dashboard/component-usage-tab.png" width="860">
</p>

## Why Scout?

Across every repo you scan, Scout answers questions such as:

- Is your design system gaining ground on the libraries it replaces, and in which repos?
- Which legacy components are still in use, and where?
- Which components does `Card` render, and which render it?
- If you change `Card`, what does that reach?
- Which `variant` values do teams pass in practice, and which props does no one set?
- Which repos are behind on your package's version?

The CLI reads your source files as they are: no build, no runtime tracking, and no code added to your app's bundle. The dashboard runs on your own infrastructure, so your code never leaves it.

## Features

### Show the value of your design system

Chart the adoption of any mix of components, packages, or libraries, across all your repos or one, scan by scan. Group packages into libraries with tags, then compare your design system's share of uses with the libraries it replaces. Save a chart to share with your team and your leadership.

<img alt="The chart builder comparing uses of Button from cal.com's UI package and from Payload's UI package over two months" src="./apps/docs/static/img/dashboard/chart-builder.png" width="860">

### Find legacy components and clear them out

Mark a package or a single component as replaced by another, or as retired. Every scan then flags the uses that remain, shows how far each repo has moved, and follows the work until none remain. A package's page also lists its components that no repo uses, and a repo's own components list the props no use sets.

<img alt="A repo's Adoption tab: one retired package with 32 uses left, and two migrations at 51.3% and 96.9%" src="./apps/docs/static/img/dashboard/repo-adoption-tab.png" width="860">

### See how components are composed

The **Composition** tab shows the components a component renders and the components that render it.

### Know the impact of a change before you make it

Before you change a component, see every component that renders it, at any depth, and each file and line that uses it, with the values each use passes. Filter by a value, such as `buttonStyle = secondary`, to list exactly the uses a change touches.

### See which version each repo is on

See every repo that uses a component, the version of its package each one installs, and whether the component is deprecated there.

<img alt="A component's page: used in two repos, one on version 5.8.0 and one on 5.9.0, and deprecated in both" src="./apps/docs/static/img/dashboard/component-across-repos.png" width="860">

### Six months of history on day one

`scout backfill` scans one commit a week from a repo's history, so its charts show a trend the day you set it up instead of a single point.

### Built to run in CI

Upload a scan from GitHub Actions or any other CI on every merge, with a per-repo upload token, so the dashboard stays current without anyone running a command.

### Self-hosted

One Docker image or a Helm chart, a Postgres database, and sign-in through any OpenID Connect (OIDC) provider, such as Keycloak, authentik, Zitadel, Okta, or Google. Viewer, Editor, and Admin roles control who can look, change, and manage the dashboard.

## Framework support

| | What Scout reads |
| --- | --- |
| **React** | JSX in `.tsx`, `.jsx`, `.ts`, and `.js` files, including components behind `lazy()`, `memo()`, and `forwardRef()` |
| **Vue** | Single-file components, including auto-imported components from Nuxt and `unplugin-vue-components` |
| **Angular** | Angular 19 and later: standalone and `NgModule` components, signal and decorator inputs, and directives |
| **Web components** | Custom elements such as `<acme-button>` in all three |

[Framework support](https://scoutui.dev/docs/reference/framework-support) lists what a scan reads in each, and the known gaps.

## Get started

### Scan a repo

Install the CLI in the repo you want to scan. It needs Node 24 or later:

```bash
npm i -D @scoutui/cli
npx scout init
npx scout scan --dry-run
```

The dry run writes `scout-scan.json` next to the config without uploading it. [Scan your first repo](https://scoutui.dev/docs/tutorials/scan-your-first-repo) walks through the result.

### Explore the dashboard

- **See it first**: browse the [live demo](https://demo.scoutui.dev).
- **Try it on your machine**: [run the dashboard locally](https://scoutui.dev/docs/guides/run-the-dashboard-locally) with Postgres and a built-in dev sign-in.
- **Share it with your team**: [deploy the dashboard](https://scoutui.dev/docs/guides/deploy-the-dashboard) on Kubernetes with the [Helm chart](charts/scout), then [upload scans from CI](https://scoutui.dev/docs/guides/run-in-ci).

## How it works

1. **Scan**: the CLI reads a repo's source files, follows imports into `node_modules` to find which package each component comes from, and writes one JSON file with every component, use, and prop value.
2. **Upload**: `scout scan` sends that file to your dashboard. Run it in CI or on a laptop.
3. **Compare**: the dashboard keeps a scan for each commit, so you can compare repos and follow adoption over time.

[How the CLI and the dashboard fit together](https://scoutui.dev/docs/explanation/cli-and-dashboard) explains each step.

## Contributing

Bug reports, ideas, and fixes are welcome in [GitHub Issues](https://github.com/scoutui/scout/issues), and questions in [GitHub Discussions](https://github.com/scoutui/scout/discussions). The [contributing guide](CONTRIBUTING.md) explains how to set up the repository. To report a security issue, follow [SECURITY.md](SECURITY.md).

If Scout is useful to your team, a star on GitHub helps other design-system teams find it.

## License

Scout is open source software under the [MIT License](LICENSE).
