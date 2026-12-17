# Stylelint design tokens plugin

Check CSS and CSS Modules against one brand catalogue with Stylelint 17. Use the custom property names in the catalogue without an extra prefix.

## Setup

Install the plugin, tokens, and Stylelint:

```sh
npm install --save-dev @earendil-works/stylelint-plugin-design-tokens @earendil-works/design-tokens stylelint@^17
```

In `stylelint.config.mjs`, choose the catalogue that matches your token stylesheet:

```js
import {fileURLToPath} from 'node:url';

import {createStrictConfig} from '@earendil-works/stylelint-plugin-design-tokens';

export default createStrictConfig({
  catalogue: fileURLToPath(
    import.meta.resolve('@earendil-works/design-tokens/radius.catalog.json'),
  ),
  foundationFiles: ['**/tokens.css', '**/foundation/**'],
  ignoreFiles: ['**/tests/fixtures/**'],
  allowCustomProperties: [], // Add third-party names or patterns such as '--vendor-*'.
});
```

Replace `radius` with `pi`, `earendil`, `lefos`, or `elanor` if needed. The plugin reports variables unique to another brand as unknown. Use a catalogue with `schemaVersion: 2`. Restart long-running Stylelint processes after you rebuild a catalogue because the plugin caches it by path.

```sh
npx stylelint 'src/**/*.css'
```

