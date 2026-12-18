# `@earendil-works/elanor-icons`

Material Symbols Outlined (20px, weight 400) as SVG files. The React components ship separately as [`@earendil-works/elanor-icons-react`](./react/README.md).

```ts
import searchUrl from '@earendil-works/elanor-icons/svg/search.svg';
import metadata from '@earendil-works/elanor-icons/metadata.json'; // search tags keyed by public icon name
```

The 20px size includes Material's margin around the glyph.

## Plain or boiled

For the same icons with a hand-drawn "boil", change the package name to [`@earendil-works/elanor-icons-boiled`](../boiled/README.md) or [`@earendil-works/elanor-icons-boiled-react`](../boiled/react/README.md). Keep the subpath.

To switch the icons inside `@earendil-works/elanor-react` too, override its React icon dependency. For pnpm, add this entry to `pnpm-workspace.yaml` at the workspace root:

```yaml
overrides:
  '@earendil-works/elanor-icons-react': 'npm:@earendil-works/elanor-icons-boiled-react@^0.1.0'
```

For npm, use `overrides` in `package.json`. For Yarn, use `resolutions`. If you use a bundler alias such as Vite's `resolve.alias`, point it at the boiled package's files. `@earendil-works/elanor-react` can't resolve the boiled package by name.

See [`LICENSE`](./LICENSE) and [`NOTICE`](./NOTICE).
