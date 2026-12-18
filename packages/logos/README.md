# `@earendil-works/elanor-logos`

This private workspace package builds SVGs, PNGs, print PDFs, favicons, and press kits for Earendil, Pi, Radius, and Lefos. For React, use [`@earendil-works/elanor-logos-react`](./react/README.md).

Elanor has color SVGs and PNGs, previews, profile pictures, and favicons. It has no press kit, brand guidelines, or SVG favicon.

## Build and import

Add `"@earendil-works/elanor-logos": "workspace:*"` to your app's dev dependencies. From the repository root, build the logos and their design token catalogues:

```sh
pnpm --filter @earendil-works/elanor-logos... build
```

Import a file by its path relative to `dist/`:

```ts
import logoUrl from '@earendil-works/elanor-logos/svg/radius/radius-logo-on-light.svg';
```

For brands with press kits, read `dist/guidelines/<brand>/BRAND-GUIDELINES.md` before placing a logo. Choose `on-light` or `on-dark` to match the background. SVG names follow `<brand>-logo[-wordmark-<horizontal|vertical>][-monochrome]-on-<light|dark>.svg`. See `dist/manifest.json` for the available files.

## Website favicons

After the workspace build, run this command in your app to copy Pi's favicons to `public/` and print the `<head>` tags:

```sh
pnpm exec elanor-logos favicons pi --out public
```

To refresh the files before development and production builds, add these scripts to your app's `package.json`:

```json
{
  "scripts": {
    "predev": "elanor-logos favicons pi --out public",
    "prebuild": "elanor-logos favicons pi --out public"
  }
}
```

Ignore the copied files in Git. Paste the printed tags into your `<head>`. Repeat this step when the package version changes. The URLs include the version so browsers fetch new favicons.

For a site under `/docs/`, pass `--base /docs/`. To write the tags to a file instead of printing them, pass `--head <file>`.

The JavaScript API separates copying files from generating tags:

```ts
import {copyFavicons, faviconHead} from '@earendil-works/elanor-logos';

await copyFavicons('pi', 'public');
const tags = await faviconHead('pi', {base: '/'});
```

## Develop

After the initial workspace build, run these commands in `packages/logos/`:

```sh
pnpm build   # dist/ artwork and exports, plus lib/ (CLI and favicon API)
pnpm check   # source geometry and token references
pnpm test
```

- `sources/<brand>/`: path-only SVGs from Figma: `mark`, optional `mark-monochrome`, `wordmark`, and `wordmark-small`. Fills reference tokens, such as `fill="{semantic.color.logo.symbol.1}"`. Brands with `painted: true` (Elanor) may use fixed `#rrggbb` fills in `mark`.
- [`config.ts`](./config.ts): brands, colors, clear space, and lockups. The build resolves colors and positions paths without changing their geometry.
- [`exports.config.ts`](./exports.config.ts): ordered [plugins](./scripts/exports/) for PNGs, CMYK PDFs, favicons, avatars, email signatures, guidelines, and press kits. Each receives the assets, brand tokens, and manifest.

Press kits contain each brand's `logo/`, `logo-wordmark-horizontal/`, and `logo-wordmark-vertical/` folders, grouped by color treatment, plus guidelines.

Guidelines combine the [template](./guidelines/template.md), [brand descriptions](./guidelines/brands/), and generated clear-space illustrations. Product kits cover one brand. The Earendil kit covers Earendil, Pi, Radius, and Lefos. `dist/guidelines/<kit>.json` exposes the title, intro, and sections as Markdown, HTML, and images for the docs and API.
