---
"@scoutui/cli": patch
---

Uses of `React.Fragment` and `React.Suspense` through React's default import (`import React from "react"`) now count with `Fragment` and `Suspense`. The scan used to list them as separate components, `react.Fragment` and `react.Suspense`. Charts of `Fragment` and `Suspense` can jump at the next scan. The total number of uses stays the same.
