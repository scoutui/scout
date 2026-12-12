---
"@scoutui/web-app": patch
---

A repo's **Components** tab keeps its selected row in the page URL, as `?selected=`, beside the search and filters. Going back from a component's page, with the browser's **Back** button or the repo's name at the top of the page, selects that component's row again and scrolls the table to it, instead of selecting the first row. Selecting a component's name to open its page also selects its row. A shared link opens with the same row selected.
