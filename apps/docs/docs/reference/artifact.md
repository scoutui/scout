---
description: "Every field in the JSON file a Scout scan uploads, or writes to disk on a dry run: meta, components, occurrences, and diagnostics."
sidebar_label: "Scan file"
---

# Scan file reference

Every scan is one JSON file, the [scan file](/docs/reference/glossary#scan-file). [`scout scan --dry-run`](/docs/reference/cli#scan) writes it to `scout-scan.json` next to the config. An upload sends it to the dashboard without writing it. This page lists every field in it.

## Top-level shape {#top-level-shape}

The file is one JSON object with four keys:

| Key | Type | Contents |
| --- | --- | --- |
| `meta` | object | Which repo and commit was scanned, when, by which CLI version, and what the scan covered. See [`meta`](#meta). |
| `components` | array | One entry per component. See [`components[]`](#components). |
| `occurrences` | array | One entry per place a component is used, including places the scan couldn't tie to a component. See [`occurrences[]`](#occurrences). |
| `diagnostics` | array | Things the scan saw but couldn't follow. See [`diagnostics[]`](#diagnostics). |

You can answer most questions from `components` and `occurrences`. Each use the scan matched names its component by the component's `id`.

:::note
A newer CLI can add values to some lists: a component's `framework` and `declared.source`, `credit.kind`, a `trace` step's `kind`, an unmatched use's `reason.kind` and `reason.code`, and the `confidence`, `strongestClass`, `reason`, `source`, `strength`, and `disposition` values in a tag's `attribution`. If you read the file with your own scripts, skip values you don't recognise. The other lists of values in `components[]` and `occurrences[]` change only with a new `meta.schemaVersion`.
:::

## Paths {#paths}

Every path in the file is relative to the repository root and uses `/` separators, except a few diagnostic fields that the [diagnostics reference](/docs/reference/diagnostics) notes. The root is the top-level folder of the git work tree, or the folder given to [`--repo-root`](/docs/reference/cli#scan). Scanning from a subdirectory gives the same paths as scanning from the root.

## `components[]` {#components}

One entry per [component](/docs/reference/glossary#component). A component appears when the scan finds at least one use of it. A component defined in the repo also appears when its own code uses a component, even if nothing renders it, such as the `App` at the top of the tree.

| Field | Type | Description |
| --- | --- | --- |
| `id` | `string` | 16-character id computed from `identity`. The same identity gets the same `id` in every scan, so you can match a component across scans. `occurrences[]` entries and `composition` refer to components by this value. |
| `identity` | object | What the component is and where it comes from. See [Component identity](#component-identity). |
| `framework` | `string` \| absent | The component's framework: `"react"`, `"vue"`, or `"angular"`. A newer CLI can add more as Scout supports other frameworks, as the note under [Top-level shape](#top-level-shape) says. Absent on web components. A package's component gets the framework its package's `package.json` depends on: `react`, `vue`, or `@angular/core`, read from the same install as `version`. When that `package.json` names none of them, or more than one, the component gets the framework of the first file that uses it. A script file, such as a `.ts` or `.js` file, which can render a Vue component through `h()`, counts as the framework your app's `package.json` names, and as React when it names none. |
| `stats.occurrenceCount` | `number` | Number of uses of this component, including uses that pass it to a call. See [`credit`](#credit). |
| `stats.fileCount` | `number` | Number of distinct files those uses are in. |
| `usage` | `"direct" \| "root" \| "none"` | Why the component appears. See [`usage`](#usage). |
| `props` | object | For each prop name, how many uses pass each value. See [Prop value counts](#component-props). |
| `composition` | object | Which components this one renders, and which render it. Present on every entry. See [`composition`](#composition). |
| `version` | `string \| null` | Installed [version](/docs/reference/glossary#version) of the component's package, read from its `package.json` in `node_modules`: the package of a package export, or the package a tag belongs to. It's the install Node finds from the first file that uses the package and can reach one. `null` for components defined in the repo, for tags with no package, and when the scan finds no version. |

These fields are less often needed:

| Field | Type | Description |
| --- | --- | --- |
| `attribution` | object \| absent | Tags only: which package or repo file defines the web component. See [`attribution`](#attribution). |
| `events` | object \| absent | Event name to `{ "boundCount": number }`, the number of uses that bind it: Vue listeners such as `@click`, and props named `on` plus a capital letter, such as `onClick` in React or `:onClick` in Vue, unless their value is written, as in `onLabel="On"`. A Vue listener the component declares as a prop counts under that prop, so `@close` on a component that declares `onClose` counts as `onClose`. Absent when no use binds an event. |
| `writtenNames` | `string[]` \| absent | The other names files render the component under: every distinct [`writtenName`](#occurrences) of its uses, most used first. Absent when none has one. |
| `declared` | object \| absent | The props the component declares: read from its own code for a component defined in the repo, or from what an installed package ships for a component from a package. See [`declared`](#declared). |
| `definition` | `{ line, column }` \| absent | React components defined in the repo only: where the declaration starts in `identity.filePath`. `line` and `column` count from 1. |
| `basedOn` | object \| absent | AEM components only: the component this one is based on, its `sling:resourceSuperType`. `{ id, identity, version, title? }`: the base's [`id`](#component-identity) and identity, the version of its package (`null` for one defined in the repo), and its own title when the scan could read it, such as a Core Component's `"Content Fragment (v1)"`. The base needn't be in `components[]`: a Core Component used only through components based on it isn't. Absent when the super type names nothing the scan knows. |
| `owningPackage` | `string` \| absent | Components defined in the repo only: the name of the package the file belongs to. That's the deepest workspace package whose folder holds the file, else the [root package](#root-package). Absent when the file is outside the root package's folder. |

```json title="A components[] entry"
{
  "id": "143bee555932e50c",
  "identity": { "kind": "package-export", "packageName": "@acme/ui", "publicEntry": "", "exportName": "Button" },
  "framework": "react",
  "stats": { "occurrenceCount": 2, "fileCount": 2 },
  "usage": "direct",
  "props": {
    "variant": {
      "values": [
        { "provenance": "written", "value": "secondary", "count": 1 },
        { "provenance": "written", "value": "primary", "count": 1 }
      ],
      "dynamic": 0,
      "omitted": 0
    }
  },
  "version": "4.2.0",
  "composition": {
    "rendersByCount": {},
    "renderedByCount": { "0a12a8f48dc0e818": 1, "98464c541cecabae": 1 },
    "isRootCount": 0,
    "isLeafCount": 2
  }
}
```

### Component identity {#component-identity}

`identity.kind` says which of three shapes the identity has. Every field of the identity goes into `id`.

| `kind` | Fields | What it is |
| --- | --- | --- |
| `package-export` | `packageName`, `publicEntry`, `exportName` | A component imported from an installed package, such as `Button` from `@acme/ui`. See [External](/docs/reference/glossary#external). |
| `repository-declaration` | `repoId`, `filePath`, `exportName` | A component defined in the scanned repo, including one in another workspace package of the same repo. See [Local](/docs/reference/glossary#local). |
| `tag` | `tagName` | A [web component](/docs/reference/glossary#web-component), such as `<acme-badge>`. Which package or file defines it doesn't matter. Any tag with a hyphen in its name that nothing imports counts, so a Vue component registered globally at runtime, such as `<i18n-t>` from `vue-i18n`, is a tag too. The few SVG and MathML elements with a hyphen, such as `<font-face>`, aren't. |

| Field | In | Description |
| --- | --- | --- |
| `packageName` | `package-export` | The package that defines the component. |
| `publicEntry` | `package-export` | The package entry the scan reached the component through: the path after the package name, without a file extension, such as `react` for `@acme/ui/react`. `""` for the package root. |
| `exportName` | `package-export`, `repository-declaration` | The component's name. For a package export, the name the package exports it under, `default` for a default export. For a component defined in the repo, its declared name, `default` when a default export has no name. A name with a dot, such as `Dialog.Popup`, is a member of an exported object: the part before the first dot is the export, the rest is the member. `React.Fragment` is recorded as `Fragment`, however the file imports React. |
| `repoId` | `repository-declaration` | Same value as `meta.repo.id`. The same file scanned under two repo ids gives two components. |
| `filePath` | `repository-declaration` | The file that defines the component. |
| `tagName` | `tag` | The tag name, lowercased: `<Acme-Badge>` gives `acme-badge`. |

When you import a component through a package that re-exports it from another package, `packageName` and `publicEntry` name the package that defines it and the entry the re-exports lead into, not the package in your import.

```json title="identity examples"
{ "kind": "package-export", "packageName": "@acme/ui", "publicEntry": "", "exportName": "Button" }

{ "kind": "repository-declaration", "repoId": "storefront", "filePath": "src/components/ProductCard.tsx", "exportName": "ProductCard" }

{ "kind": "tag", "tagName": "acme-badge" }
```

### `attribution` {#attribution}

Tags only. Which package or repo file defines the web component, decided from the evidence this scan found. The same tag can get a different attribution in two repos.

Evidence is *observed* when the scanned repo registers the element itself, and *declared* when a manifest or a type declaration claims it. Observed evidence outranks declared.

| `status` | Other fields | Meaning |
| --- | --- | --- |
| `"resolved"` | `target`, `confidence`, `evidence` | One target won. `confidence` is `"observed"` or `"declared"`: the kind of evidence that decided it. |
| `"unknown"` | `reason`, `evidence` | No target. `reason` is `"absent"` when the scan found no evidence, or `"unresolved"` when it found evidence that names no target. |
| `"conflict"` | `strongestClass`, `candidates`, `evidence` | Several targets tie in the strongest kind of evidence, which `strongestClass` names: `"observed"` or `"declared"`. `candidates` lists them. |

A target, in `target` or `candidates`, is one of:

- `{ "kind": "package", "packageName": string }`
- `{ "kind": "repository", "repoId": string, "filePath": string, "exportName": string }`

Each entry in `evidence` is one record:

| Field | Type | Description |
| --- | --- | --- |
| `source` | `"registration" \| "cem" \| "global-declaration" \| "tag-map"` | `registration`: a `customElements.define()` call or `@customElement()` decorator in the scanned repo. `cem`: the [Custom Elements Manifest](/docs/reference/glossary#custom-elements-manifest) of an installed package, when the package's `package.json` points at it with a `customElements` field. `global-declaration`: an entry keyed by a hyphenated name, such as `'acme-panel'`, in the `GlobalComponents` declarations of the [list of auto-imports](/docs/reference/framework-support#vue) the scan reads, such as Nuxt's `.nuxt/components.d.ts`. `tag-map`: an installed package's type declarations that list the tag in `HTMLElementTagNameMap`, read from a module that a file in the scanned repo imports, including a side-effect import such as `import "@acme/elements/button.js"`. The record names the package whose declaration file lists the tag. |
| `strength` | `"observed" \| "declared"` | `observed` for a registration, `declared` for the other sources. |
| `locator` | `{ filePath, line }` or `{ packageName, version }` | Where the evidence is: a file and line for a registration or a global declaration, or the package and its installed version for a manifest or type declarations. `version` is `null` when unknown. |
| `target` | target \| absent | What the record points at. Absent when it names nothing the scan can find, such as a registration whose class isn't found. |
| `disposition` | `"supports" \| "candidate" \| "contradicts" \| "unresolved"` | How the record relates to the outcome: it names the resolved target (`supports`), one of a conflict's candidates (`candidate`), a target the outcome didn't pick (`contradicts`), or no target (`unresolved`). |

```json title="attribution for <acme-badge>"
{
  "status": "resolved",
  "target": { "kind": "package", "packageName": "@acme/elements" },
  "confidence": "declared",
  "evidence": [
    {
      "source": "cem",
      "strength": "declared",
      "locator": { "packageName": "@acme/elements", "version": "1.0.0" },
      "target": { "kind": "package", "packageName": "@acme/elements" },
      "disposition": "supports"
    }
  ]
}
```

### `usage` {#usage}

Every component has exactly one value. The first row that applies wins.

| Value | When |
| --- | --- |
| `direct` | The component has at least one use. |
| `root` | A component defined in the repo, with no uses, that's the default export of a Next.js route file: a `.tsx` or `.jsx` `page`, `layout`, `template`, `error`, `loading`, or `not-found` file under an `app/` folder, or a `.tsx` or `.jsx` file under `pages/` other than `pages/api/`. |
| `root` | A component defined in the repo, with no uses, that the repo bootstraps directly: Angular's `bootstrapApplication(Component)`, or an `NgModule`'s `bootstrap: [Component]` reached from `bootstrapModule`. |
| `none` | Anything else, such as a component defined in the repo that renders others but that nothing renders. |

### Prop value counts {#component-props}

`props` has one key per prop name passed at any of the component's uses. Each value is:

| Field | Type | Description |
| --- | --- | --- |
| `values` | array | One entry per distinct value, most frequent first. See the value shapes below. |
| `dynamic` | `number` | Uses where the value is an expression the scan doesn't read, such as a function call or an arrow function. |
| `omitted` | `number` | Uses that don't pass the prop. |
| `other` | `number` \| absent | Uses whose value isn't in `values` because the prop has more than 100 distinct values. `values` keeps the 100 most frequent. Absent at 100 distinct values or fewer. |
| `truncated` | `number` \| absent | How many distinct values `values` leaves out. Absent at 100 distinct values or fewer. |

For every prop, the counts in `values` plus `dynamic`, `other`, and `omitted` add up to `stats.occurrenceCount`.

| `values[]` entry | Meaning |
| --- | --- |
| `{ "provenance": "written", "value": ..., "count": n }` | A literal string, number, boolean, or `null`. A prop written with no value, such as `disabled`, counts as `true`. |
| `{ "provenance": "written", "valueSet": [...], "count": n }` | React only. A condition that picks between literals, such as `sale ? "primary" : "secondary"`. `valueSet` holds the literals, sorted. |
| `{ "provenance": "reference", "ref": "...", "count": n }` | A variable or a dotted path, such as `label` or `theme.icon`, recorded by name. The scan doesn't look up its value. |

### `declared` {#declared}

The props a component declares. Absent when the scan can't read the props.

For a component defined in the repo, the scan reads them from its own code: a destructured first parameter in React (`function ProductCard({ title, size = "md" })`) and its `propTypes` and `defaultProps` (`ProductCard.propTypes = {…}` at module level, or `static propTypes = {…}` in a class), `defineProps` and `defineModel()` in Vue, and inputs in Angular. `defineModel()` declares `modelValue`, and `defineModel("open")` declares `open`.

For a React component with `propTypes` whose parameter isn't destructured, the scan reads the first `const {…} = props` in its body instead. That includes a `props` built from the parameter first, as in `const props = useThemeProps({ props: inProps })`, where only the names its `propTypes` list count. For `propTypes` behind a production check, as in `process.env.NODE_ENV !== "production" ? {…} : {}`, it reads the branch that runs outside production.

For a component from an installed package, the scan reads them from a [Custom Elements Manifest](/docs/reference/glossary#custom-elements-manifest), from a Vue component's `props` option, from a React component's `propTypes`, or from a React or Vue component's TypeScript declarations, in that order, or from an Angular library's compiled metadata:

- **A tag** attributed to a package gets the props that package's manifest declares for its element, read from the same install as the tag's `version`. Any other tag gets none.
- **A React or Vue component** exported from a package gets the props of the element it wraps, when its export is a call whose first argument names the tag: an object with a `tagName`, as in `createComponent({ tagName: "acme-button", … })`, or the tag name itself. The props come from its own package's manifest when that declares the tag, else from the one installed package whose manifest does. For a React component, each key of the call's `events` object, such as `onPress`, is a prop too, with no default.
- **A Vue component** exported from a package, when the export wraps no element, gets the props its `props` option declares, read from the package's ES module build the same way the scan reads `defineProps({…})` for a component defined in the repo. The scan follows the package's entry through `export … from`, imports, and variables to the component: an object with a `props` key, such as the one `defineComponent({…})` takes, or the options `defineComponent(setup, options)` takes after a setup function. It also follows a call that takes the component as its first argument, such as an install helper's `withInstall(Button)`, to the component. The `props` option can be:
  - An object, a variable holding one, or a call with no arguments to a function that only returns one, such as `cardProps()`.
  - An object a call takes as its only argument, such as `buildProps({…})`. That call may add defaults, so a prop there without a `default` has its default unread.
  - An object with spreads, each followed the same way. A spread the scan can't follow, such as `...useTheme.props`, or a computed key sets `hasRest`, and the props before it have their defaults unread.

  The scan lists a quoted key under the camel case name Vue gives it, so `"icon-position"` becomes `iconPosition`. It lists a prop named `on` plus a capital letter, such as `onClose`, with its default unread, because a use can pass it through `v-on="…"`, which the scan can't read. A component with `mixins` or `extends` sets `hasRest`. A component with no `props` option, props built by a call with more than one argument, such as `initDefaultProps(buttonProps(), {…})`, and a CommonJS build give none.
- **A React component** exported from a package, when the export wraps no element, gets the props its `propTypes` declare, read as for a component defined in the repo. The scan follows the package's entry through `export … from`, imports, `export default`, and a variable set to another one's name (`const Root = Dialog`) to the file that declares the component, in the package's ES module build. A component with no `propTypes`, a CommonJS build, and a class written as a function, as older builds compile classes, give none.
- **A React or Vue component** exported from a package, when none of those gives props, gets the props its TypeScript declarations give it, read with the `typescript` the scanned repo has installed, from TypeScript 5.0 to 6.x. TypeScript 7 offers its checker only through an API that's still unstable, so it isn't read yet: when the repo installs `@typescript/typescript6` beside it, that's used instead. Without `typescript` installed, the component gets none. With another version, it gets none and the scan reports [`typings-not-read`](/docs/reference/diagnostics#typings-not-read). The declarations are the declaration file (`.d.ts`) the package names for the component's entry, from the same install as its `version`:
  - A React component's props are the type of its first parameter, or of its class's constructor. A Vue component's are the `$props` of the instance its type builds, as `defineComponent` and `DefineSetupFnComponent` type it, or the first parameter of a functional or generic component.
  - The scan lists only props declared in the component's own package, or in another package of the same npm scope: a `@radix-ui/react-dialog` component lists `asChild` from `@radix-ui/react-primitive`. A prop a mapped type gives, such as `{ [K in "tone" | "size"]?: string }`, counts as declared where that type is. Props declared anywhere else, such as the HTML attributes and `children` from `@types/react`, aren't listed, and set `hasRest`. `key` and `ref` are never listed.
  - For a Vue component, the scan leaves out the props Vue gives every component, such as `class`, `style`, and any a package adds by augmenting `ComponentCustomProps`, unless the component's own props declare them too. It also leaves out the listener of each event the component emits, such as `onClick` for `click` or `onUpdate:open` for `update:open`, as for a `props` option. A listener the component declares as a prop and doesn't emit, such as `onClose`, is listed. Neither sets `hasRest`. The scan lists a kebab-case prop under the camel case name Vue gives it, so `stroke-width` becomes `strokeWidth`.
  - When the props are a union of types, the scan lists a prop any of them has. A default export written `export = Rating` is read as `Rating`.
  - The scan reads a React component's defaults from the package's JavaScript, following it as for `propTypes`: a default in the destructure of the component's parameter, or in the first `const {…} = props` in its body when its parameter is a name. A prop that destructure doesn't name keeps its default unread, and so does every prop of a component its ES module build doesn't lead to. Every prop of a Vue component keeps its default unread.
  - A component gets none when none of its props are declared in its own package or scope, when its package's types are TypeScript source rather than a declaration file, or when only a separate `@types` package types it, as `@types/react` does for `react`. A member of an export, such as `Dialog.Popup`, gets none either.
- **An Angular component or directive** from an installed library, such as Angular Material's `MatButton` or `matTooltip`, gets its inputs, read from the compiled metadata in the library's typings. The scan lists each input under the name a template binds, such as `matTooltipPosition` rather than the class field behind it. An input is `required` when the typings say so. One whose typings don't list all its inputs, because it's built on a base class the scan can't read or takes more inputs through host directives, gets none rather than a partial list. Each input's default comes from the component's class in the library's shipped JavaScript: a signal input's first argument (`input(false)` gives `false`, and `input()` or `input.required()` give none), or the value a decorator input's field or constructor sets. The scan leaves an input behind a getter and setter unread, as it does every input whose class extends a base it can't read.

The scan finds a package's files as a bundler does. It finds the JavaScript through the package's `exports`, taking the first of the `import`, `module`, and `default` conditions the package lists, and `require` or `node` only when none of those leads to a file, else through its `module` or `main` field. A deep import of a folder, such as `naive-ui/es/card`, finds the folder's `index` file. It finds the TypeScript declarations through the `types` condition in its `exports`, or the declaration file next to the JavaScript an entry points to, else through its `types` or `typings` field.

A manifest element's props are:

- Its fields that aren't `static`, `private`, `protected`, or `readonly`
- Its attributes, each under the name in its `fieldName`, or under its own name when it has none
- The same from the superclasses and mixins declared in the same manifest

A field that the element's shipped JavaScript class, or a class it extends, sets with one of Lit's query decorators, such as `@query("input")` or `@queryAssignedElements()`, isn't a prop, unless a nearer class redeclares the field with another decorator, such as `@property()`. The scan detects that when the package's JavaScript applies the decorator in a call at the top level of the module, as TypeScript and esbuild compile it, and imports it from Lit.

The manifest never gives a prop named `id`, `slot`, `class`, `className`, `style`, `children`, `key`, or `ref`. Nor does it give a `data-*` or `aria-*` attribute, or a name of `on` plus a capital letter, such as `onClose`. A prop's default is the `default` the manifest gives its field or attribute, else the `default` of a private or protected field named after it with a leading `_`, such as `_size` for `size`.

When the manifest records no default for a prop, the scan reads it from the element's shipped JavaScript class. For a React or Vue component, that's the class its call's `elementClass` names, so a call that passes only the tag name gets none. For a tag, it's the class the package's main entry exports under the name of a `"js"` export the manifest lists for the element.

- A value the class, or a class it extends, assigns in a field or in a statement directly in its constructor's body is the default, and the nearest class wins: a literal, or the value of a key of an object literal the file defines or imports, as in `this.size = defaults.size`. Minified booleans such as `!1` read as `false`. A field with no value, `undefined`, or `void 0` gives none. Any other value gives `hasDefault: true`.
- The prop has no default when nothing in the class or the classes it extends assigns it, it has no getter, setter, or `accessor`, and the scan can read every class up to `HTMLElement`.
- Otherwise its default isn't read, for example when a method assigns the prop.

| Field | Type | Description |
| --- | --- | --- |
| `props` | object | Prop name to `{ type, required, default, hasDefault, defaultRef }`, in source order. Each field is present only when the code states it. `type`: Vue only, such as `"number"` or `"String"`. `required`: in React, `false` for a prop with a default in its destructure or `defaultProps`, else `true` for a `propTypes` value ending `.isRequired` and `false` for another `prop-types` validator; for a React or Vue component read from a package's TypeScript declarations, `false` for a prop that's optional (`?`) or missing from some type of a union, else `true`; in Vue, from `?` in a type or `required:` in a props object; in Angular, `true` for a required input. The other three fields give the prop's default, as the next table shows. |
| `hasRest` | `boolean` | `true` when the component collects the remaining props (`...rest`), declares an index signature, spreads its whole props object (`{...props}`), or has `propTypes` the scan can't fully read, such as a spread of another component's. For a component from a package, `true` when its element extends a class or mixin the manifest doesn't declare, such as `LitElement` from `lit`, or when a React component's `events` object has a spread or isn't an object literal. For a React or Vue component read from a package's TypeScript declarations, `true` when its props include one declared in another package, such as `@types/react`, other than `key` and `ref`, or an index signature. For a Vue component, the props Vue gives every component and the listeners of the events it emits don't count. For a Vue component read from its package's `props` option, `true` when the option has a spread the scan can't follow or a computed key, or the component has `mixins` or `extends`. |
| `source` | `string` \| absent | Components from a package only: where the scan read the props from. `"manifest"` is a Custom Elements Manifest, `"propsOption"` is a Vue component's `props` option in the package's JavaScript, `"propTypes"` is a React component's `propTypes` in the package's JavaScript, `"types"` is a React or Vue component's TypeScript declarations, and `"metadata"` is an Angular library's compiled metadata in its typings. |

| Default | Fields | Example |
| --- | --- | --- |
| A literal | `default` holds the value | `size = "md"` |
| Another expression | `hasDefault: true`, and `defaultRef` when the expression is a variable or a dotted path | `icon = defaultIcon`, `items = () => []` |
| None | `hasDefault: false` | `title`, `size = undefined`, a manifest `default` of `undefined` |
| Not read | none of the three | an Angular setter input, Vue `withDefaults` with a variable, a manifest field with no `default` whose shipped class doesn't settle it, a prop from a package's TypeScript declarations that the shipped destructure doesn't name, or of a Vue component, or a prop with no `default` in a package's Vue `props` option built by a call, such as `buildProps({…})` |

For a component defined in the repo, the scan reads only defaults declared with the prop. A default set in the component's body, such as `size ?? "md"`, isn't read. In React, a destructured default comes first, then `defaultProps`. A prop that a fully read `defaultProps` doesn't name has no default, and when `defaultProps` can't be read in full, such as an imported object or a spread, the scan doesn't read the props it could set. React 19 ignores `defaultProps` on function components, so with React 19 or later installed they have no default from it, and when the scan can't find which React is installed, it doesn't read the props it names. Class components keep their `defaultProps` in every version. Scans from CLI versions before `hasDefault` existed write only `default`.

```json title="declared for a React ProductCard component"
{ "props": { "title": { "hasDefault": false }, "size": { "required": false, "default": "md" } }, "hasRest": false }
```

### `composition` {#composition}

Which components this one renders and which render it. Component A *renders* component B when a use of B sits inside A's own code, so A is that use's `ownerComponentId`. Unmatched uses don't count. [Renders and rendered by](/docs/explanation/composition-and-ownership) explains it.

| Field | Type | Description |
| --- | --- | --- |
| `rendersByCount` | `Record<string, number>` | Component `id` of each component this one renders, to how many times it renders it. |
| `renderedByCount` | `Record<string, number>` | Component `id` of each component that renders this one, to how many times it does. |
| `isRootCount` | `number` | Uses of this component that no component renders, such as one outside any component. |
| `isLeafCount` | `number` | Equal to `stats.occurrenceCount` when `rendersByCount` is empty, otherwise `0`. |

Keys are `components[].id` values. Look them up in `components[]` to get names. Only ids that are in `components[]` appear.

## `occurrences[]` {#occurrences}

One entry per [use](/docs/reference/glossary#use): a place in the code where a component appears, usually one tag. A tag inside a helper function that several components call gets one entry per calling component. The array also holds [unmatched uses](#unresolved-occurrences), places where the scan saw a component used but couldn't tell which one.

| Field | Type | Description |
| --- | --- | --- |
| `occurrenceId` | `string` | 16-character id, unique within the scan file. |
| `resolution` | object | Which component this is, or why the scan couldn't tell. See [`resolution`](#resolution). |
| `filePath` | `string` | The file the use is in. |
| `usedIn` | `string` \| absent | The name of the package the file belongs to: the deepest package in [`meta.scope.packages`](#meta) whose folder holds it. Present only when `meta.scope.packages` has more than one entry. |
| `line` | `number` | Line of the use, counted from 1. |
| `column` | `number` | Column of the use, counted from 1. |
| `credit` | object | Whether the use renders the component or passes it to a call. See [`credit`](#credit). |
| `trace` | array | The steps between this use and the component, such as an import or a wrapper. See [`trace`](#trace). |
| `writtenName` | `string` \| absent | The name this file renders the component under, with any member path, such as `SettingsHeader` after `import SettingsHeader from "./Header"`, or `Filters.FilterBar`. Present only on a matched use, and only when the name differs from the component's own `exportName`, or `tagName` for a tag. |
| `props` | object | The value passed for each prop here. See [Prop values at one place](#occurrence-props). |
| `events` | `string[]` \| absent | Vue event listeners bound here, such as `remove` for `@remove`. On a Vue component with declared props, a listener prop it doesn't declare, such as `onRemove` in `h(Tag, { onRemove })`, is recorded here as `remove`. Other handlers passed as props, such as `onClick` in React, stay in `props`, and so does a listener the component declares as a prop. See [Prop values at one place](#occurrence-props). Absent when the use binds none. |
| `ownerComponentId` | `string` \| absent | The `components[].id` of the component whose code contains this use. Absent outside any component. |

```json title="An occurrences[] entry"
{
  "occurrenceId": "686831181daeddbc",
  "resolution": { "status": "resolved", "componentId": "143bee555932e50c" },
  "filePath": "src/components/ProductCard.tsx",
  "line": 7,
  "column": 7,
  "credit": { "kind": "render" },
  "trace": [{ "kind": "import", "specifier": "@acme/ui", "name": "Button" }],
  "props": { "variant": { "tier": "written", "value": "primary" } },
  "ownerComponentId": "98464c541cecabae"
}
```

### `resolution` {#resolution}

| `status` | Other fields | Meaning |
| --- | --- | --- |
| `"resolved"` | `componentId` | The `components[].id` of the component used. |
| `"unresolved"` | `reason` | The scan couldn't tell which component this is. See [Unmatched uses](#unresolved-occurrences). |

### Unmatched uses {#unresolved-occurrences}

An [unmatched use](/docs/reference/glossary#unmatched-use) is a place where the scan saw a component used but couldn't tie it to one. It has no `componentId`, and nothing in `components[]` stands for it. It keeps its file, position, `credit`, `trace`, `props`, and owner, but doesn't count toward any component's `stats`, `props`, or `composition`. When the use came through an import, `trace` keeps that import as written, so it shows which import failed.

`reason.kind` says why:

| `reason.kind` | Other fields | Meaning |
| --- | --- | --- |
| `package-not-installed` | `packageName` | The import names a package that a `package.json` declares, either the importing file's workspace package or the workspace root, but the package isn't installed. Each such package also gets a [`dependency-not-installed`](/docs/reference/diagnostics#dependency-not-installed) diagnostic. |
| `module-not-found` | none | The scan can't follow the import: a path to a missing file, a path to a file outside the scanned folder (outside the monorepo, when the folder is part of one) unless the file is in an installed package, an alias your config or `tsconfig.json` doesn't define, or a package that no `package.json` declares and that isn't installed. |
| `unbound-name` | `name` | Nothing in the file imports or declares the name, such as `<Widget />` with no import. In a Vue template it also covers a tag whose import lacks the name, such as `<Menu.Item>` when the imported `Menu` has no `Item`. |
| `chain-bailed` | `code` | Following a package's re-exports to the file that defines the component looped back on itself (`"cycle-detected"`) or passed through more than 32 files (`"chain-too-deep"`). The scan also reports the same problem as a [diagnostic](/docs/reference/diagnostics#package-re-export-codes). |

```json title="An unmatched use: @acme/ui is declared but not installed"
{
  "occurrenceId": "c5f6b7a0e2035ff1",
  "resolution": {
    "status": "unresolved",
    "reason": { "kind": "package-not-installed", "packageName": "@acme/ui" }
  },
  "filePath": "src/App.tsx",
  "line": 8,
  "column": 7,
  "credit": { "kind": "render" },
  "trace": [{ "kind": "import", "specifier": "@acme/ui", "name": "Button" }],
  "props": { "variant": { "tier": "written", "value": "secondary" } },
  "ownerComponentId": "0a12a8f48dc0e818"
}
```

When a component you expect is missing, see [Troubleshoot a scan](/docs/guides/troubleshoot-a-scan).

### `credit` {#credit}

| `kind` | Other fields | Meaning |
| --- | --- | --- |
| `"render"` | none | The use renders the component: a JSX element or a Vue template tag. |
| `"argument"` | `callee`, `index` | The use passes the component to a call instead of rendering it, such as `makeControl(Input)` or `useModal(ConfirmDialog)`. `callee` names the function and `index` is the argument position, from `0`. These uses have no props. |

A component rendered through a wrapper, such as `const Save = memo(Button)` then `<Save />`, is a `render` of `Button` with a `hoc` step in its trace.

### `trace` {#trace}

The steps between the use and the component, outermost first. A plain import has one `import` step. The list is empty when nothing needs explaining, such as a component defined in the same file.

| `kind` | Other fields | Step |
| --- | --- | --- |
| `import` | `specifier`, `name` | An import the use goes through: the import path and the imported name as written (`default` for a default import, `*` for a namespace import). |
| `tag` | `written` | A web component whose tag uses capitals, such as `Acme-Badge`. `identity.tagName` holds the lowercased name. |
| `hoc` | `callee`, `mayAddProps` | A function that wraps the component and returns a new one, such as `memo`, `forwardRef`, or `connect`. `mayAddProps` is `true` when the wrapper may pass the component props the use doesn't write, such as `connect` or a wrapper the scan can't read. It's absent for one that passes props through unchanged, such as `memo` or `forwardRef`. |
| `lazy` | `callee` | A lazy-loading wrapper, such as `lazy(() => import("./Checkout"))` or Next.js `dynamic`. |
| `dynamic-map` | `mapName`, `mapLoc: { file, line, column }` | The use picks the component from an object of components, such as `icons[kind]`. Every component in the object gets an entry. `mapLoc` is the location of the object's definition. |
| `helper-call` | `callee`, `calleeFile` | The element is inside a function that isn't a component, such as a helper that returns JSX. The element gets one entry per component that calls the helper. |
| `prop-forward` | `bindingName`, `constructionSite: { file, line, column }` | The code creates the element outside any component, such as `const badge = <Icon />`, and uses it inside one. `constructionSite` is where the code creates it. |

The `column` in `mapLoc` and `constructionSite` counts from 1.

```json title="trace for a Checkout component loaded with lazy()"
[
  { "kind": "lazy", "callee": "lazy" },
  { "kind": "import", "specifier": "./Checkout", "name": "default" }
]
```

### Prop values at one place {#occurrence-props}

`props` has one key per prop passed. A prop that isn't passed has no key.

| Value | Meaning |
| --- | --- |
| `{ "tier": "written", "value": ... }` | A literal string, number, boolean, or `null`. A prop written with no value counts as `true`. |
| `{ "tier": "written", "valueSet": [...] }` | JSX and render calls only. A condition that picks between literals, such as `sale ? "primary" : "secondary"`. |
| `{ "tier": "reference", "ref": "..." }` | A variable or dotted path, recorded by name, such as `label` or `theme.icon`. |
| `{ "tier": "dynamic" }` | Any other expression. A prop named `on` plus a capital letter is `dynamic` unless its value is written. |

The scan records a spread such as `{...rest}` in React or `v-bind="obj"` in Vue as a prop named `...rest` with `{ "tier": "dynamic" }`.

A render call in a `.js` or `.ts` file is a use too: `createElement(Card, { size: "sm" })` with `createElement` from `react`, and `h(Card, { size: "sm" })` with `h` from `vue`, `@vue/runtime-core`, `@vue/runtime-dom`, or `vue-demi`. Each key of the object passed as props is a prop, read the same way as an attribute. The scan records a spread in that object, or props passed as anything other than an object literal, such as `h(Card, props)`, as `...rest`. Content passed after a React call's props is its `children`. A Vue call's second argument passes no props when it's children or slots: an array, a function, or text. Vue's own components, such as `h(Transition)`, aren't uses. The scan doesn't read a render call inside the `<script>` of a Vue single-file component yet.

In Vue, the scan records a prop the component declares under its declared name, whichever case the template writes it in: `is-preview` becomes `isPreview`. On a tag, it records an attribute the package's manifest declares for a field of another name under the field's name: `full-width` becomes `fullWidth`. An attribute the component doesn't declare keeps its written name. On a component, `v-model` becomes `modelValue` and `v-model:open` becomes `open`.

The scan records a Vue listener as a prop when the component declares the prop Vue passes it as: `on` plus the event name in camel case, starting with a capital letter. So `@close` becomes `onClose`, `@row-click` becomes `onRowClick`, and `@update:model-value` becomes `onUpdate:modelValue`, each `{ "tier": "dynamic" }`. The listener then leaves [`events`](#occurrences). A modifier such as `.stop` keeps the name, while `.once`, `.capture`, and `.passive` add to it, so `@close.once` stays an event unless the component declares `onCloseOnce`. A use that writes both `:on-close` and `@close` records `onClose` once. A listener the component doesn't declare as a prop stays in `events`.

The reverse holds for a Vue component with declared props, whether it comes from a package or from the repo: a prop Vue passes as a listener, `on` followed by anything but a lowercase letter, that the component doesn't declare is recorded in [`events`](#occurrences) as the event it binds, as a template writes it. So `h(Modal, { onOk })` and `:on-ok` record `ok`, `onRowClick` records `row-click`, and `"onUpdate:open"` records `update:open`, keeping the part after the colon as written, so `onUpdate:modelValue` records `update:modelValue`. A trailing `Once`, `Capture`, or `Passive` becomes the modifier it adds, so `onClickOnce` records `click.once`, as `@click.once` does. A use that writes both `@ok` and `onOk` records `ok` once. A listener prop the component declares, such as `onClose`, stays a prop, and every prop of a component with no declared props keeps its written name.

## `meta` {#meta}

| Field | Type | Description |
| --- | --- | --- |
| `schemaVersion` | `number` | Version of the file format: `2`. |
| `scannerName` | `string` | Package name of the CLI that wrote the file: `@scoutui/cli`. |
| `scannerVersion` | `string` | Version of the CLI that wrote the file. |
| `scanId` | `string` | Universally Unique Lexicographically Sortable Identifier (ULID), new for every scan. |
| `scannedAt` | `string` | When the scan ran, as an ISO 8601 UTC timestamp. |
| `repo.id` | `string` | The [repo id](/docs/reference/glossary#repo-id). [Repo identity](/docs/reference/config#repo-identity) says how it's chosen. |
| `repo.gitRemote` | `string \| null` | URL of the remote: the one `git config scout.remote` names, else `upstream` when there is one, else the only remote, else `origin`. The scan leaves out any `user:password@` in an `https://` URL. `null` when there is none. |
| `repo.commit` | `string` | SHA of the checked-out commit. |
| `repo.committedAt` | `string` | Committer date of that commit, as an ISO 8601 UTC timestamp. |
| `repo.branchPosition` | `number` \| absent | In an uploaded scan: how many commits the tracked branch's first-parent history has up to and including `repo.commit`. Absent on a dry run. |
| `repo.initialCommit` | `string \| null` | SHA of the first commit in the history. `null` in a shallow clone, so [fetch full history](/docs/guides/run-in-ci#fetch-full-history) in CI. |
| `repo.branch` | `string \| null` | In an uploaded scan, the branch the dashboard tracks. On a dry run, the checked-out branch, `null` on a detached `HEAD`. |
| `scope.folder` | `string` | The config folder. `""` when it's the repository root. |
| `scope.include` | `string[]` \| absent | The config's [`include`](/docs/reference/config#common-fields). Absent when the config has none, so the scan read every JavaScript, TypeScript, and Vue file below the config folder. |
| `scope.exclude` | `string[]` | The config's `exclude`, `[]` when it has none. |
| `scope.packages` | array of `{ name, folder }` | Each package that holds a scanned file, sorted by `folder`: workspace packages, and the [root package](#root-package) when a scanned file is outside every workspace package. `folder` is `""` for a package at the repository root. |

```json title="meta"
{
  "schemaVersion": 2,
  "scannerName": "@scoutui/cli",
  "scannerVersion": "0.1.0",
  "scanId": "01M3HSR732T792S6G1PCAVYKXQ",
  "scannedAt": "2026-09-27T16:04:14.021Z",
  "repo": {
    "id": "storefront",
    "gitRemote": "git@github.com:acme/storefront.git",
    "commit": "8676019952a756dacb00ed21a406485f6cd83492",
    "committedAt": "2026-09-24T14:00:00.000Z",
    "initialCommit": "8676019952a756dacb00ed21a406485f6cd83492",
    "branch": "main"
  },
  "scope": {
    "folder": "",
    "exclude": ["apps/playground"],
    "packages": [
      { "name": "storefront", "folder": "" },
      { "name": "@acme/web", "folder": "apps/web" },
      { "name": "@acme/ui", "folder": "packages/ui" }
    ]
  }
}
```

### Root package {#root-package}

The *root package* is the package in the config's folder or, when the config's folder is a workspace package of a monorepo, the package at the monorepo's root. Its name is the `name` in that folder's `package.json`, or the [repo id](/docs/reference/glossary#repo-id) when there is none. A file below that folder that's in no workspace package belongs to the root package, so in a repo that isn't a monorepo, every scanned file does.

## `diagnostics[]` {#diagnostics}

Things the scan saw but couldn't follow, such as a component passed in as a prop, or a package whose re-exports loop. A use the scan couldn't tie to a component because of a missing file, an uninstalled package, or a name nothing imports isn't a diagnostic: it's an [unmatched use](#unresolved-occurrences).

| Field | Type | Description |
| --- | --- | --- |
| `code` | `string` | What the scan saw. The [diagnostics reference](/docs/reference/diagnostics) lists every code. |
| `severity` | `"warning" \| "info"` | `warning`: something you can usually fix, or a shape the scan doesn't support. `info`: a render the scan couldn't tie to a component, usually with nothing to fix. |
| `filePath` | `string` \| absent | The file the diagnostic is about. Absent on `dependency-not-installed`, which names the `package.json` in `declaredIn` instead. |
| other fields | | Depend on the code. The [diagnostics reference](/docs/reference/diagnostics) lists them. |

```json title="A diagnostics[] entry"
{ "code": "dependency-not-installed", "severity": "warning", "packageName": "@acme/ui", "occurrenceCount": 3, "declaredIn": "package.json" }
```
