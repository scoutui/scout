---
"@scoutui/web-app": minor
---

On a component whose declared props are complete, the names its uses set that it doesn't declare now sit in a collapsed **Undeclared** group on the Usage tab, below **Prop values**. They're left out of **Top props** and the file list's prop columns. For example, a use written `<MainContent grid gap-3>` with UnoCSS attributify classes no longer lists `grid` and `gap-3` as props. When the declared props aren't complete, such as for a component that collects `...rest` or reads `$attrs`, those names stay in **Prop values**. The **Undeclared** label beside a prop's name is gone.
