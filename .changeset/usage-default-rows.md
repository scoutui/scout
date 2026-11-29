---
"@scoutui/web-app": minor
---

The Usage tab now says what every use gets for a prop, and groups props as the details panel does. Each prop opens to its values, most used first, then **Expression**, **Unknown** and **Not set**:

- A value that's also the prop's default reads, for example, `md (default)`. It counts the uses that write `md` and the uses Scout sees in full that leave the prop out. A default that's a variable reads, for example, `{defaultIcon} (default)`.
- **Expression**: uses that set the prop to a variable or an expression. It replaces `{…}` in the prop values and the details panel. The file list still shows code, as in `label={…}`.
- **Unknown**: uses that leave the prop out but might set it another way, through a spread, a function the component is passed to, or a wrapper that can add props.
- **Not set**: uses Scout sees in full that leave out a prop with no known default.

Props no longer show a count or a bar, values no longer show a bar, and an open prop no longer shows its type, default and whether it's required. Below **Prop values** sit **Possibly unused props** and **Unused props**, which hold the same props as the details panel's lists, then **Styling**, **Events** and **Attributes**. Each group starts closed. Press a possibly unused name to keep its **Unknown** uses. **Unused props** names, and possibly unused names with no **Unknown** uses, are dimmed, and names under **Unused props**, **Events** and **Attributes** have nothing to open. **Styling** still opens to its values, and like events and attributes, its names no longer show a count.

In the file list, a file's prop cells show the row its uses count on: the default's value dimmed (`md`), **Unknown**, or a dash for **Not set**. Before, a file whose uses left a prop out showed a dash.

On a file's lines, a dash still marks a use that leaves the prop out. A column sorts a default with its value, and puts **Unknown**, then **Not set**, last in either order. A **Not set** filter's pill reads like the others, for example `size = Not set`.

In the details panel, **Top props** shows a value that's also the default as one value, for example `true (default) 4`, and links it to its row. **Unused props** shows plain names, and neither it nor **Possibly unused props** shows a count in its heading. When the component has uses Scout can't fully see, each possibly unused name is a link that opens its **Unknown** uses on the Usage tab; otherwise the names are plain too. **ⓘ** beside **Possibly unused props** says why props on this component might be unused. Wrappers such as `memo` and `forwardRef`, which pass props through, no longer make a prop possibly unused. On a prop with a known default, a link to its **Not set** row or to the default's value, such as `md`, opens `md (default)`. The dashboard rebuilds every stored scan's data after the upgrade.
