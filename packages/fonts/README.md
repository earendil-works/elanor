# `@earendil-works/elanor-fonts`

Self-hosted Niphra Serif, Niphra Sans, Niphra Mono, and DepartureMono fonts with `@font-face` CSS.

```sh
npm install @earendil-works/elanor-fonts
```

Import each family you use once in your app's entry module:

```ts
import '@earendil-works/elanor-fonts/niphra-serif.css';
import '@earendil-works/elanor-fonts/niphra-sans.css';
import '@earendil-works/elanor-fonts/niphra-mono.css';
```

| Export               | CSS family      | Weights | Styles         | License files                                                        |
| -------------------- | --------------- | ------- | -------------- | -------------------------------------------------------------------- |
| `niphra-serif.css`   | `Niphra Serif`  | 400–700 | normal, italic | `niphra-serif.txt`, `niphra-serif-extended.txt`, `niphra-arabic.txt` |
| `niphra-sans.css`    | `Niphra Sans`   | 200–800 | normal, italic | `niphra-sans.txt`, `niphra-arabic.txt`                               |
| `niphra-mono.css`    | `Niphra Mono`   | 200–700 | normal, italic | `niphra-mono.txt`                                                    |
| `departure-mono.css` | `DepartureMono` | 400     | normal         | `departure-mono.txt`                                                 |

For Lefos, import `@earendil-works/elanor-fonts/departure-mono.css` instead of `niphra-mono.css`. The Lefos tokens use `DepartureMono` for UI and code. It has one weight, so browsers synthesize bold.

The stylesheets use relative URLs and `font-display: swap`. Without a bundler, serve the CSS and `files/` directory together. For preloading or custom CSS, import a file by path, such as `@earendil-works/elanor-fonts/files/NiphraSerif.woff2`.

## Typography and fallback

Niphra families share a natural line height of 1.3, with capitals centered in the line. Niphra Sans and Niphra Mono match Niphra Serif's x-height.

`niphra-serif.css` also defines `Niphra Serif Fallback`. It uses local Georgia with metrics that match Niphra Serif's line length and line height to reduce layout shifts. Put it right after `Niphra Serif` in the font stack, as the design tokens do:

```css
font-family: 'Niphra Serif', 'Niphra Serif Fallback', Georgia, serif;
```

Niphra Sans sets proportional lining figures by default, with a slashed zero. Use `font-variant-numeric: tabular-nums` for figures in columns. It has no old-style figures and no small capitals.

## Script coverage

Each Niphra file covers a range of weights. The browser uses `unicode-range` to load only the files for the characters on the page. An English page loads only Latin files.

- Niphra Serif covers Latin, Greek, Cyrillic, Vietnamese, and Arabic. EB Garamond and Noto Naskh Arabic supply additional characters.
- Niphra Sans covers Latin and Arabic, with Noto Sans Arabic for Arabic. Its Latin Extended file includes a few Greek characters, such as Δ Ω μ π, and a few Vietnamese characters.
- Niphra Mono covers Latin and Greek.

For other characters, the browser falls back to the next font in the stack.

## Sources and licenses

The [Niphra repository](https://github.com/earendil-works/niphra) builds the variable fonts and keeps the originals. This package copies `fonts/web` unchanged. Niphra Sans comes from Atkinson Hyperlegible Next, the Braille Institute's typeface for legibility. Niphra Mono adapts Commit Mono for use alongside Niphra Serif.

The Niphra font version is 0.3.0, independent of the package version. Version 0.2.0 renamed the family from Mallos.

All families use SIL OFL 1.1. When you redistribute a stylesheet's fonts, include its license files from `licenses/`, as listed in the table.
