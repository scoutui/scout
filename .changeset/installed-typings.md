---
"@scoutui/cli": minor
---

A React component from an installed package that ships TypeScript declarations now gets declared props from them, when the package's Custom Elements Manifest or `propTypes` give none. That covers libraries such as Radix UI. Its `declared.source` is `"types"`.
- **Which props:** only props declared in the component's own package, or in another package of the same npm scope, are listed, with `required` from `?`. Props from anywhere else, such as the HTML attributes from `@types/react`, set `hasRest` instead. `children` is listed wherever it's declared, and `key` and `ref` never are.
- **Defaults** come from the destructure of the component's props in the package's ES module build. A prop it doesn't name keeps its default unread, so the dashboard can show it as possibly unused but not as unused.
- **TypeScript versions:** the declarations are read with your repo's own `typescript`, from 5.0 to 6.x. TypeScript 7 offers its checker only through an API that's still unstable, so it isn't read yet; when you install `@typescript/typescript6` beside it, that's used instead.
- **When declarations go unread:** if `typescript` isn't installed, is another version or fails on them, the scan reports a `typings-not-read` warning.

Two changes reach other components too:
- A component wrapped in `forwardRef` or `memo` imported under another name, as in `import { forwardRef as $r$forwardRef } from "react"`, is read, in your repo as well as in packages.
- A package export that's a variable set to another component's name, as in `const Root = Dialog`, is followed to that component, for `propTypes` too.
