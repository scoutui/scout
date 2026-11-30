---
"@scoutui/cli": minor
---

A Vue component from an installed package now gets declared props from its `props` option, read from the package's ES module build, when the package's Custom Elements Manifest gives none. That covers libraries whose build keeps each component's props as an object, such as reka-ui, Element Plus and Naive UI. Its `declared.source` is `"propsOption"`.
- **What's read:** names, `required` and defaults, as for `defineProps({…})` in your repo. The option can be an object, a variable, a call with no arguments to a function that returns one (`cardProps()`), or an object passed as a call's only argument (`buildProps({…})`), and its spreads are followed. A component passed to an install helper, as in `withInstall(Button)`, is followed to its options.
- **What stays unread:** a default a helper call may add, so a prop with no `default` inside `buildProps({…})` can show as possibly unused but not as unused, and the defaults of props before a spread the scan can't follow. Such a spread, `mixins` and `extends` set `hasRest`.
- **Listeners:** a prop named like `onClose` is listed with its default unread, since a use can pass it through `v-on="…"`, which the scan can't read.
- Props a helper builds from more than one argument, as in `initDefaultProps(buttonProps(), {…})`, aren't read, and neither is a CommonJS build.

A quoted key, such as `"icon-position"`, is listed under the camelCase name Vue gives it. As for components in your repo, a use that writes `icon-position` is then recorded as `iconPosition`.
