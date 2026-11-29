---
"@scoutui/web-app": minor
---

On a component with declared props, the names its uses set that it doesn't declare are now listed under **Attributes** on the Usage tab, and left out of **Top props** and the file list's prop columns. For example, a use written `<MainContent grid gap-3>` with UnoCSS attributify classes no longer lists `grid` and `gap-3` as props. The **Undeclared** label beside a prop's name is gone.
