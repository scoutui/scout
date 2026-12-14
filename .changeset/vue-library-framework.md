---
"@scoutui/cli": patch
---

A component from a Vue library, such as Element Plus or Naive UI, is now labelled Vue in the scan file when a `.ts` or `.js` file renders it, for example through `h()`, rather than React. The scan reads a library component's framework from the library's `package.json`: the one of `react`, `vue`, or `@angular/core` it depends on. When the library's `package.json` names none of them, a component that a `.ts` or `.js` file uses first takes the framework the app's own `package.json` names.
