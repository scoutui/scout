---
description: "Scan an AEM project from git: name its content packages' FileVault XML and HTL in your config, point Scout at a Core Components checkout, and see which components your pages use and what they're based on."
sidebar_label: "Scan an AEM project"
---

# Scan an AEM project

Scout reads an AEM project the way it's stored in git: the FileVault XML and HTL templates in its content packages (`ui.apps`, `ui.content`), not a running AEM instance. Each component folder under `jcr_root/apps` is a component, and each node in exported content that names a component by `sling:resourceType` is a use of it. See [AEM](/docs/reference/framework-support#aem) for everything the scan reads.

## 1. Name the files in your config

AEM keeps each node's properties in a file named `.content.xml`. The scan skips files whose names start with a dot unless a pattern names them, so list `.content.xml` on its own:

```json title="scout.config.json"
{
  "include": ["**/jcr_root/**/.content.xml", "**/jcr_root/**/*.{xml,html}"]
}
```

## 2. Point Scout at Core Components

Most AEM components are thin proxies of [Core Components](https://github.com/adobe/aem-core-wcm-components). For the dashboard to list the props a proxy inherits, and to name Core Components by their titles, give the scan a checkout at the version your root `pom.xml` names in `core.wcm.components.version`:

```sh
git clone --depth 1 --branch core.wcm.components.reactor-2.32.4 \
  https://github.com/adobe/aem-core-wcm-components.git ../aem-core-wcm-components
```

```json title="scout.config.json"
{
  "include": ["**/jcr_root/**/.content.xml", "**/jcr_root/**/*.{xml,html}"],
  "aem": { "coreComponents": "../aem-core-wcm-components" }
}
```

Keep the checkout outside the folders `include` matches, or add it to `exclude`: otherwise the scan reads Core Components' own files as your components. Without a checkout the scan still finds every use; a component based on a Core Component says it may take props its own dialog doesn't list.

## 3. Scan

```sh
npx @scoutui/cli scan --dry-run
```

`--dry-run` writes `scout-scan.json` without uploading it. Leave it out to upload to your dashboard.

## What you'll see

- Your components, with the pages and templates that use them and the values each page sets.
- Under each component's name, what it's based on, such as **Based on Core Teaser v2**.
- On the **com.adobe.cq/core.wcm.components** package page, each Core Component's uses: its direct uses plus the uses through every component based on it, such as **via Teaser 54**. A page's use still counts once in the repo's total.
