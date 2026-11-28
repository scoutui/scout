---
"@scoutui/cli": minor
---

When a package's Custom Elements Manifest doesn't record a prop's default, the scan now reads it from the element's shipped JavaScript class: the class a React or Vue wrapper's `elementClass` names, or for a tag the class the package's main entry exports. A literal that a field or the top of the constructor assigns, directly or from a key of an object literal (`this.size = defaults.size`), is the default, and another value gives `hasDefault: true`. A prop that nothing in the class or the classes it extends assigns, and that has no getter or setter, gets `hasDefault: false` when every class up to `HTMLElement` can be read, so the dashboard can show it as unused. Anything else stays unread. Minified literals are now read as values everywhere, including in components defined in the repo: `!0` and `!1` as `true` and `false`, `-1` as `-1`, and `void 0` as no default. Before, `size = -1` was written as `hasDefault: true`, and it's now `default: -1`.
