# Design tokens

`@earendil-works/design-tokens` provides shared and brand-specific W3C DTCG tokens, built with Terrazzo.

## Use

```sh
npm install @earendil-works/design-tokens
```

Import exactly one brand stylesheet:

```css
@import '@earendil-works/design-tokens/radius.css';

.article {
  color: var(--semantic-color-text-primary);
  background: var(--semantic-color-background-canvas);
}
```

For another brand, replace `radius.css` with `pi.css`, `earendil.css`, `lefos.css`, or `elanor.css`. Import the [font stylesheets](../fonts/README.md) separately.

Use `--semantic-*` properties in components. Choose by [role](docs/token-naming.md), not by the current value. The stylesheet handles these changes:

- Colors and shadows follow `prefers-color-scheme`. To override it, set `data-color-scheme="light"` or `data-color-scheme="dark"` on `<html>`. Remove the attribute to follow the system again.
- `data-text-context="prose"` switches running text from UI to prose styles. Use `data-text-context="ui"` to switch back inside prose.
- `prefers-reduced-motion: reduce` makes movement transitions instant and sets press travel to zero.

To check your CSS against the tokens, use the [Stylelint plugin](../stylelint-plugin-design-tokens/README.md). It rejects hardcoded values and unknown custom properties, checks that tokens suit their CSS properties, and requires semantic tokens outside foundation files.

## Develop

For a semantic token, edit the appropriate file under [`tokens/`](tokens/) and include a [description](docs/token-descriptions.md). For a generated primitive, find the [recipe](generation/recipes) in `$extensions["com.earendil-works.generation"].source`. Resolve the path relative to `generation/`. Shared settings live in [`generation/config.json`](generation/config.json).

Run commands from the repository root:

```bash
pnpm tokens:generate       # Compile recipes into primitive tokens
pnpm tokens:check          # Type-check tooling, check generation, validate tokens
pnpm tokens:check:contrast # Check semantic color contrast only
pnpm tokens:build          # Build all brands
```

To build one brand, run `pnpm tokens:build:radius` or substitute another brand name.

`pnpm tokens:check` lints and type-checks the tooling, detects stale output, and validates tokens and resolvers against DTCG 2025.10. It also checks semantic descriptions, reduced motion, and shared resting-state contrast pairs. Terrazzo checks cross-file references for every brand. The root `pnpm check` includes these checks.

Validation uses the vendored [DTCG schemas](schemas/dtcg/2025.10/) offline. To refresh them, run `pnpm tokens:schemas:update`, then review and commit the schemas and checksum manifest together. See the [schema notice](schemas/dtcg/NOTICE.md) for provenance and licensing.

### Output

The build writes these files to `dist/<brand>/`:

- `tokens.css` defines primitives and default semantic values on `:root` with `color-scheme: light dark`. It includes the [context overrides](docs/token-structure.md#inside-semantic).
- `tokens.catalog.json` maps token paths to CSS properties and resolved values for linting and build tools.
- `*.tokens.figma.json` files contain Figma-compatible JSON from `terrazzo-plugin-figma-json`.

Import the catalogue as `@earendil-works/design-tokens/<brand>.catalog.json`. Find the entry in `tokens` by `path` or `cssVariable`. Read `css`, `value`, and `aliasOf` for the default CSS value, DTCG value, and alias target, if any. The catalogue's `modifiers` list the contexts and their CSS triggers. An entry's `contexts` contains only differences. For dark mode, read `entry.contexts?.colorScheme?.dark ?? entry`. Check `entry.extensions` for print values.

### Guides

- [File structure and brand overrides](docs/token-structure.md)
- [Naming](docs/token-naming.md)
- [Descriptions](docs/token-descriptions.md)
- [Generation](docs/token-generation.md)
- [Color palette and contrast](docs/color-palette.md)
