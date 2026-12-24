---
description: "What a Scout scan reads in React, Vue, Angular, and AEM projects: which files it reads, how it recognises React, Vue, Angular, and web components, whether it tracks renders and rendered by, and the known gaps."
sidebar_label: "Framework support"
---

# Framework support reference

A scan reads React, Vue, Angular, and AEM. This page lists, for each, which files the scan reads, how it recognises a [component](/docs/reference/glossary#component), what else it records, and what it doesn't find. [Web components](#web-components) such as `<acme-button>` count in React, Vue, and Angular. The scan reads a file only when your config's `include` patterns match it, or when the config has no `include`. See [Config reference](/docs/reference/config).

The scan doesn't read Lit templates, or HTML files other than an Angular component's template and an AEM project's HTL templates.

## At a glance

| | React | Vue | Angular | AEM |
| --- | --- | --- | --- | --- |
| Files | `.tsx`, `.jsx`, `.ts`, `.js`, `.mts`, `.mjs`, `.cts`, `.cjs` | `.vue` | `.ts` component classes, and the `.html` a `templateUrl` points at | `.content.xml` and other `.xml` under a `jcr_root` folder, and HTL (`.html` under `jcr_root/apps`) |
| What the scan reads | JSX anywhere in the file | The `<template>` and `<script>` blocks | Each `@Component` class and its template, inline or via `templateUrl` | Component definitions and dialogs, exported content, and `data-sly-resource` includes |
| Components found | Imported or locally defined components used as JSX tags, and web components | Imported components, auto-imported components, and web components | `@Component` classes matched to template elements and attribute selectors, and web components | Component folders, and Core Components used directly |
| Prop values | Yes | Yes | Yes | Yes |
| Events | Props named `on` plus a capital letter, such as `onClick`, unless their value is written, as in `onLabel="On"` | `@name`, `v-on:name`, and props bound with a name like `:onClick`, unless their value is written | `(name)` output bindings | No |
| Renders and rendered by | Yes | Yes | Yes | Yes |

The scan skips files with any other extension, such as `.svelte`, even when `include` matches them. It reads `.html` and `.xml` files only where the table says.

*Renders and rendered by* is what `composition` holds in the [scan file](/docs/reference/artifact#composition): which components a component's own code renders, and which components render it. The dashboard shows the second as **Rendered by** in a component's list of uses. [Renders and rendered by](/docs/explanation/composition-and-ownership) explains both.

## React

**Recognised:** a JSX tag with a capital letter or a dot, such as `<Button>` or `<Card.Header>`, that names an imported component or one defined in the repo. The scan also finds components reached through `lazy()`, through wrappers such as `memo()` and `forwardRef()`, or through an object of components, and components passed to a function, such as `makeControl(Input)`. In the JSON, each use's [`trace`](/docs/reference/artifact#trace) records how the scan reached it. The scan ignores a lowercase tag such as `<div>` unless it's a [web component](#web-components).

**Renders and rendered by:** each use counts for the component whose code contains it, so a `ProductCard` that renders a `Button` shows up on both. A file that defines several components records each one separately.

**Known gaps:**

- A tag that renders a component received as a prop, a function parameter, or the result of a hook from a package isn't counted. The scan reports [`late-bound-render`](/docs/reference/diagnostics#late-bound-render).

## Vue

**Recognised:** each `.vue` file is itself a component, named by the `name` in `defineOptions()` or `export default`, or else by its filename (`line-item.vue` is `LineItem`). In its template:

- A tag that matches a script import, written either way (`<LineItem>` or `<line-item>`), is that component.
- A tag that matches an auto-imported component is that component. The list of auto-imports is the first of these files, in the folder that holds your config, that lists any:
  - `.nuxt/components.d.ts` or `.nuxt/types/components.d.ts`, which Nuxt writes. Run `nuxt prepare` before scanning so they exist.
  - `components.d.ts` or `src/components.d.ts`, which `unplugin-vue-components` writes. Its resolvers list library components there too, so with Element Plus's resolver `<el-button>` is Element Plus's `ElButton`.

  The scan reads a `GlobalComponents` declaration you write yourself at one of these paths the same way.
- Any other tag with a hyphen, such as `<acme-button>`, counts as a [web component](#web-components).
- The scan ignores Vue's built-in tags, such as `<Transition>` and `<component>`, and plain HTML tags such as `<div>`.

**Renders and rendered by:** every tag in a file's template counts for that file's component, however deeply it's nested.

**Declared props:** a component from an installed package gets the props its `props` option declares, read from the package's ES module build, so the dashboard can show which of them no use passes. Props a helper builds from more than one argument aren't read, and neither is a CommonJS build. When the `props` option can't be read, the component gets the props its TypeScript declarations give it, without their defaults or the listeners of the events it emits. See [`declared`](/docs/reference/artifact#declared). A use's `@close` passes a declared `onClose`, as Vue compiles it, for a component from a package or from the repo. The other way round, a use's `onOk` or `:on-ok` that the component doesn't declare is recorded as the event `ok`, so the dashboard lists it under Events rather than Attributes. See [Prop values at one place](/docs/reference/artifact#occurrence-props).

**Known gaps:**

- Components registered globally and missing from the list of auto-imports, for example with `app.component()`, aren't matched to their definition. Written with a capital letter (`<PromoBanner>`), the tag is an [unmatched use](/docs/reference/glossary#unmatched-use). Written with a hyphen (`<promo-banner>`), it counts as a web component with no package, which the dashboard's **Type** filter shows as **Undefined element**. Import the component in the file's script to have it matched.
- The scan doesn't read a list of auto-imports at any other path, for example when `unplugin-vue-components`'s `dts` option writes it to `types/components.d.ts`. Set `dts` to `true` or `src/components.d.ts` to have it read.
- A component the file's own script declares, such as `const LazyPanel = defineAsyncComponent(() => import("./Panel.vue"))`, isn't counted, written either way (`<LazyPanel>` or `<lazy-panel>`). Declare it in a file of its own and import it to have it matched. A component registered in `components:` under a name other than its import's isn't counted either.

## Angular

Requires `@angular/compiler` installed in the repo you scan: Scout uses that repo's own copy, not a bundled one, so a scan reads templates exactly as your own build does. Without it, the scan still counts Angular components, but it doesn't read their templates, so it doesn't find the components they use. The scan reports [`angular-compiler-missing`](/docs/reference/diagnostics#angular-compiler-missing) to say why. Supported from Angular 19 on.

**Recognised:** a class decorated with `@Component`, matched against a template element or attribute selector such as `<app-button>` or `button[app-icon-button]`. A component is in scope for a standalone component's template (the default from Angular 19 on) when it's listed in that component's `imports`, directly or inside a `const` array listed there, such as `imports: [SHARED_IMPORTS]` or `[...SHARED_IMPORTS]`. That includes arrays imported from other files and nested arrays. For a non-standalone component, a component is in scope through an `NgModule`'s `declarations` and `exports`.

The scan reads both inline templates and a `templateUrl` file, whichever API a component's inputs and outputs use: `@Input()`/`@Output()` decorators, or the `input()`/`output()`/`model()` signal functions, including the matching `<name>Change` output of each `model()`.

The scan matches a selector that requires an attribute's value, such as `button[type=submit]` or `input:not([type=checkbox])`, against the value the template writes. A bound attribute (`[type]="t"`) has no value until the app runs, so it never meets one. An element that matches more than one component in scope isn't counted: the scan reports why.

A `@Directive`, your repo's own or an installed library's, counts the same way wherever a template writes its selector, as an element (`<app-field>`) or an attribute (`<span appTooltip>`), with its inputs as props. An element can carry any number of directives, and each is its own use, next to the component that renders the element. A selector that only names a plain HTML element doesn't count, so `<form>` isn't a use of a directive whose selector is `form`, but `<form appForm>` is when the selector also lists `[appForm]`. Structural directives, such as `*ngIf` and `<ng-template>`, aren't counted.

A directive that only rides along on a name another class owns isn't counted either. Each name an element writes, a hyphenated tag or a selector attribute with no value, belongs to the first of these that applies:

1. The classes that take it as an input.
2. The component that matched through it.
3. Every directive that matched through it.

A native HTML attribute, such as `required`, `maxlength`, or `dir`, never makes a directive its owner, since it belongs to the element. A directive counts when it owns one of its names, or when the element binds one of its other inputs. For example:

- `<input [(ngModel)]="name">` is a use of `NgModel`. It isn't a use of `NgControlStatus` or `DefaultValueAccessor`, which Angular also applies there, nor of `RequiredValidator` when the input is also `required`.
- `<button nz-button>` is NG-ZORRO's `NzButtonComponent`, not the `NzWaveDirective` that rides along.
- `<nz-form-item>` is `NzFormItemComponent`, with `NzRowDirective` counted only when the element binds one of its inputs, such as `nzGutter`.

**Renders and rendered by:** each use counts for the component whose template contains it. A use inside an `@if`, `@for`, `@switch`, `@case`, or `@defer` block counts the same as one directly in the template, and so does a use in the `@placeholder`, `@loading`, or `@error` block of a `@defer`, or inside content projected into another component through `<ng-content>`.

**Known gaps:**

- Pipes aren't counted.
- A component created in code rather than written in a template, such as a route's `loadComponent` or `ViewContainerRef.createComponent()`, isn't counted.
- Host bindings and `hostDirectives` aren't read.
- Directives on `<ng-container>` and `<ng-template>`, such as `ngTemplateOutlet`, aren't counted.
- A directive whose selector is a global HTML attribute, such as ngx-translate's `[translate]` or a custom `[autofocus]`, only counts when the element binds another of its inputs, so `<h1 translate>KEY</h1>` isn't counted but `<h1 translate [translateParams]="p">KEY</h1>` is.

- The scan matches a component from an installed library only when the library is installed and ships Angular's compiled typings, which every library built with the Angular CLI does. Scout finds the typings through the package's `exports` (its `types` condition, or the `.d.ts` file next to the JavaScript an entry points to, as TypeScript finds them) or through its `types` or `typings` field.

  Scout reads its components, inputs, and outputs from those typings, so `<mat-card>` and `<button mat-button>` count as Angular Material's `MatCard` and `MatButton`. A library component's or directive's inputs are its declared props, as a component in your repo has, so the dashboard can show which of `MatButton`'s inputs no use sets. Scout lists each under the name a template binds, such as `matTooltipPosition` rather than the class field behind it, and marks it required when the typings say so.

  Scout reads its default from the library's shipped JavaScript: `showProgress = input(false)` gives `false`. It doesn't read the default of an input behind a getter and setter, such as `MatButton`'s `disabled`. A library component whose typings don't list all its inputs, because it's built on a base class Scout can't read or takes more inputs through host directives, has no declared props rather than a partial list.

  A library's directives, such as `<mat-error>` or `matTooltip`, count as uses of the library, and so do Angular's own, such as `NgModel` and `RouterLink`. When several of a library's entry points export the same component, Scout credits a use to the entry point your file imports from.

## AEM

The scan reads an AEM project from git: the FileVault XML and HTL its content packages hold, not a running AEM instance. Your config's `include` must name `.content.xml` files, since the scan skips files whose names start with a dot unless a pattern names them. See [Scan an AEM project](/docs/guides/scan-an-aem-project).

**Recognised:** a folder under `jcr_root/apps` whose `.content.xml` is a `cq:Component`. It's a component defined in the repo, named by its `jcr:title`, with the folder as its path. A Core Component used directly, such as `core/wcm/components/image/v3/image`, is a component of the package `com.adobe.cq/core.wcm.components`, at the version your root `pom.xml` names in `core.wcm.components.version`. The scan reads `.html` only under `jcr_root/apps` and only when it holds `data-sly-` attributes, and never reads `jcr_root/content/dam` or a file over 2 MB.

**Uses:**

- A node in exported content (under `jcr_root/content` or `jcr_root/conf`) whose `sling:resourceType` names a component. The node's own properties are its prop values: typed values such as `{Boolean}true` and `{Long}2` read as booleans and numbers, a list such as `[a,b]` as a list, and rich text or text over 80 characters as a value the use sets without listing it. Names AEM reserves, starting `jcr:`, `sling:` or `cq:`, aren't props.
- A `data-sly-resource` include in an HTL template that names a `resourceType`, as in `${'heading' @ resourceType='wknd/components/title'}`.

**Renders and rendered by:** a node's use counts for the nearest component node that holds it, passing over nodes such as a layout grid that name no component. An HTL include counts for the component whose template it's in.

**Based on:** a component whose `sling:resourceSuperType` names another, such as a proxy of a Core Component, records it as [`basedOn`](/docs/reference/artifact#components). The dashboard shows "Based on Core Teaser v2" under the component's name, and credits the Core Component with the uses of every component based on it. A page's use still counts once in the repo's total.

**Declared props:** a component's dialog fields (`name="./text"`), merged with its super types' dialogs the way AEM merges them: a field at the same place replaces the super type's, and `sling:hideResource` and `sling:hideChildren` remove fields. The default of a checkbox is its `checked` state; a default written as an expression (`${…}`) is a default the scan doesn't list. To read Core Components' dialogs, set [`aem.coreComponents`](/docs/reference/config#aem-fields) to a checkout at the version you use. Without one, a component based on a Core Component says it may take props its own dialog doesn't list.

**Known gaps:**

- A component nothing uses is left out, as in every framework.
- `data-sly-include`, `data-sly-use`, and an include whose `resourceType` isn't written literally aren't counted.
- A node whose `sling:resourceType` names no component in the project and no Core Component, such as the built-in `wcm/foundation` or a DAM type, isn't counted, and the scan doesn't report it.
- Content that lives only in a running instance, and isn't exported to the repo, isn't read.
- A dialog field included from elsewhere with `granite/ui/components/coral/foundation/include` isn't read, apart from the AEM style tab, whose only field is the reserved `cq:styleIds`.

## Web components

**Recognised:** a tag with a hyphen in its name, such as `<acme-button>`, in React JSX, a Vue template, or an Angular template. The scan counts it even though nothing imports it, and in an Angular template even when an attribute directive such as `routerLink` is on it: only a directive whose selector names the element itself, such as `mat-error`, leaves it out. Capitals don't matter: `<Acme-Button>` is the same `acme-button`. The few SVG and MathML elements with a hyphen, such as `<font-face>`, aren't counted.

**Linked to a package or your repo:** each tag belongs to one of these, in this order:

1. Your repo, when one of its files registers the tag with `customElements.define("…", …)` or `@customElement("…")`. When the registered class comes from a package, the tag belongs to that package instead.
2. The package that declares the tag, in either of two ways:
   - Its [Custom Elements Manifest](/docs/reference/glossary#custom-elements-manifest) declares the tag. The package must be installed, and its `package.json` must point at the manifest with a `customElements` field. A copy in a folder your `.gitignore` ignores, such as a build's output, doesn't count, unless the config sets [`gitignore`](/docs/reference/config#other-fields) to `false`. See [Link web components to your package](/docs/guides/link-web-components-to-your-package).
   - Its type declarations list the tag in `HTMLElementTagNameMap`, as Lit components do, and a file in your repo imports the module they describe. A side-effect import such as `import "@acme/elements/button.js"` counts, but an `import type` doesn't. Scout reads the declarations from the file the package's `exports` or `types` names, or the `.d.ts` file next to the JavaScript an import names, and from every file those import or re-export. The tag belongs to the package whose declaration file lists it.

   When two packages declare the tag, it gets no package.
3. No package, when neither applies. The tag is still counted, and the dashboard's **Type** filter shows it as **Undefined element**.

**Declared props:** a tag linked to a package gets the props that package's manifest declares for it. So does a React or Vue component from any installed package that's exported as a call whose first argument names the tag, such as `createComponent({ tagName: "acme-button", … })`. See [`declared`](/docs/reference/artifact#declared).

**Renders and rendered by:** a web component counts for the React, Vue, or Angular component whose code contains it. It renders nothing itself, because what a web component draws inside itself isn't read.

**Known gaps:**

- A package that registers its own tags when you import it, such as `import "@acme/elements"`, isn't linked to them unless its type declarations list them in `HTMLElementTagNameMap`: the scan only looks for registrations in the files it scans. Give the package a manifest.
- Scout doesn't read a manifest that no `customElements` field points at, including a `custom-elements.json` at your repo's root.
- Scout reaches type declarations only through `import` statements in your files: a dynamic `import()` or an `export … from` in your code doesn't count. It reads `HTMLElementTagNameMap` only inside a `declare global` block at the top of a declaration file, not inside a `declare module` block, and it doesn't read a file reached only through a `/// <reference>` comment.

## In all three frameworks

- The scan finds a component from a package only when the package is installed. Without it, each use of the package is [unmatched](/docs/reference/glossary#unmatched-use): the JSON keeps it with its reason, and the dashboard leaves it out.
- A capitalised tag that nothing imports or defines, such as `<Widget />`, is unmatched too.
