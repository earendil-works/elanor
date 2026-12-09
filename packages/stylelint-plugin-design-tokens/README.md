# Stylelint design tokens plugin

Requires Stylelint 17. Checks CSS against a generated token catalogue. It assumes no custom-property prefix.

## Setup

Install the plugin, tokens, and Stylelint:

```sh
npm install --save-dev @earendil-works/stylelint-plugin-design-tokens @earendil-works/design-tokens stylelint@^17
```

Configure Stylelint with the installed brand catalogue:

```js
import {fileURLToPath} from 'node:url';

import {createStrictConfig} from '@earendil-works/stylelint-plugin-design-tokens';

export default createStrictConfig({
  catalogue: fileURLToPath(
    import.meta.resolve('@earendil-works/design-tokens/radius.catalog.json'),
  ),
  foundationFiles: ['**/tokens.css', '**/foundation/**'],
  ignoreFiles: ['**/tests/fixtures/**'],
  allowCustomProperties: [], // Set outside the stylesheet that reads them, e.g. '--vendor-*'.
});
```

Choose `radius`, `pi`, `earendil`, `lefos`, or `elanor`. Variables from other brands are unknown unless the selected catalogue also contains them.

## Rules

| Rule                             | Checks                                                                                                                                                       |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `no-non-token-custom-properties` | Declarations, `var()` references, and `@property` names must exist in the catalogue or `allowCustomProperties`, or the stylesheet must assign and read them. |
| `no-hardcoded-token-values`      | Tokenizable literals must use tokens. Checks shorthands, functions, gradients, shadows, fallbacks, and [custom properties](#custom-properties). No autofix.  |
| `token-property-compatibility`   | Token types and roles must match the CSS property. `propertyTypes` and `semanticRoles` entries replace the defaults for the properties they name.            |
| `transition-type-compatibility`  | Each transitioned property uses the transition type it needs. The rule rejects `all`. See [Transitions](#transitions).                                       |
| `prefer-semantic-token`          | Only `foundationFiles` may use primitive tokens.                                                                                                             |

Rule names use the `design-tokens/` prefix. CSS and CSS Modules follow the same rules.

### Values

Checks cover paint, borders, outlines, spacing, sizing, radii, typography, opacity, shadows, grid tracks, transforms, translations, scales, flex bases, stacking, aspect ratios, and transition and animation timing. The checks cover only categories present in the catalogue.

- The rules allow structural values: `auto`, `none`, border styles, `currentColor`, `transparent`, percentages, `fr`, viewport/container units, and CSS-wide keywords. They also allow unitless zero unless `allowUnitlessZero: false`, except for `opacity`, whose transparent end is `opacity.hidden`.
- The rules check font-relative lengths (`em`, `ex`, `ch`, `cap`, `ic`, and their root forms) like `px` and `rem`: a size relative to the font is still a chosen size. Use a token, or scale the font by a token factor: `calc(var(--semantic-number-font-scale-inline-code) * 1em)`. `1em` multiplied by a `var()` that holds a token, or that something outside the stylesheet sets, is the only font-relative literal allowed. `lh` is structural: one line. Disable the rule with a reason for exceptions, such as optical offsets of a glyph.
- The rules allow numeric multipliers and divisors of a token in `calc()`, including sign inversion. The product must hold a token or a custom property set outside the stylesheet. Literal dimensions, fallbacks, standalone numbers (`z-index: 10`), and scales (`scale(1.1)`) remain checked.
- The rules check durations (including `0s`) and easings (`ease*`, `linear`, `cubic-bezier()`, `linear()`) in `transition` and `animation` properties. `steps()`, `step-start`, and `step-end` are structural. Disable a transition with `transition: none`.
- The rules don't check media-query conditions. The tokens include breakpoints, but there's no custom-media transform.

### Compatible roles

- `color`: text or icon colors. SVG paint: icon colors.
- Backgrounds: background or border colors, including separators and indicators.
- Borders: border, fill/background, or focus colors.
- Transitions and animations, including their longhands and composite parts such as `-duration`: `semantic.transition` tokens. Delays also accept `semantic.duration` tokens for time a state waits before changing, such as `semantic.duration.loading.delay`.
- `scale` and scale factors inside `transform`: `semantic.number.scale`. `translate` and distances inside `transform` translations: `semantic.dimension.travel`. Other tokens in those functions, such as a number multiplying a distance, follow the property. A configured `transform` role in `semanticRoles` replaces these function roles too.
- Margins: spacing or size tokens. Sizes (`width`, `height`, `inline-size`, `block-size`, and their minimums and maximums): size tokens or border widths, plus spacing inside `calc()` where it adjusts another value, such as `calc(100dvh - 2 * var(--padding-token))`. Breakpoints are thresholds, not sizes. `semantic.dimension.size.maxWidth` tokens are maximums: they belong in `max-inline-size` or `max-width`, or as the cap in `inline-size: min(token, …)`.
- `box-shadow`: shadow tokens, or the border roles (border widths with border, fill/background, or focus colors) for inset borders.
- Spacing, radii, layers, and opacity keep their own roles. A matching value alone does not make a token compatible.
- Dimension tokens inside gradients (`linear-gradient()`, `radial-gradient()`, `conic-gradient()` and their repeating forms) pass with any role, in any property that takes a gradient, such as `background` or `border-image`. They place the gradient's stops, size and position. `semantic.dimension.size.maxWidth` tokens are the exception: they stay maximums, and the rule reports them there too. Colors in gradients keep their roles.
- Padding also accepts a padding less one or more border widths in a top-level `calc()` for border compensation, such as `calc(var(--padding-token) - var(--border-width-token))`, without fallbacks. A border-compensated padding may be the base, as in `calc(calc(var(--padding-token) - var(--border-width-token)) - var(--border-width-token))`.
- Radii (`border-radius` and its longhands) also accept a radius less border widths and paddings in a top-level `calc()` for concentric corners, such as `calc(var(--radius-token) - var(--border-width-token) - var(--padding-token))`, without fallbacks. A subtracted padding may itself be border-compensated. A compensated radius may be the base, as in `calc(calc(var(--radius-token) - var(--border-width-token)) - var(--padding-token))`.

### Custom properties

`no-hardcoded-token-values` and `token-property-compatibility` check the values a property reads through the stylesheet's own custom properties, through chains and fallbacks, as if the property held them. The stylesheet can assign a custom property in several rules or at-rules, and as the `initial-value` of its `@property`. The rules check each assignment against every property that reads the custom property. They report a problem where it's assigned and name the property that reads it, with the chain of custom properties in between. They don't resolve custom properties the stylesheet doesn't assign, such as runtime variables set by a component library.

- An `@property` `initial-value` can't hold a token, because it doesn't allow `var()`. If a checked property reads the registered property, give it an initial value the rule accepts, or disable the rule there with a reason.
- `no-hardcoded-token-values` doesn't check a custom property that nothing in the stylesheet reads, because without a reading property its value has no category. It may be a count or a factor. The rule checks a value read through a custom property as the part of the value it fills. A lone number read as a factor of a token in `calc()`, such as `--direction: -1` in `calc(var(--direction) * var(--travel-token))`, passes. A value read in the `font` shorthand counts as the weight, size, line height or family it stands for. A custom property read in a fallback counts as a fallback.
- `no-non-token-custom-properties` accepts the names the stylesheet assigns, such as `--chip-fill: …` in any rule or at-rule. It reports a name the stylesheet reads but doesn't assign, such as `var(--chip-fill)` where the stylesheet assigns a misspelled `--chip-fil`. It also reports a name the stylesheet assigns but never reads in a `var()` or a container `style()` query, such as that `--chip-fil`. A name in a token tier's namespace, such as `--semantic-` or `--primitive-`, is never the stylesheet's own. The rule reports it if the catalogue lacks it, even where it's assigned. Custom properties set or read outside the stylesheet, by a component library, a script, or another stylesheet, need `allowCustomProperties`.
- In `token-property-compatibility`, padding and radius compensation work through custom properties too, as the base, a subtracted operand or the whole value, but not in a fallback: the rule checks a compensating `calc()` there like any other value.

### Transitions

| Transitioned property                                                                                                           | Needs                          |
| ------------------------------------------------------------------------------------------------------------------------------- | ------------------------------ |
| `transform`, `translate`, `scale`, `rotate`, insets, `top`/`right`/`bottom`/`left`, sizes, margins, paddings, `grid-template-*` | `semantic.transition.movement` |
| `opacity`                                                                                                                       | `semantic.transition.fade`     |
| `color`, backgrounds, border and outline colors, `box-shadow`, `text-decoration-color`, `fill`, `stroke`                        | `semantic.transition.feedback` |
| `visibility`, `display`, `overlay`, `content-visibility`                                                                        | any `semantic.transition`      |

Movement becomes instant when the reader prefers reduced motion, so anything that moves must use it. The rule checks each shorthand layer and pairs `transition-property` with the duration, delay, and easing lists by position. It rejects a layer without a property, which transitions `all`. Other properties, including registered custom properties, are not checked.

### Exceptions

Default ignores cover `**/dist/**`, `**/vendor/**`, reset files, and `**/*.generated.css`. `ignoreFiles` adds globs to these defaults. The plugin skips ignored files before parsing.

For a declaration that needs an exception, use a scoped disable with a reason. Linting reports needless disables, invalid scopes, and missing descriptions.

```css
/* stylelint-disable-next-line design-tokens/prefer-semantic-token -- third-party API requires its primitive value */
color: var(--primitive-color-black);
```
