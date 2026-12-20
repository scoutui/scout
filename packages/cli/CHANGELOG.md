# @scoutui/cli

## 0.8.1

### Patch Changes

- [#338](https://github.com/scoutui/scout/pull/338) [`c6e3971`](https://github.com/scoutui/scout/commit/c6e3971b8a56161e9e456c213e45db0fbe62ed2d) Thanks [@siggerzz](https://github.com/siggerzz)! - Uses of `React.Fragment` and `React.Suspense` through React's default import (`import React from "react"`) now count with `Fragment` and `Suspense`. The scan used to list them as separate components, `react.Fragment` and `react.Suspense`. Charts of `Fragment` and `Suspense` can jump at the next scan. The total number of uses stays the same.

## 0.8.0

### Minor Changes

- [#300](https://github.com/scoutui/scout/pull/300) [`4a03bff`](https://github.com/scoutui/scout/commit/4a03bff37b2e03f742346e6d17f5f7253703d903) Thanks [@siggerzz](https://github.com/siggerzz)! - A Vue component from an installed package now gets declared props from its package's TypeScript declarations when its `props` option can't be read, as for React components. Its `declared.source` is `"types"`. That covers libraries whose props option a helper builds, such as antdv-next's `mergeDefaults(…)` and ant-design-vue's `initDefaultProps(…)`, and components with no `props` option, such as icons a factory makes.

  - **What's read:** names and `required`, from the component's type as Vue's `defineComponent`, `tsc` and `vue-tsc` write it: a setup-function component, an options-API component, a single-file component, including one wrapped by an install helper such as `withInstall(…)`, and a functional or generic component. Defaults stay unread, so a prop no use passes shows as possibly unused, never as unused.
  - **What's left out:** the props Vue gives every component, such as `class` and `style`, unless the component's props declare them too, and the listener of each event it emits, such as `onClick` for `click`, as for a `props` option. A listener the component declares as a prop and doesn't emit, such as `onClose`, is listed.
  - **Names:** a kebab-case prop is listed under the camelCase name Vue gives it, so typings that declare both `stroke-width` and `strokeWidth` give one prop.

  As for other Vue components with declared props, a template's kebab-case attribute on one of these components is recorded under the prop it sets, so `html-type` is recorded as `htmlType`, and a use's `@close` as a declared `onClose` prop.

### Patch Changes

- [#298](https://github.com/scoutui/scout/pull/298) [`44780fb`](https://github.com/scoutui/scout/commit/44780fb0078182a37ad89d64a90dbf48773facb8) Thanks [@siggerzz](https://github.com/siggerzz)! - A component from a Vue library, such as Element Plus or Naive UI, is now labelled Vue in the scan file when a `.ts` or `.js` file renders it, for example through `h()`, rather than React. The scan reads a library component's framework from the library's `package.json`: the one of `react`, `vue`, or `@angular/core` it depends on. When the library's `package.json` names none of them, a component that a `.ts` or `.js` file uses first takes the framework the app's own `package.json` names.

- [#301](https://github.com/scoutui/scout/pull/301) [`24ccd51`](https://github.com/scoutui/scout/commit/24ccd51837ce3e24a4137f3781caa7f7cce17ce7) Thanks [@siggerzz](https://github.com/siggerzz)! - On a Vue component with declared props, a listener passed as a prop that the component doesn't declare is now recorded as the event it binds, so the dashboard's Usage tab lists it under Events rather than Attributes. `h(Modal, { onOk })` in a script file and `:on-ok` in a template record the event `ok`, the same as `@ok`. `onRowClick` records `row-click`, `onUpdate:open` records `update:open`, and `onClickOnce` records `click.once`, as `@click.once` does. A use that writes both `@ok` and `onOk` records `ok` once. A listener the component declares as a prop, such as `onClose`, stays a prop, and a component with no declared props records every prop as written, as before.

## 0.7.1

### Patch Changes

- [#280](https://github.com/scoutui/scout/pull/280) [`283b7a2`](https://github.com/scoutui/scout/commit/283b7a2246f063f2f4a2a550762810f299bc792c) Thanks [@siggerzz](https://github.com/siggerzz)! - A field that a package's element sets with one of Lit's query decorators, such as `@query("input")` or `@queryAssignedElements()`, is no longer listed as a declared prop when the package's JavaScript imports the decorator from Lit. When the Custom Elements Manifest didn't mark such a field `private` or `protected`, the dashboard could list it as unused or possibly unused.

- [#280](https://github.com/scoutui/scout/pull/280) [`283b7a2`](https://github.com/scoutui/scout/commit/283b7a2246f063f2f4a2a550762810f299bc792c) Thanks [@siggerzz](https://github.com/siggerzz)! - An event in a React wrapper's `events` object, such as `onPress` in `createComponent({ tagName: "acme-button", events: { onPress: "press" } })`, is now written with `hasDefault: false`. Before, its default was unread, so an event no use binds showed as possibly unused even when Scout sees every use in full. It now shows as unused.

## 0.7.0

### Minor Changes

- [#264](https://github.com/scoutui/scout/pull/264) [`1215d31`](https://github.com/scoutui/scout/commit/1215d3160042a6caaf3c939376431871890698d3) Thanks [@nhunsaker](https://github.com/nhunsaker)! - An Angular component or directive from an installed library, such as Angular Material's `MatButton` or `matTooltip`, now carries its inputs as declared props in the scan, the way a component in your repo does. The dashboard can now show which of a library component's inputs no use sets. Each input is listed under the name a template binds, and is marked required when the library's typings say so. Its `declared.source` is `"metadata"`: the compiled Angular metadata in the library's typings.

- [#273](https://github.com/scoutui/scout/pull/273) [`676092a`](https://github.com/scoutui/scout/commit/676092ad4ac442ae8be4b1d7ed4b2b516fc5fde7) Thanks [@nhunsaker](https://github.com/nhunsaker)! - An installed Angular library's inputs now carry their defaults, read from the class in the library's shipped JavaScript (its FESM build), as a React package's props already do. A signal input gives its first argument (`input(false)` gives `false`), `input()` and `input.required()` give none, and a decorator input gives the value its field or constructor sets. An input behind a getter and setter, as Angular Material's `disabled` is, stays unread, and so does any input when the class's base can't be read.

- [#254](https://github.com/scoutui/scout/pull/254) [`afec576`](https://github.com/scoutui/scout/commit/afec5769fbe9774a6b6d732e677960e8d006bbf4) Thanks [@siggerzz](https://github.com/siggerzz)! - The scan file now says whether each declared prop has a default. A default that isn't a literal, such as `icon = defaultIcon` or `items = () => []`, is written as `hasDefault: true`, with `defaultRef: "defaultIcon"` when it names a variable or a dotted path. A prop with no default is written as `hasDefault: false`. Before, both looked the same. A literal default is still written as `default`. A default the scan can't read, such as an Angular setter input or Vue `withDefaults` with a variable, has none of the three fields. The scan also reads Angular input defaults (`@Input() size = "md"`, `input("md")` and `model(0)`) for the first time. The scan format version doesn't change, and older dashboards ignore the new fields.

- [#261](https://github.com/scoutui/scout/pull/261) [`27daead`](https://github.com/scoutui/scout/commit/27daeadea9f391128ec137cc91f284035a8af317) Thanks [@siggerzz](https://github.com/siggerzz)! - A React component from an installed package now gets declared props from its `propTypes`, read from the package's ES module build, as for a component in your repo. That covers in-house JavaScript design systems published as packages, and libraries such as MUI. Its `declared.source` is `"propTypes"`. A component with no `propTypes` still gets none, and so does one from a CommonJS-only build or a class compiled to a function.

  Two changes apply to components in your repo too:

  - `propTypes` behind a production check, as in `process.env.NODE_ENV !== "production" ? {…} : {}`, are read.
  - A component with `propTypes` whose parameter isn't destructured gets its defaults from the first `const {…} = props` in its body. Before, its props read as having no default, so one no use passed could show as unused.

- [#262](https://github.com/scoutui/scout/pull/262) [`08e0de5`](https://github.com/scoutui/scout/commit/08e0de53cb911910c059dfdf9ab22c860acbbcf7) Thanks [@siggerzz](https://github.com/siggerzz)! - A React component from an installed package that ships TypeScript declarations now gets declared props from them, when the package's Custom Elements Manifest or `propTypes` give none. That covers libraries such as Radix UI. Its `declared.source` is `"types"`.

  - **Which props:** only props declared in the component's own package, or in another package of the same npm scope, are listed, with `required` from `?`. Props from anywhere else, such as the HTML attributes and `children` from `@types/react`, set `hasRest` instead. `key` and `ref` are never listed.
  - **Defaults** come from the destructure of the component's props in the package's ES module build. A prop it doesn't name keeps its default unread, so the dashboard can show it as possibly unused but not as unused.
  - **TypeScript versions:** the declarations are read with your repo's own `typescript`, from 5.0 to 6.x. TypeScript 7 offers its checker only through an API that's still unstable, so it isn't read yet; when you install `@typescript/typescript6` beside it, that's used instead.
  - **When declarations go unread:** without `typescript` installed, they aren't read. If it's another version or fails on them, the scan reports a `typings-not-read` warning.

  Two changes reach other components too:

  - A component wrapped in `forwardRef` or `memo` imported under another name, as in `import { forwardRef as $r$forwardRef } from "react"`, is read, in your repo as well as in packages.
  - A package export that's a variable set to another component's name, as in `const Root = Dialog`, is followed to that component, for `propTypes` too.

- [#268](https://github.com/scoutui/scout/pull/268) [`a8026b3`](https://github.com/scoutui/scout/commit/a8026b3ecb855b297e653d27451766350c70ba7a) Thanks [@siggerzz](https://github.com/siggerzz)! - A Vue component from an installed package now gets declared props from its `props` option, read from the package's ES module build, when the package's Custom Elements Manifest gives none. That covers libraries whose build keeps each component's props as an object, such as reka-ui, Element Plus and Naive UI. Its `declared.source` is `"propsOption"`.

  - **What's read:** names, `required` and defaults, as for `defineProps({…})` in your repo. The option can be an object, a variable, a call with no arguments to a function that returns one (`cardProps()`), or an object passed as a call's only argument (`buildProps({…})`), and its spreads are followed. A component passed to an install helper, as in `withInstall(Button)`, is followed to its options.
  - **What stays unread:** a default a helper call may add, so a prop with no `default` inside `buildProps({…})` can show as possibly unused but not as unused, and the defaults of props before a spread the scan can't follow. Such a spread, `mixins` and `extends` set `hasRest`.
  - **Listeners:** a prop named like `onClose` is listed with its default unread, since a use can pass it through `v-on="…"`, which the scan can't read.
  - Props a helper builds from more than one argument, as in `initDefaultProps(buttonProps(), {…})`, aren't read, and neither is a CommonJS build.

  A quoted key, such as `"icon-position"`, is listed under the camelCase name Vue gives it. As for components in your repo, a use that writes `icon-position` is then recorded as `iconPosition`.

- [#256](https://github.com/scoutui/scout/pull/256) [`7a95a3f`](https://github.com/scoutui/scout/commit/7a95a3ff7f7553bcc14493b66540e586812edd25) Thanks [@siggerzz](https://github.com/siggerzz)! - Components from installed packages now have declared props when the package ships a Custom Elements Manifest. A tag attributed to a package gets the props the package's manifest declares for its element: its public fields and attributes, including those of superclasses and mixins declared in the same manifest, with the defaults the manifest records. A React or Vue component from the package gets the same props when the package exports it as a call that names the tag, such as `createComponent({ tagName: "acme-button", … })`, and a React component's `events` keys are declared props too. Both are read from the install the component's `version` comes from, and `declared.source` is `"manifest"`. A use of a tag that writes an attribute whose field has another name, such as `full-width` for `fullWidth`, is now recorded under the field's name. A prop the manifest gives no default has no default fields, so the dashboard can show it as possibly unused but not as unused. The scan format version doesn't change.

- [#274](https://github.com/scoutui/scout/pull/274) [`cef78a9`](https://github.com/scoutui/scout/commit/cef78a9f8dcc8e5a855ee0120dd8eee015a17d14) Thanks [@siggerzz](https://github.com/siggerzz)! - The scan now finds more of an installed package's files, so more package components get their declared props and their `version`:

  - A package is looked up from the first file that uses it and can reach an install. A workspace package that gets a library through another one's re-export no longer leaves all the library's components without a version or declared props.
  - A package's JavaScript is found with `oxc-resolver`. A deep import of a folder, such as `naive-ui/es/card`, finds its `index.mjs`, a fallback array in `exports` is read, and of the `import`, `module` and `default` conditions, the one the package lists first is taken, with `require` and `node` only as a last resort. So virtua's `WindowVirtualizer` is read from its ES module build rather than its CommonJS one.
  - A package's TypeScript declarations are also found through an `exports` condition object with no `.` key, as react-turnstile ships, a fallback array, and a subpath with a dot in its name, such as `react-date-picker/dist/entry.nostyle`.

  The CLI now installs `oxc-resolver`, which has a native build for every platform `oxc-parser` supports except 32-bit Windows, where the CLI no longer starts.

- [#248](https://github.com/scoutui/scout/pull/248) [`968337c`](https://github.com/scoutui/scout/commit/968337c1e96fe379cad69558b1d4a10f6c63ee59) Thanks [@nhunsaker](https://github.com/nhunsaker)! - A React component's `propTypes` and `defaultProps`, assigned at module level or as `static` fields of a class, are now read as its declared props. Its props are the names it destructures plus the keys of `propTypes`, so a component that takes `props` without destructuring now has declared props too. `.isRequired` marks a prop required, and a `defaultProps` value is its default when the destructure doesn't set one, written the same way as other defaults (`default`, or `hasDefault` and `defaultRef`). A prop that a fully read `defaultProps` doesn't name has `hasDefault: false`. When `defaultProps` can't be read in full, such as an imported object or a spread, the props it could set are left unread. React 19 ignores `defaultProps` on function components, so when React 19 or later is installed their `defaultProps` give `hasDefault: false`, and when the scan can't find the React version, the props `defaultProps` names are left unread. Class components keep their defaults. In JavaScript repos that use `propTypes`, more components have declared props, and the unused-props counts change to match.

- [#257](https://github.com/scoutui/scout/pull/257) [`4f8cef2`](https://github.com/scoutui/scout/commit/4f8cef2c56626391398a1e641bbb66e3bbc4474b) Thanks [@siggerzz](https://github.com/siggerzz)! - When a package's Custom Elements Manifest doesn't record a prop's default, the scan now reads it from the element's shipped JavaScript class: the class a React or Vue wrapper's `elementClass` names, or for a tag the class the package's main entry exports. A literal that a field or the top of the constructor assigns, directly or from a key of an object literal (`this.size = defaults.size`), is the default, and another value gives `hasDefault: true`. A prop that nothing in the class or the classes it extends assigns, and that has no getter or setter, gets `hasDefault: false` when every class up to `HTMLElement` can be read, so the dashboard can show it as unused. Anything else stays unread. Minified literals are now read as values everywhere, including in components defined in the repo: `!0` and `!1` as `true` and `false`, `-1` as `-1`, and `void 0` as no default. Before, `size = -1` was written as `hasDefault: true`, and it's now `default: -1`.

### Patch Changes

- [#247](https://github.com/scoutui/scout/pull/247) [`019b162`](https://github.com/scoutui/scout/commit/019b162295f49d5377f4b2bda23b6b0f6730481c) Thanks [@nhunsaker](https://github.com/nhunsaker)! - A render call in a `.js` or `.ts` file is now counted as a use. `createElement(Card, { size: "sm" })` with `createElement` from `react`, and `h(Card, { size: "sm" })` with `h` from `vue` (or `vue-demi`), pass `size` to `Card` the same way `<Card size="sm" />` does. Before, a prop passed only this way, such as one passed from a Vue composable, showed as never passed. Props passed as anything other than an object literal, such as `h(Card, props)`, are recorded as `...rest`, the same as `v-bind="props"`.

- [#271](https://github.com/scoutui/scout/pull/271) [`fce9540`](https://github.com/scoutui/scout/commit/fce9540e042cbbe725a038e4526a4af7b983c7c5) Thanks [@siggerzz](https://github.com/siggerzz)! - A Vue use's listener now counts as passing the prop its component declares for it, as Vue passes it: `@close` on a component that declares `onClose` is recorded as an `onClose` prop, and `@row-click` as `onRowClick`. So the dashboard no longer lists such a prop as unused or possibly unused when a use writes its event. This covers components from your repo, and packages that declare their listeners as props, such as Naive UI, where `@update:value` passes `onUpdate:value`. Among the component's events, the listener is counted under the prop's name, such as `onClose` rather than `close`.

## 0.6.0

### Minor Changes

- [#246](https://github.com/scoutui/scout/pull/246) [`ceac54a`](https://github.com/scoutui/scout/commit/ceac54a1fa99c9f06c1302d1e5d375efa4daa01b) Thanks [@siggerzz](https://github.com/siggerzz)! - A use through a wrapper that may pass the component props the use doesn't write, such as `connect(mapState)(Counter)` or a wrapper the scan can't read, now marks its `hoc` trace step with `mayAddProps: true`. A wrapper that passes props through unchanged, such as `memo` or `forwardRef`, doesn't get the mark. The dashboard doesn't read it yet; it's what will let it say "can't tell" instead of "never passed" for the props such a wrapper supplies.

### Patch Changes

- [#244](https://github.com/scoutui/scout/pull/244) [`1faf6c0`](https://github.com/scoutui/scout/commit/1faf6c0e9bee636df04d3925fbbbd49dea69cc41) Thanks [@siggerzz](https://github.com/siggerzz)! - A Vue prop written in kebab case now counts as the camelCase prop the component declares: `<Card is-preview />` passes `isPreview`, and is recorded under that name. Before, `isPreview` showed as never passed and `is-preview` as undeclared. An attribute the component doesn't declare keeps its written name. `v-model` on a component now counts as passing `modelValue`, and `v-model:open` as passing `open`. Props declared with `defineModel()` are now read as declared props.

## 0.5.1

### Patch Changes

- [#231](https://github.com/scoutui/scout/pull/231) [`9c1daa6`](https://github.com/scoutui/scout/commit/9c1daa6964009aa010c74fc1f8c77fb8d44e98cb) Thanks [@nhunsaker](https://github.com/nhunsaker)! - Content between a React component's tags now counts as passing its `children` prop, so `<Button>Save</Button>` is a use that sets `children`, just as `<Button children="Save" />` is. Before, only attributes counted, and a component that declares `children` showed it as never passed. The content is recorded as a variable or expression, not as a written value. A custom element's content fills its slots, so it still sets no `children`.

## 0.5.0

### Minor Changes

- [#208](https://github.com/scoutui/scout/pull/208) [`33d08c9`](https://github.com/scoutui/scout/commit/33d08c9510b0b82dec1385ad5f1d16860ca2a14a) Thanks [@nhunsaker](https://github.com/nhunsaker)! - Angular directives are now counted wherever a template writes their selector, your repo's own and installed libraries' alike (Angular Material and Angular's own included), so Angular usage numbers go up. A directive that only rides along on a name another class owns, such as `NgControlStatus` on `ngModel`, isn't counted.

- [#210](https://github.com/scoutui/scout/pull/210) [`25e5b6d`](https://github.com/scoutui/scout/commit/25e5b6dc2caa47c9358c1057e78f72a2257ee65f) Thanks [@siggerzz](https://github.com/siggerzz)! - A web component now belongs to the package whose type declarations list its tag in `HTMLElementTagNameMap`, when a file in the repo imports the module they describe. Before, a tag from a package that ships TypeScript types but no Custom Elements Manifest, such as `<icon-close>` after `import "@acme/icons/dist/IconClose.js"`, was an Undefined element. Side-effect imports count; `import type` doesn't. The scan file records this as a new evidence `source`, `tag-map`. When it names a different package from a manifest that declares the same tag, the tag is a conflict, as it is between two manifests.

  Angular components from an installed library are also found in three more places, as TypeScript finds their typings: the `.d.ts` file beside a package's `main` when it has no `types` field, the `.d.ts` file beside a deep import such as `@acme/ui/dist/button.js` when the package has no `exports`, and a re-export written with a `.ts` extension.

### Patch Changes

- [#199](https://github.com/scoutui/scout/pull/199) [`af2626e`](https://github.com/scoutui/scout/commit/af2626e1f07c3a00e395c366656fbed94ecc8ac3) Thanks [@nhunsaker](https://github.com/nhunsaker)! - An Angular component's `imports` can now name a constant that holds a list of imports, such as `imports: [ExampleButtonImports]` or `imports: [...SHARED_IMPORTS]`, where `export const ExampleButtonImports = [ExampleButton] as const` is declared in another file. The scan follows the constant (through spreads, nested arrays and files that re-export it) to what it holds, so the template only matches the components that list brings in. Before, such an entry made the scan treat every component in the repo as in scope, which reported elements as matching more than one component (`angular-selector-ambiguous`) and left their uses out. When part of a list still can't be read, the components it names are matched first, and the rest of the repo is only searched for an element none of them match. A constant an installed package exports counts as a part that can't be read, since its typings don't list what it holds.

- [#198](https://github.com/scoutui/scout/pull/198) [`355f88d`](https://github.com/scoutui/scout/commit/355f88d12ad6940644ca375465f6552ae96d7217) Thanks [@nhunsaker](https://github.com/nhunsaker)! - Angular components from an installed library are now found when the library's modules are listed only in a shared constant, such as `export const SHARED_ZORRO_MODULES = [NzButtonModule, ...]` in a file with no `@Component` or `@NgModule`, that a component or module lists in its `imports`. The scan follows the constant the same way it reads the template's scope, so only libraries a component can actually use are read. Before, the scan never read those libraries, so their elements were counted as custom elements (tags) instead of the library's components.

- [#217](https://github.com/scoutui/scout/pull/217) [`1b1caae`](https://github.com/scoutui/scout/commit/1b1caae6d61d60bce423e037161c0546d34f6c03) Thanks [@nhunsaker](https://github.com/nhunsaker)! - An Angular directive no longer counts just because it takes a native HTML attribute as an input: `RequiredValidator`, `MaxLengthValidator` and the like on `<input required maxlength="20" [(ngModel)]="name">`, or CDK's `Dir` on a plain `dir="rtl"`, ride along on the element the way `NgControlStatus` does.

- [#197](https://github.com/scoutui/scout/pull/197) [`4fce69e`](https://github.com/scoutui/scout/commit/4fce69e33fcbdaee771c8a6e8f94bd81b87bfc2d) Thanks [@nhunsaker](https://github.com/nhunsaker)! - An Angular library component that a package exports under two names, such as `NgIcon` and `NgIcon as NgIconComponent`, is now counted as one component instead of making every element that uses it ambiguous. Scout reports it under the name your file imports, otherwise under the name the library declares the class with. Before, each such element produced an `angular-selector-ambiguous` warning and its uses weren't counted.

- [#216](https://github.com/scoutui/scout/pull/216) [`a53f140`](https://github.com/scoutui/scout/commit/a53f140ed12147e1d5a64b6bb278cec8efb282a6) Thanks [@nhunsaker](https://github.com/nhunsaker)! - An Angular selector that requires an attribute's value, such as `button[type=submit]` or `input[type=checkbox][required]`, now matches an element written with that value. Before, it never matched, so those components and directives were missed, and a selector that excludes a value (`input:not([type=checkbox])`) matched every value.

- [#195](https://github.com/scoutui/scout/pull/195) [`f919d8f`](https://github.com/scoutui/scout/commit/f919d8f3814b058fdc3bd86b891e3d976461ddb3) Thanks [@nhunsaker](https://github.com/nhunsaker)! - An installed Angular library whose `package.json#exports` points at JavaScript files with no `types` condition, such as `@ionic/angular` (`".": "./dist/standalone/index.js"`), now has its components read from the `.d.ts` file next to each target, the way TypeScript finds them. Before, the scan treated the library as having no typings, so all of its elements (every `<ion-*>` tag) were listed as custom elements instead of the library's components.

## 0.4.1

### Patch Changes

- [#193](https://github.com/scoutui/scout/pull/193) [`103a46c`](https://github.com/scoutui/scout/commit/103a46cad3398352a3bef8c31b834abedb323701) Thanks [@siggerzz](https://github.com/siggerzz)! - Imports through a workspace package's `exports` subpath that lists conditions, such as `"./constants": { "types": "./src/constants/index.ts", "default": "./dist/constants/index.mjs" }`, now resolve to the file the first existing condition names. Before, the scan skipped these subpaths. A component imported this way is now listed as defined in your repo, at the file that declares it, rather than as a package export with no file. A value that isn't a component, such as a constant passed to a hook, is no longer reported as a component.

## 0.4.0

### Minor Changes

- [#177](https://github.com/scoutui/scout/pull/177) [`c687300`](https://github.com/scoutui/scout/commit/c687300ec1d26fade6adbe4e2ea8ace955594331) Thanks [@nhunsaker](https://github.com/nhunsaker)! - Angular scans now count components from installed libraries, such as Angular Material, read from the compiled typings every Angular library ships: `<mat-card>` and `<button mat-button>` count as `MatCard` and `MatButton` with their inputs and outputs. A library's directives, such as `<mat-error>`, are no longer counted as web components.

- [#176](https://github.com/scoutui/scout/pull/176) [`6a3e1bb`](https://github.com/scoutui/scout/commit/6a3e1bb07ccb6638e52c5793efeaf52c89bb54e8) Thanks [@nhunsaker](https://github.com/nhunsaker)! - The CLI now scans Angular repos, alongside React and Vue. It reads `@Component` classes and their templates (inline or `templateUrl`), matching elements and attribute selectors to standalone `imports` or `NgModule` declarations, and reads inputs and outputs from both the decorator and signal APIs. It uses the scanned repo's own `@angular/compiler`, so install your dependencies before scanning an Angular repo running Angular 19 or later. Upload Angular scans to a dashboard from the same release or later: earlier dashboards don't recognise Angular components.

## 0.3.5

### Patch Changes

- [#156](https://github.com/scoutui/scout/pull/156) [`0d83505`](https://github.com/scoutui/scout/commit/0d8350500b211450a2d487d3da880103674994e7) Thanks [@siggerzz](https://github.com/siggerzz)! - When the dashboard rejects `SCOUTUI_TOKEN`, the error now says to get a new token from the repo's Settings page on the dashboard, where each repo's CI upload token is made.

## 0.3.4

### Patch Changes

- [#148](https://github.com/scoutui/scout/pull/148) [`d4a161f`](https://github.com/scoutui/scout/commit/d4a161f9b7c46587107540ae06911214cd02fdda) Thanks [@siggerzz](https://github.com/siggerzz)! - A copy of a package in a folder your `.gitignore` ignores, such as a build's output in `.output/` or `storybook-static/`, no longer counts when a scan works out which package a web component belongs to. Before, such a copy could give a tag the wrong version, or make it read as claimed by two packages. Setting `gitignore` to `false` in the config reads those folders again.

## 0.3.3

### Patch Changes

- [#126](https://github.com/scoutui/scout/pull/126) [`7d48cf7`](https://github.com/scoutui/scout/commit/7d48cf7246bcef0c31b64531e213ab3b8188468e) Thanks [@siggerzz](https://github.com/siggerzz)! - `scout scan --debug` now says it counts uses of components passed in as a prop or argument, as in **41 uses of components passed in as a prop or argument weren't counted**, instead of calling each one a component.

- [#145](https://github.com/scoutui/scout/pull/145) [`041fea3`](https://github.com/scoutui/scout/commit/041fea3042bfd056767f00752c1694b23122c4ff) Thanks [@siggerzz](https://github.com/siggerzz)! - The npm package is now published with provenance, so its page on npmjs.com shows the commit and workflow that built it. Each CLI release on GitHub also carries the package and its build provenance.

- [#115](https://github.com/scoutui/scout/pull/115) [`1dc606c`](https://github.com/scoutui/scout/commit/1dc606c924af14906ea0be0920a90b7ee3f983c1) Thanks [@siggerzz](https://github.com/siggerzz)! - A scan no longer stops with "Unhandled InferredType kind: undefined" when code reads a member every object inherits, such as `constructor` or `propertyIsEnumerable`, from an object literal. Scout now treats that member like any other the object doesn't have.

- [#119](https://github.com/scoutui/scout/pull/119) [`8145392`](https://github.com/scoutui/scout/commit/81453922a1a1fcc6dd0c6939ba2d49442c2337a3) Thanks [@siggerzz](https://github.com/siggerzz)! - A scan no longer stops on a large file, such as a minified bundle of several megabytes. Before, the time to read a file grew with the square of its size, so "Reading files" could stay on one file for hours.

## 0.3.2

### Patch Changes

- [#116](https://github.com/scoutui/scout/pull/116) [`97d3446`](https://github.com/scoutui/scout/commit/97d3446f4a646d9f752c4cad0e444efcb48bc8bc) Thanks [@siggerzz](https://github.com/siggerzz)! - A workspace glob such as `packages/**` no longer takes the packages installed in `node_modules` as workspace members. Before, `scout init` offered them as packages to leave out, and a scan read their published files as your own source, so it could count uses inside your dependencies or stop on their build output.

## 0.3.1

### Patch Changes

- [#111](https://github.com/scoutui/scout/pull/111) [`9555311`](https://github.com/scoutui/scout/commit/9555311bb94a714e6a8a6a1f8ff4c45bbdfd0545) Thanks [@siggerzz](https://github.com/siggerzz)! - `scan` no longer refuses to upload because a new `scout.config.json` or scan file is staged but not committed. A staged new file now counts the same as an untracked one: it blocks the upload only when the scan reads it. When the only uncommitted changes are to `package.json` or its lockfile, as after installing the CLI, the error now names them and says to commit and push them.

## 0.3.0

### Minor Changes

- [#62](https://github.com/scoutui/scout/pull/62) [`1078322`](https://github.com/scoutui/scout/commit/1078322615b83dbb6858fa061462bb7cf33c12c1) Thanks [@siggerzz](https://github.com/siggerzz)! - `scout auth login` and `scout auth status` show your role on the dashboard: Viewer, Editor or Admin. If you're a Viewer, `scout scan` and `scout backfill` stop before scanning with "You can view this dashboard but not upload to it. Ask an admin to make you an Editor." The same line appears if your role changes during a scan or backfill. Older CLIs also stop before scanning with that line; if the role changes during an upload, they say the dashboard returned an error.

- [#76](https://github.com/scoutui/scout/pull/76) [`a1458b1`](https://github.com/scoutui/scout/commit/a1458b1252575abd357e19e16ff73f74ce2a5540) Thanks [@siggerzz](https://github.com/siggerzz)! - `scout init` now sets up a scan of the whole repository:

  - It no longer writes `include`, or the test and story patterns in `exclude`. Without `include`, the scan reads every `.js`, `.jsx`, `.ts`, `.tsx` and `.vue` file below the config's folder, and it leaves out tests, stories and `node_modules` on its own. `exclude` is always written, as `[]` when nothing is left out.
  - In a monorepo, it asks `Leave any packages or folders out of the scan?` and lists the workspace packages and the top-level folders outside them. The ones you pick are written to `exclude`. To skip the question, pass `--exclude <folder>` once for each folder.
  - Run in a workspace package's folder, when the repository root has no config yet, it asks `Scan the whole repository instead of only this package?`. Yes writes the config at the root. With `--yes`, it writes the config in the current folder and prints the `scout init --output` command that writes it at the root instead.
  - Its questions open with the Scout wordmark, `scout <version> · init`, and it ends with `Wrote scout.config.json. Run scout scan --dry-run to try it, then scout scan to upload.` Outside a git repository, it warns first that `scout scan` needs one.
  - `--framework` and the question about frameworks are gone, so `scout init --framework` now stops with an unknown-option error. Drop the flag: the scan reads React and Vue files alike. To scan only some files, set `include` in `scout.config.json`.

  An existing `scout.config.json` is unchanged.

- [#57](https://github.com/scoutui/scout/pull/57) [`b31629d`](https://github.com/scoutui/scout/commit/b31629d5fd3e65a6a2d8ded8cb9c7dc1fb34b475) Thanks [@siggerzz](https://github.com/siggerzz)! - In a terminal, the CLI's output now has one look. `scan`, `backfill` and `--help` start with the wordmark, `scout <version>`: `scan` adds the repo and commit, and `backfill` the repo. Numbers stand out, Scout's teal marks links and, in help, commands and flags, and a line saying something went well starts with `✓`, a warning with `!` and an error with `✗`. While `scan` reads files a spinner turns beside a progress bar, and the upload shows a spinner until the dashboard has the scan. `backfill` shows one line for the commit it's working on, with what it's doing, a bar of the commits done and the count, in place of a `Scanning` line per commit, and ends with the link on a line of its own. `auth login` turns a spinner while it waits for you to approve the sign-in.

  None of this appears in CI, when output goes to a file or another command, or with `NO_COLOR`, so logs read as before, apart from these changes:

  - The scan summary lists the most used components only after `scout scan --dry-run` in a terminal. After an upload, and in CI, the summary is the counts, so the dashboard link is the last line.
  - `auth login` ends with `✓ Signed in as <email> to <host>.`, naming the dashboard. With `NO_COLOR`, nothing turns while it waits.
  - Colour stays off in CI unless `FORCE_COLOR` is set.
  - The scan summary groups thousands, as the dashboard does: `1,191 components, 3,925 uses`.

- [#107](https://github.com/scoutui/scout/pull/107) [`fd3a53f`](https://github.com/scoutui/scout/commit/fd3a53f83ed1837d83e3d512bd8a055bda47d497) Thanks [@siggerzz](https://github.com/siggerzz)! - `scout scan` now reads `.mjs`, `.cjs`, `.mts` and `.cts` files. A config without `include` scans them, and an import such as `./theme.mjs` finds `theme.mts`. Type declaration files (`.d.mts`, `.d.cts`) are left out, like `.d.ts`. An installed package whose `.mts` or `.cts` file re-exports a component is now followed to the package that declares it.

  A file the scan can't read or parse is now listed in the scan file as a `file-not-parsed` diagnostic, and prints `Warning: Skipped <file>: couldn't parse it (<reason>).` or `couldn't read it.` at the end of the scan instead of as it reads. The summary's file count no longer includes these files, or files `include` matches with an extension the scan doesn't read. The warning for a file with syntax errors the scan reads past now names the file by its path in the repository, as the skipped-file warning does.

  With no `include` and nothing to scan, the error now reads `No JavaScript, TypeScript or Vue files to scan in <folder>.`

- [#53](https://github.com/scoutui/scout/pull/53) [`a2bfa4c`](https://github.com/scoutui/scout/commit/a2bfa4c77a0e3109041ecd5b1557e5f33a77c637) Thanks [@siggerzz](https://github.com/siggerzz)! - `scout scan` now stops when `include` matches no files, instead of reporting an empty scan as a success. It prints `Error: No files match "include" in ./scout.config.json (<patterns>). Point it at your source files and scan again.` and exits `2`, on a dry run and an upload alike. An upload used to scan first and then exit `1`; it now stops before contacting the dashboard.

- [#60](https://github.com/scoutui/scout/pull/60) [`876263d`](https://github.com/scoutui/scout/commit/876263d3fa5877f69f28c7060509b35327b892ae) Thanks [@siggerzz](https://github.com/siggerzz)! - The scan now counts more of the components your code imports, and names more of them correctly:

  - After `const AliasedStar = Icons.Star`, with `Icons` imported from a package, `<AliasedStar />` counts as `Icons.Star`, the same as `<Icons.Star />`.
  - Members of `export * as Shapes from "./shapes"`, such as `<Shapes.Circle />`, count for the files that declare them.
  - More components imported through a folder outside `include`, or matched by `exclude`, now get the same name, and the same file or package, as when that folder is scanned:
    - A Vue component keeps its own name instead of `default`, and the scan no longer warns "Stopped following re-exports" for it.
    - Members of `export * as Shapes from …`, or of `import * as Shapes from …` exported again with `export { Shapes }`, in that folder count for the file or package that declares them.
    - A component from `export * from` a package counts for the package instead of a file inside `node_modules`.

  A folder below the config's folder that holds its own git repository, such as a submodule or another clone, is no longer scanned as part of your repository. If `include` only matches files in such a folder, the scan stops and names it.

- [#61](https://github.com/scoutui/scout/pull/61) [`c080a6b`](https://github.com/scoutui/scout/commit/c080a6b47a10e05d426962f0bfecd8aaf0f782e8) Thanks [@siggerzz](https://github.com/siggerzz)! - `include` in `scout.config.json` is now optional, so a scan can cover the whole repository:

  - Without `include`, `scout scan` reads every `.js`, `.jsx`, `.ts`, `.tsx` and `.vue` file below the config's folder, apart from files `.gitignore` ignores and anything `exclude` matches.
  - Every scan now leaves out test, spec and story files, `__tests__` folders, type declaration files (`.d.ts`) and `node_modules`, whatever `include` says. If your `include` reached any of these files, the scan counts fewer uses.
  - A folder or file in `exclude` that doesn't exist now prints a warning, such as `Warning: "apps/playground" in exclude matches nothing. Update or remove it in ./scout.config.json.`, and the scan carries on.
  - Components defined outside every workspace package (in a repo that isn't a monorepo, all of them) now record the root package as their package: the `name` in the root `package.json`, or the repo id when it has none. The dashboard lists them under that package, and a lifecycle record on that package covers them. A tag whose pattern matches that name counts them too: `@acme/*` matches an app named `@acme/web`, so list a library's packages by their exact names. Scans uploaded before this release keep no package for them. If you rename the package, its components are listed under the new name from the next scan.
  - When a scan covers more than one package, each use records the package it sits in, by name. Every scan file also records what the scan covered: the config's folder, its `include` and `exclude`, and the packages it read.
  - To scan past commits again with these changes and your current config, run `scout backfill --rescan --since <date>`.

- [#57](https://github.com/scoutui/scout/pull/57) [`b31629d`](https://github.com/scoutui/scout/commit/b31629d5fd3e65a6a2d8ded8cb9c7dc1fb34b475) Thanks [@siggerzz](https://github.com/siggerzz)! - In a terminal, the CLI now says when a newer version is available, on the line under the wordmark (or first, for a command without one), with the command that gets it for your repo's package manager, for example `Scout 0.3.0 is available. Update with npm i -D @scoutui/cli@latest.` If the repo doesn't list the CLI yet, the line says `Install it with …` instead. When the dashboard you last uploaded to can't read the new version's scans yet, the notice says so instead, and to keep the current version until the dashboard is upgraded, with a link to the upgrade guide. `--help` lists `SCOUTUI_NO_UPDATE_CHECK=1`, which turns the notice off. Scout asks the npm registry at most once a day, in the background, so the line never holds up a command and shows what it heard on the next run. It says nothing when it can't reach the registry. The check is off in CI, when output goes to a file or another command, with `--quiet`, and when `SCOUTUI_NO_UPDATE_CHECK=1` or `NO_UPDATE_NOTIFIER` is set.

### Patch Changes

- [#88](https://github.com/scoutui/scout/pull/88) [`22dfa54`](https://github.com/scoutui/scout/commit/22dfa5461ead6af34bd34ca9f46b4d6f1c27551f) Thanks [@siggerzz](https://github.com/siggerzz)! - A path alias that points into an installed package now credits that package's component, whatever the alias looks like. Before, an alias such as `"@ds": ["node_modules/@acme/ui/index.js"]` in tsconfig `paths` left its uses unmatched as `module-not-found`, while `"@ds/ui"` with the same target credited `@acme/ui`. An alias to a file outside the repository that no installed package holds is still `module-not-found`.

- [#87](https://github.com/scoutui/scout/pull/87) [`66386d2`](https://github.com/scoutui/scout/commit/66386d2cff271fbfc55ff96384cca01427ca5f89) Thanks [@siggerzz](https://github.com/siggerzz)! - `scout auth login` prints the sign-in link with your code in it, such as `https://scout.example.com/login/device?code=HJKM-4TQX`, so it works when no browser opens. It says `Opening your browser…` rather than `Opened your browser…`, because it can't tell whether a browser opened. And when you have no default dashboard, for example after signing out of it, signing in to a dashboard you're already signed in to now makes it the default, so `scout auth status` and `scout scan` find it again without `--host`.

- [#56](https://github.com/scoutui/scout/pull/56) [`89c4c61`](https://github.com/scoutui/scout/commit/89c4c61103ed6d0c9acb402124ffbf8e606e2796) Thanks [@siggerzz](https://github.com/siggerzz)! - Clearer `--help` text. `scout --help` now ends with how to get started (`scout init`, then `scout scan --dry-run`) and where the docs are. Each option says what it does: `scan --quiet` hides progress and most warnings as well as the summary, and `--host` lists where the address comes from when you don't pass one. `scan`, `init` and `auth` now list `--debug` too.

- [#54](https://github.com/scoutui/scout/pull/54) [`9ae786a`](https://github.com/scoutui/scout/commit/9ae786a282563cdfb349e27c5c17124ecbe84f09) Thanks [@siggerzz](https://github.com/siggerzz)! - Clearer messages from `scout scan` and `scout auth login`:

  - The lines that started with `[scan]` now read `Monorepo root: ../..` and `Path aliases: tsconfig.json`. At a monorepo root with no tsconfig of its own, it counts the workspace packages that have a tsconfig file, instead of saying none was found. With no tsconfig anywhere, it says how to point `tsconfigPath` at one with another name.
  - A tsconfig the scan can't read gets one warning with its path relative to the repository and what to do, such as `docs/tsconfig.json points to docs/.nuxt/tsconfig.json, which doesn't exist, so its path aliases aren't followed.`, in place of the file system's own error. A problem that several tsconfig files reach is reported once.
  - When dependencies aren't installed, the refusal to upload names the first missing package and the `package.json` that lists it, relative to the repository like the scan's own warning.
  - An address that isn't a Scout dashboard now says so (`<host> didn't answer like a Scout dashboard. Check the dashboard address and try again.`) instead of asking you to check the dashboard's logs.
  - With no dashboard address set, the upload error also names `SCOUTUI_HOST`, and `scout auth login` says how to give one.
  - A missing config reads `Couldn't find ./scout.config.json. Run scout init to create one, or pass --config <path>.` Config errors name the config path as you gave it, and invalid JSON ends with what to do; `--debug` shows where the parser stopped.
  - `scout auth --help` lists `--host` and `--debug`, and `scout --help` says what `auth status` does.
  - With `--debug` in a terminal, debug lines no longer print on the end of the progress line.

- [#69](https://github.com/scoutui/scout/pull/69) [`cb445f3`](https://github.com/scoutui/scout/commit/cb445f3f0bf1ae4b4b9b9030754cd4f02ef046b9) Thanks [@siggerzz](https://github.com/siggerzz)! - Clearer messages:

  - A config error names the field and what's wrong with it, such as `"include" in ./scout.config.json can't be an empty list.`, in place of the schema's raw output. A config with the old `manifests` field gets the same message as any other field Scout doesn't use.
  - Commands in messages print without backticks, like the rest of the CLI's messages.
  - `scout auth login` says `To sign in, open:`. When the request is denied on the dashboard, it says so and how to try again.
  - An unknown option with no close match points to the command's `--help`.

- [#91](https://github.com/scoutui/scout/pull/91) [`d294cbb`](https://github.com/scoutui/scout/commit/d294cbbc04052b377a6d00fafc4fd5f3331554b3) Thanks [@siggerzz](https://github.com/siggerzz)! - When the config is in a folder below the repository root, the scan file's `cycle-detected` and `chain-too-deep` paths and an `auto-import-stale-entry`'s `target` are now relative to the repository root, like every other path in it. Before, they were relative to the config's folder or the monorepo root.

- [#77](https://github.com/scoutui/scout/pull/77) [`a6e4e55`](https://github.com/scoutui/scout/commit/a6e4e55c49fe06e4eb805da5c12e43381cc92783) Thanks [@siggerzz](https://github.com/siggerzz)! - `scout init` run in a folder inside the repository no longer writes a second config when the repository root already has one. It writes nothing and names the root's config and the folder to run `scout scan` in: `This repository already has a config: ../../scout.config.json. Run scout scan in ../.. to use it.` To write a config somewhere else anyway, pass `--output`.

- [#90](https://github.com/scoutui/scout/pull/90) [`6667e6c`](https://github.com/scoutui/scout/commit/6667e6c6ee47cacf43904092a20204fee1c0960d) Thanks [@siggerzz](https://github.com/siggerzz)! - In React, a prop named `on` plus a capital letter with a written value, such as `onLabel="On"`, is now recorded as a prop with that value instead of as an event. Handlers such as `onClick={save}` are still counted as events. In Vue, a handler bound as a prop, such as `:onClick="save"`, is now counted as an event too, as it is in React.

- [#55](https://github.com/scoutui/scout/pull/55) [`2c6e2d2`](https://github.com/scoutui/scout/commit/2c6e2d2d9c7eddbe64887eb5d50fb1ee4c633fdf) Thanks [@siggerzz](https://github.com/siggerzz)! - `scout scan`'s progress is easier to read:

  - In a CI log, the file count prints once as the scan starts and then at most every 10 seconds, instead of a line every 50 files.
  - A new line, `Matching uses to components…`, shows the part of the scan that used to print nothing.
  - In a terminal, the progress line is cut to the terminal's width, so a narrow window no longer leaves a trail of half-rewritten lines, and a warning no longer lands on the end of it.
  - An upload ends with `Uploaded the scan of <commit>: <url>` instead of an internal scan ID, and the summary no longer repeats the advice the warning above it already gives.

- [#92](https://github.com/scoutui/scout/pull/92) [`aee5805`](https://github.com/scoutui/scout/commit/aee5805f1e8f9a10f76b8097d9b644cef3c84b51) Thanks [@siggerzz](https://github.com/siggerzz)! - React and Vue scans now agree in two places:

  - A file that isn't code is never a component. In a Vue file, a tag bound to an import such as `import Logo from "./logo.svg"` is no longer counted as a component defined in `logo.svg`, the same as in a React file.
  - A column counts from 1 in React files, as it already did in Vue files and as it does in your editor. This moves the `column` of every use in a React file by one, along with its `occurrenceId`, which is computed from the column. A React component's `definition`, and the `path:line:column` in a scan warning, move by one too.

- [#83](https://github.com/scoutui/scout/pull/83) [`f9f1c3c`](https://github.com/scoutui/scout/commit/f9f1c3ce0e0c80899642d5b47eeec63fdc3aab2c) Thanks [@siggerzz](https://github.com/siggerzz)! - Fixes four problems when a scan starts:

  - `scout scan` run in a workspace package of a monorepo that installs with Yarn Plug'n'Play now stops with the Plug'n'Play error, as it does at the monorepo root. Before, it scanned and reported every package as not installed.
  - When `tsconfigPath` names a file that doesn't exist, the scan warns about it and no longer prints `Path aliases: <that file>` as if it used it.
  - `--config` pointing at a folder now stops with `<folder> is a folder. Pass the config file to --config, such as <folder>/scout.config.json.` and exit code `2`, instead of an unexpected error.
  - With no `repoId` in the config, a git remote ending in `/`, such as `https://github.com/acme/storefront/`, now gives the repository name `storefront`, as the same remote without the slash does, instead of the folder's name.

- [#59](https://github.com/scoutui/scout/pull/59) [`4b825f6`](https://github.com/scoutui/scout/commit/4b825f6141b60e4da57ff3c6502cdf3803db9fe8) Thanks [@siggerzz](https://github.com/siggerzz)! - `scout scan` now calls each place a component is used a use, as the dashboard does: in its summary (`260 components, 831 uses`), in its warnings and in the line about uses it couldn't match. The scan file and `--json` output don't change.

  Two lines now say what they count:

  - With `--debug`, the count of renders Scout couldn't follow reads `5 renders couldn't be followed to a component and weren't counted as uses.` It used to read like the summary's unmatched uses, which are a different count.
  - `scan --upload` refuses a scan with no uses with `Couldn't upload the scan: no uses were found.`, in place of `no components were found`.

- [#48](https://github.com/scoutui/scout/pull/48) [`473263d`](https://github.com/scoutui/scout/commit/473263d47b81cec89e8c76e7580cca4cd1c281c6) Thanks [@siggerzz](https://github.com/siggerzz)! - In a Vue app that uses `unplugin-vue-components`, the scan now reads the `components.d.ts` the plugin writes, at the top of the app or in `src/`. Components used in a template without an import are now counted for their package or file: with Element Plus's resolver, `<el-button>` is Element Plus's `ElButton` rather than a web component with no package, and `<router-view>` is vue-router's `RouterView`.

- [#94](https://github.com/scoutui/scout/pull/94) [`42c2721`](https://github.com/scoutui/scout/commit/42c2721bc8f122e0cf405ebad09769d8c576eb9d) Thanks [@siggerzz](https://github.com/siggerzz)! - In a Vue file with both `<script>` and `<script setup>`, a component imported in the plain `<script>` is now counted for that component, written `<LineItem>` or `<line-item>`, as it is when imported in `<script setup>`. Before, `<LineItem>` wasn't counted at all and `<line-item>` was counted as a web component with no package.

  A kebab-case tag such as `<lazy-panel>` whose name the file's own script declares (`const LazyPanel = defineAsyncComponent(…)`) is no longer counted as a web component with no package. It isn't counted, the same as `<LazyPanel>`.

  A Vue template tag the scan can't follow to a component, such as an imported icon made by a factory function, now adds an `unresolved-reference` or `late-bound-render` entry to the scan file's diagnostics, as a React tag does. These are `info` entries, shown as counts with `--debug`, and no use counts change.

- [#84](https://github.com/scoutui/scout/pull/84) [`4af6512`](https://github.com/scoutui/scout/commit/4af6512fc353b1dcd84f0420131f2aa24b647994) Thanks [@siggerzz](https://github.com/siggerzz)! - Web components now get their package's version when the package is installed only inside another package's folder, as npm and pnpm do for a dependency of a dependency. Before, they had no version and the dashboard listed the package as unversioned.

  A scan now warns when a package's Custom Elements Manifest is missing or isn't valid JSON, instead of leaving its tags without a package and saying nothing.

## 0.2.0

### Minor Changes

- [#46](https://github.com/scoutui/scout/pull/46) [`85aec8f`](https://github.com/scoutui/scout/commit/85aec8f8643d87c26979bfd1f9730a37b5785749) Thanks [@siggerzz](https://github.com/siggerzz)! - New `scout backfill` command: scans past commits on the branch the dashboard tracks, one per week for the last six months (`--since` to choose), and uploads them, so a repo's charts show its history straight away. It installs each commit in a temporary checkout and never touches yours.

  New optional `install` field in `scout.config.json`: the command `scout backfill` runs to install a commit, for repos where it can't work it out from the lockfile.

### Patch Changes

- [`e808e58`](https://github.com/scoutui/scout/commit/e808e588f2675c7019f6e1d569e41fde4a42eba1) Thanks [@siggerzz](https://github.com/siggerzz)! - `scout scan` now checks everything that would stop the upload before it scans, and stops with one line saying what to fix:

  - The commit must be on the branch the dashboard tracks, with no uncommitted changes and the clone's full history.
  - A commit the dashboard already has is skipped without scanning.

  Also:

  - `scout auth login` checks the CLI version before you sign in.
  - The upload and skip lines and the dashboard's warnings print under `--quiet`, and some errors link to a page that explains them.
  - A remote that uses an SSH host alias or a git `insteadOf` rewrite is recorded under its real address.
  - A package listed only in `peerDependencies` or `optionalDependencies` no longer stops the upload when it isn't installed.
  - An uploaded scan records the branch the dashboard tracks and where the commit sits on it (`repo.branch`, `repo.branchPosition`).
  - A CI job needs to know which branch the dashboard tracks: set `branch` in `scout.config.json`, or run `git remote set-head origin --auto` after checkout.

- [#29](https://github.com/scoutui/scout/pull/29) [`156c6a9`](https://github.com/scoutui/scout/commit/156c6a91cb905807999f51116628977fb56e990f) Thanks [@siggerzz](https://github.com/siggerzz)! - Includes security fixes in its dependencies.

- [`e808e58`](https://github.com/scoutui/scout/commit/e808e588f2675c7019f6e1d569e41fde4a42eba1) Thanks [@siggerzz](https://github.com/siggerzz)! - The package now includes a CycloneDX software bill of materials at `dist/sbom.cdx.json`, listing the third-party packages bundled into the CLI and the ones it installs. Each release also attaches it to its GitHub Release.

- [`e808e58`](https://github.com/scoutui/scout/commit/e808e588f2675c7019f6e1d569e41fde4a42eba1) Thanks [@siggerzz](https://github.com/siggerzz)! - The package now includes Scout's MIT licence.

- [`e808e58`](https://github.com/scoutui/scout/commit/e808e588f2675c7019f6e1d569e41fde4a42eba1) Thanks [@siggerzz](https://github.com/siggerzz)! - `scout init` now suggests the same repository name for a Bitbucket Data Center or Azure DevOps clone whether its remote is SSH or HTTPS.

- [`e808e58`](https://github.com/scoutui/scout/commit/e808e588f2675c7019f6e1d569e41fde4a42eba1) Thanks [@siggerzz](https://github.com/siggerzz)! - `scout init` now asks for your dashboard's address, the repository's name on the dashboard (suggesting `owner/name` from the git remote) and the branch the dashboard tracks, and saves them in `scout.config.json`. With several remotes and none called `origin` or `upstream`, it asks which one the dashboard follows and saves the answer in that clone's git config as `scout.remote`. It no longer asks for an output path. `scout auth login`, `status` and `logout` read the dashboard's address from `scout.config.json`, so teammates don't have to type it. In a clone with an `upstream` remote, the scan records that remote instead of `origin`, and a remote address with a password or token in it is recorded without them.

- [`e808e58`](https://github.com/scoutui/scout/commit/e808e588f2675c7019f6e1d569e41fde4a42eba1) Thanks [@siggerzz](https://github.com/siggerzz)! - `scout init` now suggests the owner and name for a clone whose SSH remote is an `ssh://` URL or uses a user other than `git`, as it does for other remotes.

- [#43](https://github.com/scoutui/scout/pull/43) [`b074eaa`](https://github.com/scoutui/scout/commit/b074eaa8f843964977429864e0f5b7079d3325f2) Thanks [@siggerzz](https://github.com/siggerzz)! - `scout init --framework vue`, or picking only Vue when `init` asks, now writes an `include` that finds your files: `src/**/*.{js,jsx,ts,tsx,vue}`. Before, it wrote `src/**/*.{vue}`, which matched no files, so the scan found nothing. Scout reads your `.ts` and `.js` files as well as `.vue` ones, because components imported through an `index.ts` are only credited to the right `.vue` file when Scout can read the index. If you ran `init` for Vue before this release, change `include` in `scout.config.json` to `src/**/*.{js,jsx,ts,tsx,vue}`.

- [`e808e58`](https://github.com/scoutui/scout/commit/e808e588f2675c7019f6e1d569e41fde4a42eba1) Thanks [@siggerzz](https://github.com/siggerzz)! - Errors now print one line under `Error:`, without a stack trace, and warnings print under `Warning:` in plain words. Add `--debug`, or set `SCOUTUI_DEBUG=1`, to see the detail behind an error, such as the dashboard's reply, and the counts of usages the scan couldn't match. `scout scan` outside a git repository, in a repository with no commits, and `scout init` over an existing config now say what to do. A failed upload prints one line, and the CLI says once that it's waiting for the dashboard. In a shallow clone, the scan now warns and records no first commit, instead of recording the oldest fetched commit as the first.

- [`e808e58`](https://github.com/scoutui/scout/commit/e808e588f2675c7019f6e1d569e41fde4a42eba1) Thanks [@siggerzz](https://github.com/siggerzz)! - Scan files no longer include `depth` on each occurrence. Nothing read it, and the dashboard reads scans with or without it. `scout scan` also no longer prints a "Walking" progress line, which counted a pass that did no work.

- [`e808e58`](https://github.com/scoutui/scout/commit/e808e588f2675c7019f6e1d569e41fde4a42eba1) Thanks [@siggerzz](https://github.com/siggerzz)! - If `scout scan` ever builds a scan file that fails its own format check, it now says in one line that this is a bug in Scout and where to report it, instead of printing a stack trace. It still exits with code `1` and writes no scan file. Scans are otherwise byte for byte the same.

- [`e808e58`](https://github.com/scoutui/scout/commit/e808e588f2675c7019f6e1d569e41fde4a42eba1) Thanks [@siggerzz](https://github.com/siggerzz)! - `scout scan` now uploads to the dashboard. To scan without uploading, run `scout scan --dry-run`: it writes `scout-scan.json` next to the config and doesn't contact the dashboard.

  - `--upload`, `--output` and `--commit-date` are gone, and so is the config's `output` field. A config with a field Scout doesn't use, such as `output` or a misspelt name, stops the scan with a line naming the field.
  - An upload no longer writes a scan file.
  - New configs point `$schema` at the schema published with the CLI, so editors suggest its fields. In an existing `scout.config.json`, change `$schema` to `https://unpkg.com/@scoutui/cli/schema/config.schema.json`.
  - The summary after a scan is shorter, and its counts match the dashboard's.

- [`e808e58`](https://github.com/scoutui/scout/commit/e808e588f2675c7019f6e1d569e41fde4a42eba1) Thanks [@siggerzz](https://github.com/siggerzz)! - Updates the YAML, URL and glob libraries bundled into the CLI to versions without known vulnerabilities. A crafted `pnpm-workspace.yaml` could make `scout scan` use excessive CPU, and the URL library used for config validation could misread some hosts.

- [`e808e58`](https://github.com/scoutui/scout/commit/e808e588f2675c7019f6e1d569e41fde4a42eba1) Thanks [@siggerzz](https://github.com/siggerzz)! - The CLI now protects your sign-in and your files more carefully:

  - Hosts must use `https://`. Plain `http://` still works for `localhost`, `127.0.0.1` and `[::1]`.
  - `auth login` opens your browser only for a link on the host you're signing in to. Otherwise, open the printed link yourself.
  - `scout scan --dry-run` won't write `scout-scan.json` through a symbolic link to a file outside the config's folder.

## 0.1.0

First public release. `scout scan` reads a React or Vue repository, web components included, and writes a JSON file that lists every component the repo uses and every place it uses it. `scout init` sets up a repo's `scout.config.json`, and after `scout auth login`, `scout scan --upload` sends each scan to your team's Scout dashboard.
