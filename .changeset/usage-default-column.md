---
"@scoutui/web-app": patch
---

The Usage tab's file list tells a use that writes a prop's default from one that leaves the prop out. A value column shows a written default as a value, such as `md`, and a use Scout sees in full that leaves the prop out as `md (default)`, dimmed, on the file and on its lines. Picking only a prop's default, such as `true (default)`, keeps that prop's column, first, even for a component with only a few uses, so each file shows which of its uses write `true` and which get it by default.

Names under **Events** and **Attributes** open to their values again, as under **Styling**, so you can filter by them, such as `data-testid="pay"`.
