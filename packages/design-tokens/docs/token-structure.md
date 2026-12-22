# Token file structure

## Top-level layout

Start in `packages/design-tokens/tokens/`. Use the source that matches the change:

| Change                          | Source                                                                                                 |
| ------------------------------- | ------------------------------------------------------------------------------------------------------ |
| Shared raw value                | `shared/primitive/<type>.tokens.json` or its [recipe](token-generation.md#generated-and-manual-tokens) |
| Shared role                     | `shared/semantic/<type>.tokens.json`                                                                   |
| Role that varies by context     | `shared/semantic/<type>/<context>.tokens.json`, such as `color/dark.tokens.json`                       |
| Brand override                  | The matching path under `<brand>/` instead of `shared/`                                                |
| Source order or active contexts | `<brand>.resolver.json`                                                                                |

List the current files from the repository root with `git ls-files packages/design-tokens/tokens`.

## Token layers

Both layers follow [CTI+ naming](token-naming.md).

### Primitive tokens

Primitives hold raw literals, never aliases. Components and layouts must not use them directly. Semantic tokens reference them.

Examples: `primitive.color.cerulianBlue.500`, `primitive.dimension.100`, `primitive.fontFamily.sansSerif`.

Change generator-owned leaves through their recipe or generator. They carry a `com.earendil-works.generation` extension. Unmarked manual leaves may coexist at other paths. See [generation rules, formulas, and commands](token-generation.md), including [line-height grid rationale](token-generation.md#why-line-heights-snap-to-a-grid).

Manual foundations include the ordered `primitive.color.dataViz` palette, `primitive.dimension.letterSpacing.normal`, named OpenType font weights, and font-family fallback stacks.

### Semantic and component tokens

Both live under `semantic/` and are the only tokens components and layouts should consume. Semantic tokens describe shared intent. Component tokens name specific parts.

Examples:

- `semantic.dimension.space.gap.medium` aliases `{primitive.dimension.400}`.
- `semantic.dimension.breakpoint.medium` aliases `{primitive.dimension.breakpoint.400}`.
- `semantic.number.opacity.disabled` aliases `{primitive.number.opacity.400}`.
- `semantic.color.background.slider.track` names a component part.

Brandable values use aliases, allowing theme and brand changes without component changes.

Choose `semantic.number.layer` by stacking relationship. In ascending order, the roles alias `primitive.number.layer`:

| Role         | Use for                                                   |
| ------------ | --------------------------------------------------------- |
| `background` | Decoration behind content in an isolated stacking context |
| `raised`     | An element above its siblings                             |
| `floating`   | Panels that scroll with their anchor on the page          |
| `sticky`     | Sticky or fixed page chrome above scrolling content       |
| `overlay`    | A host that needs an explicit overlay layer               |

Native popovers and dialogs use the browser's top layer and need no layer token. For Base UI popups, use portal order above an isolated app root, including inside modals. Don't set `overlay` on individual parts of the portal.

Roles describe intent, not a single CSS property: icons may use `color`/`currentColor`, borders may paint separator backgrounds, and filled-control borders may use fill tokens. Do not duplicate aliases for these uses. Do not use spacing to size an unrelated element just because values match. Use size roles and CSS calculations for dependent geometry. Arithmetic signs and ratios are structural, not tokens.

## File organization

### Inside `primitive/`

Use one `<type>.tokens.json` file per DTCG type, with no modifier folders. Declare `$type` on the typed group (such as `primitive.dimension`), never the document root. Root `$type` and `$description` collide during source merging. The last source wins and can mis-type the merged tree.

File and namespace follow DTCG type, not conceptual category: typography font sizes belong in `dimension.tokens.json` under `primitive.dimension.fontSize`. Line-height ratios belong in `number.tokens.json` under `primitive.number.lineHeight`.

### Inside `semantic/`

If a token has no modifiers, use a flat file such as `dimension.tokens.json`. For one modifier, use a category folder with one file per context. For multiple modifiers, nest folders, for example `color/light/high-contrast.tokens.json`.

The brand resolvers define these modifiers:

| Modifier      | Default   | Other context | CSS trigger                                                       |
| ------------- | --------- | ------------- | ----------------------------------------------------------------- |
| `colorScheme` | `light`   | `dark`        | `prefers-color-scheme: dark` or `:root[data-color-scheme="dark"]` |
| `textContext` | `ui`      | `prose`       | `[data-text-context="prose"]`                                     |
| `motion`      | `default` | `reduced`     | `prefers-reduced-motion: reduce`                                  |

An explicit [`data-color-scheme`](../README.md#use) on the root takes precedence over the system preference.

For equal alternatives, define the same paths in each context. Both `color/` and `shadow/` have light and dark files. `typography/ui.tokens.json` and `typography/prose.tokens.json` each define `semantic.typography.primary` and `.secondary`. Use `[data-text-context="ui"]` to restore UI styles inside prose.

For exceptions, keep the base values in a flat file and leave the default context empty. For example, `transition.tokens.json` defines all transitions. The `reduced` context loads two overrides:

- `transition/reduced.tokens.json` repeats each `movement` transition with `primitive.duration.0` and no other changes.
- `dimension/reduced.tokens.json` sets `semantic.dimension.travel.press` to `primitive.dimension.0` so pressed controls don't grow.

`pnpm tokens:check` verifies both overrides. The CSS build emits the transition shorthand and one custom property per part (`-duration`, `-delay`, `-timing-function`). Components need no media queries for these overrides. Components must stop [spin and sweep animations](token-naming.md#motion-roles) themselves.

### Breakpoints and other modifiers

Keep static breakpoints in `semantic/dimension.tokens.json`. CSS media-query conditions don't accept `var()`. Resolve and inline breakpoint values at build time.

`viewport` and `density` are possible modifiers, not active ones. For `viewport`, map contexts such as `base`, `xSmall`, `small`, `medium`, `large`, and `xLarge` to thresholds in the build. Use it only when values vary by viewport width. `density` could select `comfortable` or `compact` dimensions.

## Resolver files

Each `tokens/<brand>.resolver.json` lists its sets and modifiers in `resolutionOrder`. If two sources define the same token, the later definition wins.

1. Shared primitives, then any brand primitives.
2. Mode-independent semantic tokens, shared first and then brand-specific.
3. The `colorScheme`, `textContext`, and `motion` modifiers, in that order.

Within each modifier context, brand sources follow shared sources. For example, [Elanor](../tokens/elanor.resolver.json) loads its dark colors after the shared dark colors and shadows.

Register new shared files in the appropriate set or modifier in every brand resolver. Add new sets and modifiers to `resolutionOrder`. Before you register a placeholder, add tokens and move any root `$type` to the typed group.

## Brand overrides

Each brand has its own resolver and CSS entry point. Brand overrides require no changes to components.

| Brand    | Overrides                                                                                                          |
| -------- | ------------------------------------------------------------------------------------------------------------------ |
| Earendil | None                                                                                                               |
| Elanor   | Page backgrounds and wordmark color                                                                                |
| Lefos    | Colors and font families                                                                                           |
| Pi       | Interface font family and lighter font weights for headings, labels, supporting text, selected items, and emphasis |
| Radius   | Interface and prose font families                                                                                  |

Add only values that differ from the shared defaults under `tokens/<brand>/`. In `resolutionOrder`, place each brand set after its shared set. For context-specific overrides, list the brand source after the shared sources in that context.
