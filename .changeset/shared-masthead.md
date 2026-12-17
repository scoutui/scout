---
"@scoutui/web-app": minor
---

Every detail page now has the same header: the back link, the name with its badges and the page's buttons beside it, a grey line that says where the data comes from and then the counts, and a row of warnings under that. On a repo's page, the git remote and the commit stay on the grey line, each with a light underline and a **↗** because they open the git host, and the deprecated count, what changed since the previous scan and **Some uses may be missing** move to the row of warnings. On a component's and a package's pages, **Replaced by** and **Retired** move to that row too, in smaller text.

On a chart's page, **Delete** moves into the **⋯** menu as **Delete chart…**, and still asks you to confirm. The title is the same size as on other pages, the buttons line up with it, and the chart's type, repos, creator and who can see it now come before its description.

A component's page in one repo no longer has an **External** or **Local** badge. The line under its name starts with the type, such as **React**, and says **From** and the package, or **Defined in this repo**, naming the workspace package when the component sits in one, and the file it's defined in. A component's page across repos shows a **Deprecated** badge beside its name in place of the **deprecated in N of M repos** line.
