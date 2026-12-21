# `@earendil-works/elanor-icons-react`

Material Symbols as React components. Requires React 18 or 19. You don't need the SVG package at runtime.

```sh
npm install @earendil-works/elanor-icons-react react
```

Import each icon by name from its own subpath:

```tsx
import {SearchIcon} from '@earendil-works/elanor-icons-react/search';

<SearchIcon aria-label="Search" />;
```

Icons use `currentColor` and default to `size={20}`. Set `size` for both dimensions or override `width` and `height` separately.

For a decorative icon next to a text label, use `<SearchIcon />`. Icons default to `aria-hidden="true"` unless you supply `aria-label` or `aria-labelledby`.

For the boiled icons, import the same names from `@earendil-works/elanor-icons-boiled-react`.

Apache-2.0. See [`LICENSE`](./LICENSE), [`NOTICE`](./NOTICE), and [`provenance.json`](./provenance.json) for licensing, attribution, and upstream revision.
