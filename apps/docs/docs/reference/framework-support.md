---
description: "What a Scout scan reads in React, Vue and Angular files: which files, how React, Vue, Angular and web components are recognised, whether renders and rendered by are tracked, and the known gaps."
sidebar_label: "Framework support"
---

# Framework support reference

A scan reads React, Vue and Angular. This page lists, for each, which files are read, how a [component](/docs/reference/glossary#component) is recognised, what else is recorded, and what is not found. [Web components](#web-components) such as `<acme-button>` are counted in all three. A file is only read when your config's `include` patterns match it, or when the config has no `include`; see [Config reference](/docs/reference/config).

HTML files and Lit templates are not read.

## At a glance

| | React | Vue | Angular |
| --- | --- | --- | --- |
| Files | `.tsx`, `.jsx`, `.ts`, `.js`, `.mts`, `.mjs`, `.cts`, `.cjs` | `.vue` | `.ts` component classes, and the `.html` a `templateUrl` points at |
| What is read | JSX anywhere in the file | The `<template>` and `<script>` blocks | Each `@Component` class and its template, inline or via `templateUrl` |
| Components found | Imported or locally defined components used as JSX tags, and web components | Imported components, auto-imported components, and web components | `@Component` classes matched to template elements and attribute selectors, and web components |
| Prop values | Yes | Yes | Yes |
| Events | Props named `on` plus a capital letter, such as `onClick`, unless their value is written, as in `onLabel="On"` | `@name`, `v-on:name`, and props bound with a name like `:onClick`, unless their value is written | `(name)` output bindings |
| Renders and rendered by | Yes | Yes | Yes |

Files with any other extension, such as `.html` or `.svelte`, are skipped even when `include` matches them.

*Renders and rendered by* is what the dashboard's **Composition** tab shows and what `composition` holds in the [scan file](/docs/reference/artifact#composition): which components a component's own code renders, and which components render it. [Composition](/docs/explanation/composition-and-ownership) explains it.

## React

**Recognised:** a JSX tag with a capital letter or a dot, such as `<Button>` or `<Card.Header>`, that names an imported component or one defined in the repo. Components reached through `lazy()`, through wrappers such as `memo()` and `forwardRef()`, or through an object of components are found too, and so are components passed to a function, such as `makeControl(Input)`. In the JSON, each use's [`trace`](/docs/reference/artifact#trace) records how it was reached. A lowercase tag such as `<div>` is ignored unless it is a [web component](#web-components).

**Renders and rendered by:** each use counts for the component whose code contains it, so a `ProductCard` that renders a `Button` shows up on both. A file that defines several components records each one separately.

**Known gaps:**

- A tag that renders a component received as a prop, a function parameter or the result of a hook from a package is not counted. The scan reports [`late-bound-render`](/docs/reference/diagnostics#late-bound-render).

## Vue

**Recognised:** each `.vue` file is itself a component, named by the `name` in `defineOptions()` or `export default`, or else by its file name (`line-item.vue` is `LineItem`). In its template:

- A tag that matches a script import, written either way (`<LineItem>` or `<line-item>`), is that component.
- A tag that matches an auto-imported component is that component. The list of auto-imports is the first of these files, in the folder that holds your config, that lists any:
  - `.nuxt/components.d.ts` or `.nuxt/types/components.d.ts`, which Nuxt writes. Run `nuxt prepare` before scanning so they exist.
  - `components.d.ts` or `src/components.d.ts`, which `unplugin-vue-components` writes. Its resolvers list library components there too, so with Element Plus's resolver `<el-button>` is Element Plus's `ElButton`.

  A `GlobalComponents` declaration you write yourself at one of these paths is read the same way.
- Any other tag with a hyphen, such as `<acme-button>`, is counted as a [web component](#web-components).
- Vue's built-in tags, such as `<Transition>` and `<component>`, are ignored, and so are plain HTML tags such as `<div>`.

**Renders and rendered by:** every tag in a file's template counts for that file's component, however deeply it is nested.

**Declared props:** a component from an installed package gets the props its `props` option declares, read from the package's ES module build, so the dashboard can show which of them no use passes. Props a helper builds from more than one argument aren't read, and neither is a CommonJS build. See [`declared`](/docs/reference/artifact#declared). A use's `@close` passes a declared `onClose`, as Vue compiles it, for a component from a package or from the repo. See [Prop values at one place](/docs/reference/artifact#occurrence-props).

**Known gaps:**

- Components registered globally and missing from the list of auto-imports, for example with `app.component()`, are not matched to their definition. Written with a capital letter (`<PromoBanner>`), the tag is an [unmatched use](/docs/reference/glossary#unmatched-use). Written with a hyphen (`<promo-banner>`), it is counted as a web component with no package, which the dashboard's **Type** filter shows as **Undefined element**. Import the component in the file's script to have it matched.
- A list of auto-imports at any other path is not read, for example when `unplugin-vue-components`'s `dts` option writes it to `types/components.d.ts`. Set `dts` to `true` or `src/components.d.ts` to have it read.
- A component the file's own script declares, such as `const LazyPanel = defineAsyncComponent(() => import("./Panel.vue"))`, is not counted, written either way (`<LazyPanel>` or `<lazy-panel>`). Declare it in a file of its own and import it to have it matched. A component registered in `components:` under a name other than its import's isn't counted either.

## Angular

Requires `@angular/compiler` installed in the repo being scanned: Scout uses that repo's own copy, not a bundled one, so a scan sees exactly what your own build does. Without it installed, Angular components are still counted, but their templates aren't read, so the components they use aren't found; the scan reports why (see [`angular-compiler-missing`](/docs/reference/diagnostics#angular-compiler-missing)). Supported from Angular 19 on.

**Recognised:** a class decorated with `@Component`, matched against a template element or attribute selector such as `<app-button>` or `button[app-icon-button]`. A component is in scope for a standalone component's template (the default from Angular 19 on) when it's listed in that component's `imports`, directly or inside a `const` array listed there (such as `imports: [SHARED_IMPORTS]` or `[...SHARED_IMPORTS]`, including arrays imported from other files and nested arrays); for a non-standalone component, through an `NgModule`'s `declarations` and `exports`. Both inline templates and a `templateUrl` file are read, whichever API a component's inputs and outputs use: `@Input()`/`@Output()` decorators, or the `input()`/`output()`/`model()` signal functions — `model()`'s matching `<name>Change` output included. A selector that requires an attribute's value, such as `button[type=submit]` or `input:not([type=checkbox])`, is matched against the value the template writes; a bound attribute (`[type]="t"`) has no value until the app runs, so it never meets one. An element that matches more than one component in scope isn't counted: the scan reports why.

A `@Directive`, your repo's own or an installed library's, counts the same way wherever a template writes its selector, element (`<app-field>`) or attribute (`<span appTooltip>`), with its inputs as props. An element can carry any number of directives, and each is its own use, next to the component that renders the element. A selector that only names a plain HTML element doesn't count, so `<form>` isn't a use of a directive whose selector is `form`, but `<form appForm>` is when the selector also lists `[appForm]`. Structural directives (`*ngIf`, `<ng-template>`) aren't counted.

A directive that only rides along on a name another class owns isn't counted either. Each name an element writes, a hyphenated tag or a selector attribute with no value, belongs to the classes that take it as an input; failing that, to the component that matched through it; failing that, to every directive that did. A native HTML attribute (`required`, `maxlength`, `dir`) never makes a directive its owner, since it belongs to the element. A directive counts when it owns one of its names, or when the element binds one of its other inputs. So `<input [(ngModel)]="name">` is a use of `NgModel`, not of `NgControlStatus` or `DefaultValueAccessor`, which Angular also applies there, nor of `RequiredValidator` when the input is also `required`; `<button nz-button>` is NG-ZORRO's `NzButtonComponent`, not the `NzWaveDirective` that rides along; and `<nz-form-item>` is `NzFormItemComponent`, with `NzRowDirective` counted only when the element binds one of its inputs, such as `nzGutter`.

**Renders and rendered by:** each use counts for the component whose template contains it, found inside `@if`/`@for`/`@switch`/`@case`/`@defer` (and its `@placeholder`/`@loading`/`@error`) blocks the same as directly in the template, and inside content projected into another component (`<ng-content>`).

**Known gaps:**

- Pipes aren't counted.
- A component created in code rather than written in a template — a route's `loadComponent`, or `ViewContainerRef.createComponent()` — isn't counted.
- Host bindings and `hostDirectives` aren't read.
- Directives on `<ng-container>` and `<ng-template>`, such as `ngTemplateOutlet`, aren't counted.
- A directive whose selector is a global HTML attribute, such as ngx-translate's `[translate]` or a custom `[autofocus]`, only counts when the element binds another of its inputs, so `<h1 translate>KEY</h1>` isn't counted but `<h1 translate [translateParams]="p">KEY</h1>` is.

- A component from an installed library is matched only when the library is installed and ships Angular's compiled typings, which every library built with the Angular CLI does. The typings are found through the package's `exports` (its `types` condition, or the `.d.ts` file next to the JavaScript an entry points to, as TypeScript finds them) or its `types`/`typings` field. Scout reads its components, inputs and outputs from those typings, so `<mat-card>` and `<button mat-button>` count as Angular Material's `MatCard` and `MatButton`. A library component's or directive's inputs are its declared props, as a component in your repo has, so the dashboard can show which of `MatButton`'s inputs no use sets. Each is listed under the name a template binds, such as `matTooltipPosition` rather than the class field behind it, and is marked required when the typings say so. Its default is read from the library's shipped JavaScript: `showProgress = input(false)` gives `false`, while an input behind a getter and setter, such as `MatButton`'s `disabled`, is left unread. A library component whose typings don't list all its inputs, because it's built on a base class Scout can't read or takes more inputs through host directives, has no declared props rather than a partial list. A library's directives, such as `<mat-error>` or `matTooltip`, count as uses of the library, Angular's own included (`NgModel`, `RouterLink`). When several of a library's entry points export the same component, a use is credited to the entry point your file imports from.

## Web components

**Recognised:** a tag with a hyphen in its name, such as `<acme-button>`, in React JSX, a Vue template or an Angular template. It is counted even though nothing imports it, and in an Angular template even when an attribute directive such as `routerLink` is on it: only a directive whose selector names the element itself, such as `mat-error`, leaves it out. Capitals don't matter: `<Acme-Button>` is the same `acme-button`. The few SVG and MathML elements with a hyphen, such as `<font-face>`, are not counted.

**Linked to a package or your repo:** each tag belongs to one of these, in this order:

1. Your repo, when one of its files registers the tag with `customElements.define("…", …)` or `@customElement("…")`. When the registered class is imported from a package, the tag belongs to that package instead.
2. The package that declares the tag, in either of two ways:
   - Its [Custom Elements Manifest](/docs/reference/glossary#custom-elements-manifest) declares the tag. The package must be installed, and its `package.json` must point at the manifest with a `customElements` field. A copy in a folder your `.gitignore` ignores, such as a build's output, doesn't count, unless the config sets [`gitignore`](/docs/reference/config#other-fields) to `false`. See [Link web components to your package](/docs/guides/link-web-components-to-your-package).
   - Its type declarations list the tag in `HTMLElementTagNameMap`, as Lit components do, and a file in your repo imports the module they describe. A side-effect import such as `import "@acme/elements/button.js"` counts; an `import type` doesn't. The declarations are read from the file the package's `exports` or `types` names, or the `.d.ts` file next to the JavaScript an import names, and from every file those import or re-export. The tag belongs to the package whose declaration file lists it.

   When two packages declare the tag, it gets no package.
3. No package, when neither applies. The tag is still counted, and the dashboard's **Type** filter shows it as **Undefined element**.

**Declared props:** a tag linked to a package gets the props that package's manifest declares for it. So does a React or Vue component from any installed package that's exported as a call whose first argument names the tag, such as `createComponent({ tagName: "acme-button", … })`. See [`declared`](/docs/reference/artifact#declared).

**Renders and rendered by:** a web component counts for the React, Vue or Angular component whose code contains it. On its **Composition** tab it renders nothing, because what a web component draws inside itself isn't read.

**Known gaps:**

- A package that registers its own tags when you import it, such as `import "@acme/elements"`, isn't linked to them unless its type declarations list them in `HTMLElementTagNameMap`: the scan only looks for registrations in the files it scans. Give the package a manifest.
- A manifest that no `customElements` field points at is not read, including a `custom-elements.json` at your repo's root.
- Type declarations are reached only through `import` statements in your files: a dynamic `import()` or an `export … from` in your code doesn't count. `HTMLElementTagNameMap` is read only inside a `declare global` block at the top of a declaration file, not inside a `declare module` block, and a file reached only through a `/// <reference>` comment isn't read.

## In all three frameworks

- A component from a package is found only when the package is installed. Without it, each use of the package is [unmatched](/docs/reference/glossary#unmatched-use): the JSON keeps it with its reason, and the dashboard leaves it out.
- A capitalised tag that nothing imports or defines, such as `<Widget />`, is unmatched too.
