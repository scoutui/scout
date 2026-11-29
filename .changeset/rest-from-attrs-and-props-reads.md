---
"@scoutui/cli": patch
---

The scan now says a component might take props it doesn't declare (`hasRest` in the scan file) when a Vue component reads `$attrs` or calls `useAttrs()`, and when a React component reads a prop it doesn't declare from its props object, such as `props.value` or `this.props.value`, or passes that object on whole.
