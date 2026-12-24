# Dashboard design guide

How the dashboard looks, and which shared component to use. [`globals.css`](src/app/globals.css) sets the sizes and roles, [`palette.css`](../../packages/palette/palette.css) holds the colour values, and shared components live in [`src/components/ui`](src/components/ui).

## Colour

The interface is black, white, and grey, so any other colour on screen carries data or a status. The one exception is where you are: the current page in the top bar and the current section in a `LinkSwitcher` are teal (`current-page`, `current-page-tint`), and hovering another one previews that in a paler teal (`hover-runner`). The logo's name, search, the light and dark button, and Settings turn teal on hover too; teal words use `current-page-text`, which is deep enough to read. An avatar is violet, blue, berry, or orchid, picked by `avatarColor` from the person's email. Use the role classes below and never a colour value: each role has a light and a dark value.

| For | Use |
| --- | --- |
| Page, panels, and the top bar | `bg-background`, `bg-card`, `bg-top-bar` |
| Text, then secondary text | `text-foreground`, `text-muted-foreground` |
| Lines, then the edges of form fields | `border-border`, `border-control` |
| Hover, then selected | `bg-muted`, `selected`. `TableRow` brings its own |
| Success, or a number going the right way | Green: `status-ok` |
| Deprecated, or a warning | Orange: `status-warn` for icons and marks, `status-warn-text` for words and numbers |
| An error, a deletion, or a number going the wrong way | Red: `status-err`, or its alias `destructive` |

- Green, orange, and red never stand alone: a word, icon, arrow, or sign says the same thing. They never tell ordinary lines or bars apart.
- In a bar chart, every bar is teal, except a deprecated one, which is orange. `barColors` in [`dashboard-chart-data.ts`](src/lib/dashboard-chart-data.ts) does this.
- A chart over time draws at most five lines, and `lineColors` in the same file gives each its own of teal, violet, blue, berry, and orchid, which it keeps while other lines are ticked or unticked. Those five have no fixed meaning. Deprecated lines are orange, Local is grey, and a tag keeps its own colour unless another line already has it. Each line is named at its end where there's room.
- The small bar beside a count in a table is teal, or orange when the row is deprecated. It takes `aria-hidden`, since the number says the same thing.

## Spacing and size

- Space things in steps of 4px. Inside small pieces, such as a chip or an icon beside its word, 2px, 6px, and 10px are fine.
- Leave 24px between the sections of a page, 16px between the facts under a title, and 8px between buttons.
- Buttons, fields, selects, and switchers are 32px high. Inside a row, use the 24px button.
- A table's heading row and its one-line rows are 36px high.

## Type

| Size | Class | For |
| --- | --- | --- |
| 20px | `text-xl` | The page title, which `PageHeader` sets |
| 16px | `text-base` | Titles of dialogs and settings sections, and text typed into a field on a phone |
| 14px | `text-sm` | Body text, controls, and table cells |
| 13px | `text-xs` | Secondary text, such as counts, hints, and chips |
| 13px | `text-label` | Column headings, field labels, and small section headings |
| 12px | `text-code` | A path or version under a name, in mono. Nothing is smaller |

- Mona Sans is for words, including the names of packages, components, repos, charts, and series.
- `font-mono` is for commits, branches, versions, props, values, and file paths.
- Numbers that line up or change take `tabular-nums`, and number columns align right. A change reads +9, −8, or 0 (`formatDelta`), under a heading that says since when.

## Corners

There are two sizes: `rounded-md`, 6px, for controls and panels, and `rounded-sm`, 4px, for what sits inside a control. Dots, pills, and progress bars use `rounded-full`. Shared components and the `panel` class bring their own corners, so a page rarely needs a corner class.

## Motion

