---
"@scoutui/cli": minor
---

An Angular component or directive from an installed library, such as Angular Material's `MatButton` or `matTooltip`, now carries its inputs as declared props in the scan, the way a component in your repo does. The dashboard can now show which of a library component's inputs no use sets. Each input is listed under the name a template binds, and is marked required when the library's typings say so. Its `declared.source` is `"metadata"`: the compiled Angular metadata in the library's typings.
