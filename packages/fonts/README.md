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

| Export               | CSS family      | Weights | Styles         |
| -------------------- | --------------- | ------- | -------------- |
| `niphra-serif.css`   | `Niphra Serif`  | 400–700 | normal, italic |
| `niphra-sans.css`    | `Niphra Sans`   | 100–900 | normal, italic |
| `niphra-mono.css`    | `Niphra Mono`   | 200–700 | normal, italic |
| `departure-mono.css` | `DepartureMono` | 400     | normal         |

The Niphra fonts are variable fonts: one file per style covers every weight. The [Niphra repository](https://github.com/earendil-works/niphra) builds them (`fonts/web`, copied here unchanged) and keeps the original fonts they come from. Niphra Sans comes from Alegreya Sans. Niphra Mono is Commit Mono, adjusted to sit evenly in Niphra Serif text. Both match Niphra Serif's x-height. Before version 0.2.0 the family had the name Mallos.

All Niphra fonts have the same line metrics: their natural line height is 1.3, with capitals centred in the line, so mixed text and boxes line up.

Niphra Sans sets lining figures by default. Use `font-variant-numeric: tabular-nums` for figures in columns and `oldstyle-nums` for old-style figures in prose.

Both families also cover Greek, Cyrillic, Vietnamese, and Arabic with extra files, made from open source fonts to match them (EB Garamond and Noto Naskh Arabic for Niphra Serif, Noto Sans Arabic for Niphra Sans). Each file has a `unicode-range`, so the browser downloads it only when a page uses its characters. An English page loads the Latin files only.

`niphra-serif.css` also defines `Niphra Serif Fallback`: Georgia from the device, resized to Niphra Serif's line length and line height, so text doesn't move when Niphra Serif arrives. Put it right after `Niphra Serif` in a font stack, as the design tokens do.

DepartureMono is the Lefos mono font. Import it only in apps that use the Lefos tokens. It has one weight, so browsers synthesize bold.

CSS uses relative URLs and `font-display: swap`. Without a bundler, serve the CSS and `files/` directory together.

For preloading or custom CSS, import `@earendil-works/elanor-fonts/files/<filename>`.

All families use SIL OFL 1.1. Include the matching file from `licenses/` when redistributing them.
