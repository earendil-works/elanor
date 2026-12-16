# `@earendil-works/elanor-fonts`

Self-hosted Niphra Serif, Niphra Sans, Niphra Mono, and DepartureMono fonts with `@font-face` CSS.

```sh
npm install @earendil-works/elanor-fonts
```

Import once, in your app's entry module:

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

The Niphra fonts are variable fonts: one file per style covers every weight. The [Niphra repository](https://github.com/earendil-works/niphra) builds them (`fonts/web`, copied here unchanged) and keeps the original fonts they come from. Niphra Sans comes from Atkinson Hyperlegible Next, the Braille Institute's typeface for legibility. Niphra Mono is Commit Mono, adjusted to sit evenly in Niphra Serif text. Both match Niphra Serif's x-height. The files are Niphra font version 0.3.0. Version 0.2.0 renamed the family from Mallos. The font version is separate from this package's version.

All Niphra fonts have the same line metrics: their natural line height is 1.3, with capitals centred in the line, so mixed text and boxes line up.

Niphra Sans sets proportional lining figures by default, with a slashed zero. Use `font-variant-numeric: tabular-nums` for figures in columns. It has no old-style figures and no small capitals.

Niphra Serif covers Greek, Cyrillic, Vietnamese, and Arabic. Niphra Sans covers Latin and Arabic, and only a few Greek and Vietnamese characters. Niphra Mono covers Greek. Characters a font lacks come from open source fonts made to match it: EB Garamond and Noto Naskh Arabic for Niphra Serif, Noto Sans Arabic for Niphra Sans. For other characters, the browser falls back to the next font in the stack. Every family ships one file per script it covers, each with its own `unicode-range`, so the browser downloads a file only when a page uses its characters. A few characters of a script a font doesn't cover, such as Niphra Sans's Δ Ω μ π, are in its Latin Extended file. An English page loads the Latin files only.

`niphra-serif.css` also defines `Niphra Serif Fallback`: Georgia from the device, resized to Niphra Serif's line length and line height, so text doesn't move when Niphra Serif arrives. Put it right after `Niphra Serif` in a font stack, as the design tokens do.

DepartureMono is the Lefos mono font. Import it only in apps that use the Lefos tokens. It has one weight, so browsers synthesize bold.

CSS uses relative URLs and `font-display: swap`. Without a bundler, serve the CSS and `files/` directory together.

For preloading or custom CSS, import `@earendil-works/elanor-fonts/files/<filename>`.

All families use SIL OFL 1.1. When you redistribute a stylesheet's fonts, include its license files from `licenses/`, as listed in the table.
