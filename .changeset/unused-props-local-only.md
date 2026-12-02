---
"@scoutui/web-app": patch
---

**Has unused props** under **Filter** › **Props**, its count and the row's `N unused props` pill now cover components from your repo only. A component from an installed package, such as sonner's `Toaster`, no longer shows up there: your repo can't drop a prop from a component it doesn't own, and a prop it never passes only means it uses the default. That component's unused props stay on its own page and in the details panel.
