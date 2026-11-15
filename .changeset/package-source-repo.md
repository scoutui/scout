---
"@scoutui/web-app": minor
---

New: mark a repo as the source of a package, such as `acme/ui` for `@acme/ui`, on the repo's **Settings** page. Repos that use the package then get its components' declared props from the source repo's latest scan, so **Has unused props** counts them, and their pages say which repo declared the props. Settings suggests the packages a repo has components of that other repos use.
