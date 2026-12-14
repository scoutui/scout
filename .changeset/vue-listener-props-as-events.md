---
"@scoutui/cli": patch
---

On a Vue component with declared props, a listener passed as a prop that the component doesn't declare is now recorded as the event it binds, so the dashboard's Usage tab lists it under Events rather than Attributes. `h(Modal, { onOk })` in a script file and `:on-ok` in a template record the event `ok`, the same as `@ok`. `onRowClick` records `row-click`, `onUpdate:open` records `update:open`, and `onClickOnce` records `click.once`, as `@click.once` does. A use that writes both `@ok` and `onOk` records `ok` once. A listener the component declares as a prop, such as `onClose`, stays a prop, and a component with no declared props records every prop as written, as before.
