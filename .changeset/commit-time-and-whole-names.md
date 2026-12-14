---
"@scoutui/web-app": patch
---

The **repos** list now puts each repo's **Committed** time first and lists repos newest commit first, with **Scanned**, when the dashboard received the scan, after it. After you fill in a repo's history, every scan arrives at once, so the scan time alone no longer orders repos by their code. On a phone, a repo's line opens with its commit time. A repo's scan button uses the same word in its tooltip, **Scanned** rather than **Uploaded**.

Names are no longer cut short where they tell things apart. On the **migrations** page, the line under a record's name shows a repo's whole name, wrapping after its owner, as in `documenso/documenso`. The package lists in the chart builder and the record dialog show a package's whole name, scope included, wrapping after the scope, rather than shortening `@documenso/remix` to `@…/remix`.
