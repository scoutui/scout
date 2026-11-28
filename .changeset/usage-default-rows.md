---
"@scoutui/web-app": minor
---

The Usage tab now says what the uses that leave a prop out get. A prop's values list the written values and `{…}` as before, then:

- `md (default)`: uses Scout sees in full that leave the prop out and get its default, apart from the uses that write `md`. A default that's a variable reads, for example, `{defaultIcon} (default)`.
- **Can't tell**: uses that leave the prop out but might set it another way, through a spread, a function the component is passed to, or a wrapper that can add props.
- **Not set**: uses Scout sees in full that leave out a prop with no known default.

**ⓘ** beside **Prop values** gives a key to these. The group that was **Not set** is now **Unused props**, and holds the same props as the details panel's **Unused props**. In the details panel, a **Top props** default opens its row on the Usage tab, and each **Possibly unused props** name opens its **Can't tell** row, or its **Not set** row when Scout sees every use in full. **ⓘ** beside that heading says why props on this component might be unused. Wrappers such as `memo` and `forwardRef`, which pass props through, no longer make a prop possibly unused. Links to a prop's **Not set** row open its default row when it has one. The dashboard rebuilds every stored scan's data after the upgrade.
