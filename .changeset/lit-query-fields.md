---
"@scoutui/cli": patch
---

A field that a package's element sets with one of Lit's query decorators, such as `@query("input")` or `@queryAssignedElements()`, is no longer listed as a declared prop when the package's JavaScript imports the decorator from Lit. When the Custom Elements Manifest didn't mark such a field `private` or `protected`, the dashboard could list it as unused or possibly unused.
