---
"@scoutui/cli": minor
---

A React component from an installed package that ships TypeScript declarations now gets declared props from them, when your repo has `typescript` installed and the package's Custom Elements Manifest or `propTypes` give none. TypeScript 7 has no compiler API to read them with, so with it installed they get none. That covers libraries such as Radix UI. Its `declared.source` is `"types"`. Only props declared in the component's own package, or in another package of the same npm scope, are listed, with `required` from `?`. Props from anywhere else, such as the HTML attributes from `@types/react`, set `hasRest` instead. Defaults come from the destructure of the component's props in the package's ES module build. A prop it doesn't name keeps its default unread, so the dashboard can show it as possibly unused but not as unused.

What a package's typings give is kept in `scoutui/typings.json` in your cache folder (`XDG_CACHE_HOME`, else `~/.cache`), so later scans of the same installed version skip reading them.

Two changes reach other components too:
- A component wrapped in `forwardRef` or `memo` imported under another name, as in `import { forwardRef as $r$forwardRef } from "react"`, is read, in your repo as well as in packages.
- A package export that's a variable set to another component's name, as in `const Root = Dialog`, is followed to that component, for `propTypes` too.