- Motion is small and shows what changed. There are no page transitions, staggered rows, or counting numbers.
- A bare `transition-*` class has the shared speed and curve: 150ms, ease-out. Don't add `duration-*` or `ease-*`. `hover-runner`, which slides between items, takes 220ms, and the top bar's icons (`swap-corner`, `look-around`, `sun-and-moon`, `gear-turn`, `avatar-to-exit`) take 280 to 480ms.
- A chart's lines take 200ms to move to their new shape when the range or metric changes. They change at once when a tick draws or hides one.
- `globals.css` turns every transition and animation off under reduced motion. Motion that a script starts has to check the setting itself.

## Icons

- Icons come from `lucide-react`. They're 16px in buttons and fields, 14px beside 13px text, 12px in 24px buttons, and 24px in an `EmptyState`.
- Use one where it's quicker to spot than a word, such as a status, the lock on a private chart, or a button's action. The top navigation gives each page one from `md` up, always with its word, and `PAGE_ICONS` holds them, so a repo, package, migration, or chart looks the same everywhere. Column headings have only the sort arrow.
- `AlertTriangle` marks anything deprecated, and other warnings, such as a message that didn't send. `CircleX` marks a page, scan, sign-in, or copy that failed.
- An icon beside its word takes `aria-hidden`. A button with only an icon needs an `aria-label`.

## Which component to use

| To | Use |
| --- | --- |
| Start a page | `PageHeader`, with `crumbs`, `actions`, and the facts in `meta` |
| Start a repo's or a package's page | [`ContextBar`](src/components/nav/context-bar.tsx): the name, then its sections or its uses, then the page's filter where `WithBarTools` gives it one, then actions. What needs attention goes in `notes` |
| Offer an action | `Button`: `default` for the main one, `outline` or `ghost` for the rest, `destructive` to delete. Give a link `buttonVariants` |
| Pick one of a few options that all stay visible | `Switcher`, or `LinkSwitcher` when each is a page. `TabsList isSwitch` gives tabs the same look |
| Pick one from a longer list in a form | `Select` |
| Pick several from a list | `Checkbox` |
| Offer a menu of actions | `DropdownMenu` |
| Move between views of one page | `Tabs` |
| Show or hide part of a page | `Toggle` |
| Take text, or filter a list | `Input`, `SearchInput` |
| List data | `Table`, with `SortButton` in headings that sort, and `flush` when it sits straight on the page |
| Make a whole table row a link or a button | `CellLink`, `TableRowButton` |
| Box a list, form, or table | The `panel` class. A saved chart and its table sit straight on the page |
| Ask for input or confirmation over the page | `Dialog` |
| Show details in a sheet on a phone or tablet | `Drawer` |
| Open filters or details beside a button | `Popover`, or [`InfoNote`](src/components/info-note.tsx) for a short note behind an info icon |
| Mark a state in a word or two | `Badge`, or [`DeprecatedBadge` and `DeprecatedMark`](src/components/deprecated-mark.tsx) for deprecated |
| Show a tag | [`TagChip`](src/components/tags/tag-chip.tsx) |
| Say there's nothing here, nothing matches, or it didn't load | `EmptyState`, `NoMatches`, `LoadError` |
| Hold a table's place while it loads | `TableSkeleton` |
| Link within a line of text | `TextLink` |
| Join buttons that act on one thing | `ButtonGroup` |
| Separate facts on one line | `SeparatorDot` |
| Show the commands for a first scan | `FirstScanCta` |
| Show Scout's icon | `BrandMark` |
| Draw a chart over time | `ChartContainer`, `ChartTooltip` and `ChartTooltipContent` from `Chart` |
| Sort a table whose headings are hidden on a phone | `SortSelect` |
| Switch to another of many things by name | `SearchPicker`, as in the repo and package bar |
| Fade one icon into another, such as copy into a tick | `SwapIcon` |

If none fits, extend the closest one before you add another. [`ui-conventions.test.ts`](tests/ui-conventions.test.ts) fails when a file outside `src/components/ui` adds its own button, field, table, corner, or transition speed.
