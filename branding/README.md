# Scout brand

The Scout logo, wordmark and colours, for README badges, slides, posts and anything else that shows Scout. The dashboard and the docs site serve copies of these files (see [Where they're used](#where-theyre-used)).

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="banner/scout-banner-dark.svg">
  <img alt="Scout: see how your design system is used across every repo" src="banner/scout-banner-light.svg" width="640">
</picture>

## The icon

Four quadrants, each holding a basic building block: a circle, a rounded square, a pill and a triangle. It pictures a design system the way Scout sees it, as a small set of parts reused everywhere. The S sits on a disc at the centre.

| Brand | Ink | White |
| :---: | :---: | :---: |
| <img src="svg/scout-icon.svg" width="120" alt="Scout icon, brand disc"> | <img src="svg/scout-icon-ink.svg" width="120" alt="Scout icon, ink disc"> | <img src="svg/scout-icon-white.svg" width="120" alt="Scout icon, white disc"> |
| [`scout-icon.svg`](svg/scout-icon.svg) | [`scout-icon-ink.svg`](svg/scout-icon-ink.svg) | [`scout-icon-white.svg`](svg/scout-icon-white.svg) |

Use the brand icon by default. The ink and white discs are for places where the brand disc would sit on a similar blue.

- **Small sizes:** below 24 px the quadrants turn to noise, so use [`scout-favicon.svg`](favicon/scout-favicon.svg), the centre disc alone. It's what the browser tab shows.
- **Clear space:** keep at least a quarter of the icon's width clear on every side.
- **Don't** recolour the parts one by one, stretch the icon, add effects, or set the S on its own without the disc except as [`scout-s.svg`](svg/scout-s.svg).

## The wordmark

"scout" in lower case, set in [Geologica](https://fonts.google.com/specimen/Geologica) Black with the Sharpness axis (`SHRP`) at 100, and converted to outlines, so it needs no font to render. Sharpness gives the angled cuts on the "u" and "t"; Geologica's default is 0, which gives softer shapes. The S in the icon uses the same settings.

- [`scout-wordmark-light.svg`](svg/scout-wordmark-light.svg): ink, for light backgrounds.
- [`scout-wordmark-dark.svg`](svg/scout-wordmark-dark.svg): near-white, for dark backgrounds.

The dashboard and docs site set "Scout" in Geologica SemiBold next to the icon. That's the product name in the interface, not the wordmark.

## README banner

[`scout-banner-light.svg`](banner/scout-banner-light.svg) and [`scout-banner-dark.svg`](banner/scout-banner-dark.svg) are 1280×320. All their text is outlines: the wordmark, and the tagline and the chart's label in [Mona Sans](https://github.com/github/mona-sans) Medium and Bold, the dashboard's text font. So they look the same everywhere. To follow GitHub's theme:

```html
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="branding/banner/scout-banner-dark.svg">
  <img alt="Scout: see how your design system is used across every repo" src="branding/banner/scout-banner-light.svg">
</picture>
```

## Colours

The palette is No. 54 from Sanzo Wada's *A Dictionary of Colour Combinations*: two colours, with the icon's other parts stepped lighter or darker from them. [`palette.json`](palette.json) lists every part's colour and where it comes from.

| Colour | Hex |
| --- | --- |
| Benzol Green | `#00978d` |
| Light Glaucous Blue | `#a5c8d1` |
| Deep teal (the S) | `#075650` |
| Ink | `#18191c` |
| Paper | `#f2f3f7` |

These are brand colours for the logo and for things about Scout. The dashboard's own colours, for status and charts, are in [`@scoutui/palette`](../packages/palette).

## Files

| Path | What |
| --- | --- |
| `svg/scout-icon.svg`, `-ink.svg`, `-white.svg` | The icon, 512×512, three disc colours |
| `svg/scout-s.svg` | The S on its own |
| `svg/scout-wordmark-light.svg`, `-dark.svg` | The wordmark |
| `favicon/scout-favicon.svg` | The centre disc, for 16 to 24 px |
| `banner/scout-banner-light.svg`, `-dark.svg` | README banners, 1280×320 |
| `png/` | PNG exports of the icon (512, 1024) and the banners (2560 wide), for tools that don't take SVG |
| `palette.json` | The palette and each icon part's colour |

## Where they're used

| Here | Copy of |
| --- | --- |
| `apps/web-app/src/app/icon.svg` (browser tab) | `favicon/scout-favicon.svg` |
| `apps/web-app/src/components/ui/brand-mark.tsx` (top bar, sign-in) | `svg/scout-icon.svg`, inline |
| `apps/docs/static/img/favicon.svg` | `favicon/scout-favicon.svg` |
| `apps/docs/static/img/mark.svg` (docs navbar) | `svg/scout-icon.svg` |
| `apps/docs/social-card/card.html` → `static/img/social-card.png` | `svg/scout-icon.svg` |
| The repository README | `banner/` |

When you change a file here, update its copies too.

## Credits

Designed by [@nhunsaker](https://github.com/nhunsaker) in [discussion #265](https://github.com/scoutui/scout/discussions/265). Geologica is by Monokrom, and Mona Sans by GitHub, both licensed under the [SIL Open Font License](https://openfontlicense.org). The colour data comes from [dictionary-of-colour-combinations](https://github.com/mattdesl/dictionary-of-colour-combinations) (MIT).
