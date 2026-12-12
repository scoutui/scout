---
description: "Point your package of web components at its Custom Elements Manifest, so its tags in other repos belong to your package, carry a version that lifecycle records can cover, and get the props your elements declare."
sidebar_label: "Link web components to your package"
---

# Link web components to your package

In a repo that uses your [web components](/docs/reference/glossary#web-component), a tag such as `<acme-button>` has no package unless something links it to yours. With no package it has no [version](/docs/reference/glossary#version), and a [lifecycle record](/docs/reference/glossary#lifecycle-record) on your package can't cover it. To link your tags in every repo that installs your package, ship a [Custom Elements Manifest](/docs/reference/glossary#custom-elements-manifest) and point your `package.json` at it. The manifest also gives each tag, and the React or Vue components that wrap it, the props your elements declare.

Type declarations that list a tag in `HTMLElementTagNameMap` also link it, but only in repos that import the module they describe. See [Web components](/docs/reference/framework-support#web-components).

## 1. Ship the manifest

Generate a `custom-elements.json` with your usual tooling, or write one by hand. Each declaration needs `"customElement": true` and a `tagName` to link the tag. Its `members` and `attributes` give the tag its [declared props](/docs/reference/artifact#declared), so the dashboard can list the ones no use passes and count the uses that get a default. See [Repos](/docs/guides/dashboard/repos#see-a-components-details).

```json title="dist/custom-elements.json"
{
  "schemaVersion": "1.0.0",
  "modules": [{
    "kind": "javascript-module",
    "path": "src/button.js",
    "declarations": [{
      "kind": "class",
      "customElement": true,
      "name": "AcmeButton",
      "tagName": "acme-button",
      "members": [
        { "kind": "field", "name": "size", "default": "'medium'" },
        { "kind": "field", "name": "fullWidth", "default": "false" }
      ],
      "attributes": [{ "name": "full-width", "fieldName": "fullWidth" }]
    }],
    "exports": [{ "kind": "js", "name": "AcmeButton", "declaration": { "name": "AcmeButton", "module": "src/button.js" } }]
  }]
}
```

Record each field's `default` as the source text of its initialiser, as manifest generators do, so a string keeps its quotes: `"'medium'"`, not `"medium"`, which reads as a variable named `medium`.

For a field with no `default`, the scan reads your element's shipped class instead. For the tag, that's the class your package's main entry exports under a name the manifest's `exports` list for the element: generators write these, and a hand-written manifest needs them too. For a wrapper, it's the class its `elementClass` names. When neither the manifest nor the class shows whether a prop has a default, the dashboard can list it as possibly unused but never as unused.

Make sure you publish the file with the package. If your `package.json` has a `files` list, it must include the manifest.

### React and Vue wrappers

If you export React or Vue components that wrap your elements, from this package or another one such as `@acme/react`, export each one as a call whose first argument names the tag. The wrapper then gets the tag's declared props:

```js title="dist/react.js"
import * as React from "react";
import { createComponent } from "@lit/react";
import { AcmeButton } from "./button.js";

export const Button = createComponent({
  tagName: "acme-button",
  elementClass: AcmeButton,
  react: React,
  events: { onPress: "press" },
});
```

The first argument can be an object with a `tagName`, as in the preceding example, or the tag name itself, as in `wrap("acme-button")`. In a React wrapper, each key of the call's `events` object, such as `onPress`, is a declared prop too. A wrapper takes the props from its own package's manifest when that declares the tag, else from the one installed package whose manifest does, so don't copy your manifest into a wrapper package. A wrapper whose tag no manifest declares gets no declared props.

## 2. Point `package.json` at it

Add a `customElements` field with the manifest's path, relative to `package.json`:

```json title="package.json"
{
  "name": "@acme/elements",
  "version": "2.1.0",
  "customElements": "dist/custom-elements.json"
}
```

The scan follows only this field. It ignores a `custom-elements.json` that no `customElements` field points at, even at the package root.

Publish a new version of the package.

## 3. Check a scan

In a repo that uses the tag, install the new version, then scan.

```bash
npx scout scan --dry-run
jq '.components[] | select(.identity.tagName == "acme-button") | {status: .attribution.status, package: .attribution.target.packageName, version, props: .declared.props}' scout-scan.json
```

The tag's `attribution` is `resolved` to your package, its `version` is set, and `props` lists what the manifest declares:

```json
{
  "status": "resolved",
  "package": "@acme/elements",
  "version": "2.1.0",
  "props": { "size": { "default": "medium" }, "fullWidth": { "default": false } }
}
```

Once you upload a scan with `npx scout scan`, open the tag's page in the dashboard. A badge beside its name reads **Web component**, and the line under the name now gives your package and version: **From** `@acme/elements · v2.1.0`. The tag also appears in the **Components** table of the package's page, and a lifecycle record on `@acme/elements` now covers it. See [Read a package page](/docs/guides/dashboard/packages#read-a-package-page).

:::note
The scan reads only two things from the manifest: which package a tag belongs to and which props it declares. Descriptions, events, and deprecation notes in it don't reach the scan or the dashboard. A tag's prop and event counts come from what each place in the code passes, and only a lifecycle record marks it [deprecated](/docs/reference/glossary#deprecated).
:::

## If it still has no package

The scan warns when a package's `customElements` field points at a file that's missing or isn't valid JSON. Otherwise it doesn't warn: the tag's `attribution.status` just reads `unknown`, or `conflict` when two packages claim it. Check each of these:

- **The repo doesn't install your package.** The scan reads manifests only from packages installed in the scanned repo, so tags loaded from a CDN script stay without a package.
- **The field is missing, or isn't a string path.** Check `customElements` in the installed copy, `node_modules/@acme/elements/package.json`.
- **The file isn't at that path in the installed package.** Look for it in `node_modules/@acme/elements/`. A `files` list or a build step that leaves the manifest out gives a field that points at nothing.
- **The manifest isn't valid JSON.** The scan skips a file that doesn't parse, for example because of a trailing comma.
- **The declaration lacks `"customElement": true` or a `tagName`.**
- **Two installed packages declare the tag.** The tag gets no package, its `attribution.status` is `conflict`, and its component page names both packages after **From**. Declare each tag in one package's manifest only: if `@acme/ui` re-exports the elements of `@acme/ui-core`, don't copy the manifest into both. A tag listed in `HTMLElementTagNameMap` counts too: if your manifest is in `@acme/ui` but the type declarations that list the tag are in `@acme/ui-core`, both packages claim it in any repo that imports those declarations, so ship the manifest from the package whose declarations list the tag.
- **The repo registers the tag with a class of its own.** When the repo's code runs `customElements.define("acme-button", …)` or uses `@customElement("acme-button")` with a class it defines itself, the tag belongs to that repo, not to your package: its `attribution.target` names the file that defines the class. With or without the manifest, a class imported from `@acme/elements` links the tag to your package instead.