Use `foundationFiles` only for stylesheets that define tokens. All design token rules skip those files. Use `ignoreFiles` to skip files before Stylelint parses them. See [exceptions](#exceptions) for the default patterns.

## Rules

| Rule                             | Checks                                                                                                                                                               |
| -------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `no-non-token-custom-properties` | Declarations, `var()` references, and `@property` names must exist in the catalogue or `allowCustomProperties`. The rule rejects local proxies such as `--card-gap`. |
| `no-hardcoded-token-values`      | Tokenizable literals must use tokens. Checks shorthands, functions, gradients, shadows, and fallbacks. No autofix.                                                   |
| `token-property-compatibility`   | Token types and roles must match the CSS property. `propertyTypes` and `semanticRoles` entries replace the defaults for the properties they name.                    |
| `transition-type-compatibility`  | Each transitioned property uses the transition type it needs. The rule rejects `all`. See [Transitions](#transitions).                                               |
| `prefer-semantic-token`          | Use semantic tokens instead of primitives.                                                                                                                           |

Rule names use the `design-tokens/` prefix.

### Values

Checks cover paint, borders, outlines, spacing, sizing, radii, typography, opacity, shadows, grid tracks, transforms, translations, scales, flex bases, stacking, aspect ratios, and transition and animation timing. The checks cover only categories present in the catalogue.

- Use structural values directly. Examples include `auto`, `none`, border styles, `currentColor`, `transparent`, percentages, `fr`, viewport and container units, and CSS-wide keywords.
- Unitless zero is valid by default unless you set `allowUnitlessZero: false`. For `opacity`, always use `var(--semantic-number-opacity-hidden)` instead of `0`.
- Use tokens for lengths in `px`, `em`, `ex`, `ch`, `cap`, `ic`, and their root forms, including `rem`. The rule treats `lh` as structural. For exceptions such as optical offsets of a glyph, [disable the rule with a reason](#exceptions).
- In a token-based `calc()`, numeric multipliers and divisors can include signs. The rule still checks literal dimensions, fallbacks, standalone numbers such as `z-index: 10`, and scales such as `scale(1.1)`.
- Use tokens for durations, even `0s`, and easings such as `ease`, `linear`, `cubic-bezier()`, and `linear()` in transitions and animations. The rule allows `steps()`, `step-start`, and `step-end`. To disable a transition, use `transition: none`.
- The plugin doesn't check media-query conditions or transform breakpoint tokens into custom media.

### Compatible roles

Choose by role even if two tokens have the same value. The following defaults apply to `token-property-compatibility`:

| Property                                               | Roles                                                                                                                   |
| ------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------- |
| `color`                                                | Text or icon colors                                                                                                     |
| SVG `fill` and `stroke`                                | Icon colors                                                                                                             |
| `background`, `background-color`                       | Background or border colors, including separators and indicators                                                        |
| Borders                                                | Border, background, or focus ring colors and border widths                                                              |
| Outlines                                               | Focus ring or focus halo colors and border widths                                                                       |
| `box-shadow`                                           | Shadows, or border widths with border, background, or focus colors for inset borders                                    |
| Margins                                                | Spacing or size                                                                                                         |
| Padding and gaps                                       | Matching padding or gap roles, including control spacing                                                                |
| Sizes and their minimums and maximums                  | Size or border width. Breakpoints are thresholds, not sizes.                                                            |
| `border-radius`, `z-index`, `opacity`                  | Radius, layer, and opacity respectively                                                                                 |
| `scale` and scale factors in `transform`               | `semantic.number.scale`                                                                                                 |
| `translate` and translation distances in `transform`   | `semantic.dimension.travel`                                                                                             |
| Transitions and animations, including timing longhands | `semantic.transition` and its parts. Delays also accept `semantic.duration`, such as `semantic.duration.loading.delay`. |

Other tokens in transform functions, such as a number multiplying a distance, follow the property's roles. Setting `semanticRoles.transform` replaces the function roles too.

### Sizes and gradients

Inside `calc()`, spacing can adjust a size, for example `block-size: calc(100dvh - 2 * var(--semantic-dimension-space-padding-medium))`. A custom `semanticRoles` entry for that size replaces this exception.

Use `semantic.dimension.size.maxWidth` only in `max-inline-size` or `max-width`, or as a cap in `min()` for `inline-size` or `width`.

For stops, sizes, and positions in linear, radial, and conic gradients, you can use any dimension role except `maxWidth`. This applies to repeating gradients too. Colors keep their usual roles.

### Padding and concentric corners

To compensate for a border, subtract one or more border widths from padding. To align inner corners with outer corners, subtract border widths and padding from a radius. Use a top-level `calc()` without fallbacks:

```css
.control {
  padding: calc(
    var(--semantic-dimension-space-padding-medium) - var(--semantic-dimension-border-width-default)
  );
}

.panel {
  border: var(--semantic-dimension-border-width-default) solid var(--semantic-color-border-primary);
  border-radius: var(--semantic-dimension-radius-large);
  padding: var(--semantic-dimension-space-padding-small);
}

.panel > img {
  border-radius: calc(
    var(--semantic-dimension-radius-large) - var(--semantic-dimension-border-width-default) -
      var(--semantic-dimension-space-padding-small)
  );
}
```

You can start with a nested `calc()` that already compensates for borders or padding. You can also subtract a border-adjusted padding from a radius. The same rules apply to individual corners and padding sides.

### Custom properties

`token-property-compatibility` follows custom property chains and fallbacks in the same stylesheet. For each assignment, it checks every property that reads the variable, even across rules and at-rules. A diagnostic points to the assignment and names the reading property and the variables in between.

The padding and radius exceptions apply through custom properties, whether the variable supplies the base, a subtraction, or the whole value. They don't apply inside a fallback. The rule can't resolve a variable that the stylesheet never assigns, such as a runtime value from a component library.

### Transitions

| Transitioned property                                                                                                           | Needs                          |
| ------------------------------------------------------------------------------------------------------------------------------- | ------------------------------ |
| `transform`, `translate`, `scale`, `rotate`, insets, `top`/`right`/`bottom`/`left`, sizes, margins, paddings, `grid-template-*` | `semantic.transition.movement` |
| `opacity`                                                                                                                       | `semantic.transition.fade`     |
| `color`, backgrounds, border and outline colors, `box-shadow`, `text-decoration-color`, `fill`, `stroke`                        | `semantic.transition.feedback` |
| `visibility`, `display`, `overlay`, `content-visibility`                                                                        | any `semantic.transition`      |

Use a separate transition for each property. Only movement becomes instant when the reader prefers reduced motion:

```css
.popup {
  transition:
    opacity var(--semantic-transition-fade),
    transform var(--semantic-transition-movement-popup);
}
```

The rule checks each shorthand layer. Omitting the property implies `all`, which the rule rejects. For longhands, the rule pairs `transition-property` with the duration, delay, and easing lists by position. It skips unlisted properties, including registered custom properties.

### Exceptions

The default ignores are `**/dist/**`, `**/vendor/**`, `**/reset.css`, `**/reset/**/*.css`, and `**/*.generated.css`. `ignoreFiles` adds globs to these defaults.

For a declaration that needs an exception, use a scoped disable with a reason. Linting reports needless disables, invalid scopes, and missing descriptions.

```css
.vendor-label {
  /* stylelint-disable-next-line design-tokens/prefer-semantic-token -- third-party API requires its primitive value */
  color: var(--primitive-color-black);
}
```
