---
"@scoutui/cli": minor
---

A React component from an installed package now gets declared props from its `propTypes`, read from the package's ES module build, as for a component in your repo. That covers in-house JavaScript design systems published as packages, and libraries such as MUI. Its `declared.source` is `"propTypes"`. A component with no `propTypes` still gets none, and so does one from a CommonJS-only build or a class compiled to a function.

Two changes apply to components in your repo too:
- `propTypes` behind a production check, as in `process.env.NODE_ENV !== "production" ? {…} : {}`, are read.
- A component with `propTypes` whose parameter isn't destructured gets its defaults from the first `const {…} = props` in its body. Before, its props read as having no default, so one no use passed could show as unused.
