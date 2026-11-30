---
"@scoutui/cli": patch
---

A Vue use's listener now counts as passing the prop its component declares for it, as Vue passes it: `@close` on a component that declares `onClose` is recorded as an `onClose` prop, and `@row-click` as `onRowClick`. So the dashboard no longer lists such a prop as unused or possibly unused when a use writes its event. This covers components from your repo, and packages that declare their listeners as props, such as Naive UI, where `@update:value` passes `onUpdate:value`. Among the component's events, the listener is counted under the prop's name, such as `onClose` rather than `close`.
