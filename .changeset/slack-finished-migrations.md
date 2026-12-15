---
"@scoutui/web-app": minor
---

Slack channels can now get a second message, **Finished migrations**. When a scan of a repo's latest commit no longer uses the components of a migration or retirement that the scan before used, Scout posts which ones the repo finished, how many uses each had, and what to use instead. When adding a channel, an Admin now ticks the **Messages** it gets and chooses **All repos** or **Only selected repos**. **Edit** on a channel's row changes its name, messages and repos, and **Replace** gives it a new webhook without showing the saved one, so an Admin can fix a channel whose webhook stopped working without removing it. **Send test** posts an example of the first message the channel gets. Channels added before this version keep getting only **New deprecated uses**, about every repo.
