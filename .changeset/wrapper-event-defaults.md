---
"@scoutui/cli": patch
---

An event in a React wrapper's `events` object, such as `onPress` in `createComponent({ tagName: "acme-button", events: { onPress: "press" } })`, is now written with `hasDefault: false`. Before, its default was unread, so an event no use binds showed as possibly unused even when Scout sees every use in full. It now shows as unused.
