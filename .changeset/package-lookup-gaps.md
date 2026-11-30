---
"@scoutui/cli": minor
---

The scan now finds more of an installed package's files, so more package components get their declared props and their `version`:

- A package is looked up from the first file that uses it and can reach an install. A workspace package that gets a library through another one's re-export no longer leaves all the library's components without a version or declared props.
- A package's JavaScript is found with `oxc-resolver`. A deep import of a folder, such as `naive-ui/es/card`, finds its `index.mjs`, a fallback array in `exports` is read, and of the `import`, `module` and `default` conditions, the one the package lists first is taken, with `require` and `node` only as a last resort. So virtua's `WindowVirtualizer` is read from its ES module build rather than its CommonJS one.
- A package's TypeScript declarations are also found through an `exports` condition object with no `.` key, as react-turnstile ships, a fallback array, and a subpath with a dot in its name, such as `react-date-picker/dist/entry.nostyle`.

The CLI now installs `oxc-resolver`, which has a native build for every platform `oxc-parser` supports except 32-bit Windows, where the CLI no longer starts.
