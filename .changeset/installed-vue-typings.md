---
"@scoutui/cli": minor
---

A Vue component from an installed package now gets declared props from its package's TypeScript declarations when its `props` option can't be read, as for React components. Its `declared.source` is `"types"`. That covers libraries whose props option a helper builds, such as antdv-next's `mergeDefaults(…)` and ant-design-vue's `initDefaultProps(…)`, and components with no `props` option, such as icons a factory makes.

- **What's read:** names and `required`, from the component's type as Vue's `defineComponent`, `tsc` and `vue-tsc` write it: a setup-function component, an options-API component, a single-file component, including one wrapped by an install helper such as `withInstall(…)`, and a functional or generic component. Defaults stay unread, so a prop no use passes shows as possibly unused, never as unused.
- **What's left out:** the props Vue gives every component, such as `class` and `style`, unless the component's props declare them too, and the listener of each event it emits, such as `onClick` for `click`, as for a `props` option. A listener the component declares as a prop and doesn't emit, such as `onClose`, is listed.
- **Names:** a kebab-case prop is listed under the camelCase name Vue gives it, so typings that declare both `stroke-width` and `strokeWidth` give one prop.

As for other Vue components with declared props, a template's kebab-case attribute on one of these components is recorded under the prop it sets, so `html-type` is recorded as `htmlType`, and a use's `@close` as a declared `onClose` prop.
