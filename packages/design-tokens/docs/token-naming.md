# Token naming

Names use an adapted **CTI+** taxonomy:

```text
<layer>.<category+>[.<type>][.<item>][.<variant...>][.<subitem...>][.<state...>][.<context>]
```

Keep this order. Every name needs `layer`, `category`, and at least one more part that carries meaning. The build target supplies the domain (`radius`, `pi`, `earendil`, `lefos`, or `elanor`). Do not repeat it in shared names.

## Parts and repeatability

Repeated roles occupy consecutive parts and must add meaning.

| Part       | Cardinality               | Meaning / vocabulary                                                                                |
| ---------- | ------------------------- | --------------------------------------------------------------------------------------------------- |
| `layer`    | 1                         | `primitive` or `semantic`                                                                           |
| `category` | 1+                        | First matches DTCG `$type`. Later categories narrow the design area                                 |
| `type`     | 0–1 primitive, 1 semantic | Group or usage, controlled below                                                                    |
| `item`     | 0–1                       | Element, component, or relational role (`link`, `canvas`, `onPrimaryFill`). Usually a singular noun |
| `variant`  | 0+                        | Successive distinctions, such as `primary.strong`                                                   |
| `subitem`  | 0+                        | Nested parts, such as `trigger.icon`                                                                |
| `state`    | 0+                        | Scale step, derivation, size, or UI state. Compound states may use `selected.hover`                 |
| `context`  | 0–1                       | `onLight` or `onDark`. Mutually exclusive surroundings, not themes                                  |

State vocabulary:

- Numeric primitive steps or [derived-color operations](#derived-primitive-colors).
- Semantic heading levels `1`–`6`.
- T-shirt sizes: `xxxSmall`, `xxSmall`, `xSmall`, `small`, `medium`, `large`, `xLarge`, `xxLarge`, `xxxLarge`, `xxxxLarge`.
- Interaction states: `hover`, `focus`, `active`, `selected`, `checked`, `disabled`, `visited`.
- `none` means zero spacing. Reserve `full` for radii. Use `default` only for a specific role, not for a base with variants.
- `rest` is the value when nothing moves, as in `scale.rest` or `travel.rest`. `hidden` and `visible` mark the ends of a fade. `pulse` marks the dim end of a loading pulse.
- `stale` describes content that remains visible while its replacement loads. `pending` describes a queued message. `dragging` describes the copy left in place until the drop.

For available names, check the [brand catalogue](../README.md#output). For example:

```text
semantic.color.background.fill.primary.warning.hover

layer:    semantic
category: color
type:     background
item:     fill
variants: primary, warning
state:    hover
```

```text
primitive.color.graphite.500

layer:    primitive
category: color
variant:  graphite
state:    500
```

Primitive color families such as `graphite` and `dataViz` are `variant` parts.

## Controlled vocabulary

Categories are DTCG types:

```text
color, dimension, fontFamily, fontWeight, duration, cubicBezier, number,
strokeStyle, border, transition, shadow, gradient, typography
```

The first category selects the type vocabulary:

| Layer       | First category | Allowed types                                                            |
| ----------- | -------------- | ------------------------------------------------------------------------ |
| `primitive` | `dimension`    | `borderWidth`, `breakpoint`, `fontSize`, `letterSpacing`, `radius`       |
| `primitive` | `number`       | `layer`, `lineHeight`, `opacity`, `pace`, `scale`                        |
| `semantic`  | `color`        | `background`, `border`, `focusHalo`, `focusRing`, `icon`, `logo`, `text` |
| `semantic`  | `dimension`    | `blur`, `borderWidth`, `breakpoint`, `radius`, `size`, `space`, `travel` |
| `semantic`  | `number`       | `opacity`, `layer`, `scale`, `transcript`                                |
| `semantic`  | `fontFamily`   | `prose`, `ui`, `code`                                                    |
| `semantic`  | `fontWeight`   | `emphasis`, `ui`                                                         |
| `semantic`  | `typography`   | `code`, `heading`, `primary`, `prose`, `secondary`, `ui`                 |
| `semantic`  | `transition`   | `feedback`, `fade`, `movement`, `pulse`, `spin`, `stale`, `sweep`        |
| `semantic`  | `duration`     | `confirmation`, `loading`, `press`, `sweep`, `transcript`                |
| `semantic`  | `shadow`       | `popup`, `sticky`                                                        |

For text that adapts to its surroundings, use `semantic.fontWeight.emphasis`, `semantic.typography.primary`, and `semantic.typography.secondary`. The `textContext` modifier selects UI or prose styles for the typography tokens. Reserve `fontWeight.ui.*` and `typography.ui.*` for interface text.

Omitted primitive categories have no `type`. Continue with the next applicable part. Document new controlled values here before use. Do not add synonyms such as both `background` and `surface` as types.

## Background surface roles

Use `semantic.color.background.canvas` for the page or app background. `background.surface` is for cards, panels, and sections. Surfaces express purpose, not nesting depth. Reuse them with borders, spacing, or shadows. Add variants for elevation or context only if those cues fall short.

## Border color roles

`semantic.color.border.primary` provides clear boundaries and dividers. `border.secondary` is decorative: never use it as the only cue identifying a control. Status variants `information`, `warning`, `negative`, and `positive` describe meaning, not emphasis.

## Focus ring color roles

`semantic.color.focusRing` is the keyboard-focus indicator, distinct from normal borders regardless of implementation (outline, shadow, or stroke). Variants include `warning`, `negative`, and `positive`.

`semantic.color.focusHalo` is the translucent halo drawn flush around a focused control, `semantic.dimension.borderWidth.focusHalo` wide. It has a `negative` variant for errors and destructive actions.

## Color fill roles

Use `background.fill` for bounded shapes (buttons, chips, badges, selected options), not structural pages, panels, or dialogs. Primary fills have high prominence. Secondary fills have lower prominence. Pair them with relational content roles:

```text
semantic.color.background.fill.primary
semantic.color.text.onPrimaryFill
semantic.color.icon.onPrimaryFill

semantic.color.background.fill.secondary.information
semantic.color.text.onSecondaryFill.information
semantic.color.icon.onSecondaryFill.information
```

| Fill        | Variants and matching content                                                                                                                                      |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `primary`   | Base, `neutral`, `information`, `warning`, `negative`, and `positive`. All use `text.onPrimaryFill` and `icon.onPrimaryFill`.                                      |
| `secondary` | The base is neutral. For `information`, `warning`, `negative`, or `positive`, match the suffix on the fill, text, and icon.                                        |
| `inverse`   | Use for a strong neutral banner in the opposite tone of the page, with `text.onInverseFill` and `icon.onInverseFill`. For a neutral button, use `primary.neutral`. |
| `ghost`     | Transparent at rest. Hover and active states have the same variants as `primary`. For `warning`, use the base at rest. There is no `ghost.warning` base token.     |
| `selected`  | Use for selected controls and progress indicators, with `icon.onSelectedFill` for indicators. There is no matching text role.                                      |
| `dataViz`   | Steps `100` through `1000` alias `primitive.color.dataViz` in series order for charts and meter indicators. They have no matching content or status roles.         |

The base and `information` primary fills share Cerulian Blue but have different roles. Add a variant-specific content token only if its color must differ. Ghost interaction layers are translucent. Don't outline them in the same color because the layers overlap at the edge. See the [palette and interaction steps](color-palette.md#semantic-mapping).

Append interaction states after intent or selection:

```text
semantic.color.background.fill.primary.hover
semantic.color.background.fill.primary.negative.active
semantic.color.background.fill.secondary.information.hover
semantic.color.background.fill.ghost.negative.active
semantic.color.background.fill.selected.hover
```

Review each background/content contrast pair together in every scheme. Icons should alias matching text colors. Add hover/active tokens only where values change.

Do not use `onPrimaryFill` or `onSecondaryFill` on canvas or structural surfaces. They describe content-to-fill relationships, not components.

Component parts not fully described by generic fills have their own paths:

```text
semantic.color.background.slider.progress
semantic.color.background.slider.track
semantic.color.background.slider.track.endstop
semantic.color.background.checkbox
semantic.color.background.checkbox.selected
semantic.color.icon.checkbox.indicator
semantic.color.background.radio
semantic.color.background.radio.selected
semantic.color.icon.radio.indicator
semantic.color.background.switch
semantic.color.background.switch.selected
semantic.color.background.switch.knob
semantic.color.background.skeleton
```

- Checkbox and radio bases alias `fill.ghost.neutral`. Their selected variants and slider progress alias `fill.selected`.
- The slider track aliases `fill.secondary`. Its endstop aliases the primary border.
- `switch` is the off track, `switch.selected` the on track, and `switch.knob` the movable part.
- `skeleton` is a loading placeholder on the canvas or a surface. It pulses between `opacity.visible` and `opacity.pulse` over `transition.pulse`.

Append `hover`/`active` only for changes, such as `background.checkbox.hover` or `background.radio.selected.hover`. Switch tracks and selected checkbox fills have no interaction variants.

## Code text roles

Syntax highlighting uses `semantic.color.text.code`. Its `$root` colors plain source code. Child roles name syntax categories, not hues:

```text
semantic.color.text.code
semantic.color.text.code.comment
semantic.color.text.code.punctuation
semantic.color.text.code.keyword
semantic.color.text.code.function
semantic.color.text.code.variable
semantic.color.text.code.string
semantic.color.text.code.number
semantic.color.text.code.type
```

The [code themes](../../code-themes/README.md) group related syntax under these roles:

- `punctuation` includes operators.
- `keyword` includes tag names.
- `variable` includes parameters, properties, and attribute names.
- `number` includes literals such as `true`, `false`, and `null`.
- `type` includes classes and built-ins.

Snippets and inline code use the secondary fill. Check text contrast against that fill in both color schemes.

## Motion roles

A DTCG `transition` token combines a duration, delay, and easing. All roles except `stale` use `primitive.duration.0` for the delay. Choose a role by what changes:

| Type       | Use for                                                                | Reduced motion        |
| ---------- | ---------------------------------------------------------------------- | --------------------- |
| `feedback` | Color, background, border, and shadow changes, such as hover and press | Unchanged             |
| `fade`     | Opacity when something appears or disappears                           | Unchanged             |
| `movement` | Position, size, scale, rotation, and height                            | Instant               |
| `pulse`    | A repeating opacity pulse while content loads, such as a skeleton      | Unchanged             |
| `spin`     | A turn repeated without end while something waits, such as a clock     | Stop in the component |
| `sweep`    | One pass of a highlight across an active fill                          | Stop in the component |
| `stale`    | Dimming content while its replacement loads, after a delay             | Unchanged             |

Use `semantic.transition.fade.content` for content that replaces a placeholder or other content. For a popup, pair `semantic.transition.fade` for opacity with `semantic.transition.movement.popup` for scale or position.

Under `movement`, name the purpose, such as `popup`, `disclosure`, or `indicator`. Use a component name like `drawer`, `navigationMenu`, or `tableOfContents.indicator` only when no shared purpose fits.

Reuse the item name for scale and travel, as in `semantic.number.scale.popup` and `semantic.dimension.travel.popup`. Use `rest` when nothing moves. Set the direction with a sign in the component. Keep rotation in the component too because DTCG has no angle type.

Use `semantic.duration` for how long a state lasts, not for motion. These times don't change with reduced motion. In JavaScript, read the duration from the element's computed style.

| Role                        | Duration                                                                                             |
| --------------------------- | ---------------------------------------------------------------------------------------------------- |
| `confirmation`              | How long to show a confirmation, such as a copy button's check mark                                  |
| `press`                     | Minimum time to show a press, even for a quick tap                                                   |
| `loading.delay`             | Wait before a loading indicator appears. Override on a container to affect all indicators inside it. |
| `sweep.rest`                | Pause between passes of `transition.sweep`                                                           |
| `transcript.reveal.catchUp` | Maximum lag before streamed text speeds up beyond `semantic.number.transcript.reveal.pace`           |

Name primitive easings by shape, never by use: `primitive.cubicBezier.<direction>[.<curve>]`. Directions are `linear`, `easeIn`, `easeOut`, and `easeInOut`. `$root` is the CSS keyword curve. Curve families from gentle to strong are `quad`, `cubic`, `quart`, `quint`, and `expo`, and `back` overshoots. Add only standard curves.

## Scale naming

### Magic-number scales

Primitive numeric steps identify positions, not usage or literal units. Usually spaced by `100`, they leave room for intermediate steps. `0` may mean absence. Define generated intermediate steps in recipes, never by hand. Opacity, layer, scale, pace, duration, and font weight use direct mappings. For example, `primitive.number.pace.300` means 300 characters per second.

A numeric step occupies one `state` part and cannot combine with another state:

```text
primitive.dimension.100
primitive.dimension.fontSize.400
primitive.dimension.breakpoint.250
primitive.color.graphite.500
primitive.number.lineHeight.300
primitive.number.opacity.150
```

### Imported exact color scales

When no generated token exactly matches an authoritative brand value, preserve that value in a sparse numeric scale. Estimate its position as `(1 - OKHSL lightness) × 1000`, select the nearest available core step, and use `50` for a near-white anchor. Do not copy legacy suffixes or imply that a generator made the swatch.

Lefos mappings:

| Source swatch | Primitive token            |
| ------------- | -------------------------- |
| `warm-white`  | `primitive.color.warm.50`  |
| `warm-10`     | `primitive.color.warm.100` |
| `warm-20`     | `primitive.color.warm.300` |
| `warm-30`     | `primitive.color.warm.400` |
| `warm-40`     | `primitive.color.warm.600` |
| `warm-50`     | `primitive.color.warm.800` |
| `warm-black`  | `primitive.color.warm.900` |
| `cool-white`  | `primitive.color.cool.50`  |
| `cool-10`     | `primitive.color.cool.100` |
| `cool-20`     | `primitive.color.cool.300` |
| `cool-30`     | `primitive.color.cool.500` |
| `cool-40`     | `primitive.color.cool.700` |
| `cool-50`     | `primitive.color.cool.800` |
| `cool-black`  | `primitive.color.cool.900` |

Leave gaps. Do not interpolate missing swatches or substitute approximate generated colors. Your code still uses semantic tokens.

### Derived primitive colors

Append operations after the complete named source path: `tint` for white mixes, `shade` for black, `<partner>Mix` for another named color (`terracotta.tint`, `sage.shade`, `tidalBlue.midnightMix`). These are repository conventions, not DTCG expressions. Store the complete resolved DTCG color.

For contextual alpha, keep the primitive opaque. Compose the semantic color using property-level JSON Pointer references to its `colorSpace`, `components`, and optional `hex`, then set `alpha` or reference a number token. Alpha runs from `0` to `1` (`0.5` = 50%). Do not add one-off alpha siblings to primitive scales.

### Opacity scale

`primitive.number.opacity.<step>` maps directly to a normalized value (`150` is `0.15`). See the [formula](token-generation.md#opacity-scale). Add only steps required by semantic tokens.

### Duration and transform scale

`primitive.duration.<step>` is its value in milliseconds (`150` is `150ms`, `0` is instant). `primitive.number.scale.<step>` maps like opacity, with `1000` as an element's own size (`980` is `0.98`). See the [formulas](token-generation.md#duration-scale).

### Font weight scale

`primitive.fontWeight.<step>` is its CSS weight (`700` is bold), on the OpenType scale from `100` to `950`. Half steps such as `450` and `550` need a variable font. Static fonts render the nearest weight.

### Layer scale

`primitive.number.layer.<step>` is its own z-index value (`100` stacks at `100`). See the [formula](token-generation.md#layer-scale). `primitive.number.layer.below` is `-1`: a negative step cannot be a name, because CSS custom property names drop the minus sign, so `-1` and `1` would collide.

### Ordered categorical color scale

`primitive.color.dataViz.100` through `.1000` encode recommended series order, not lightness or prominence. Preserve that order when assigning categories.

### T-shirt-size scales

Semantic relative sizes use the controlled T-shirt order listed above, in the `state` part:

```text
semantic.dimension.size.small
semantic.dimension.space.gap.medium
semantic.dimension.space.flow.small
semantic.dimension.space.padding.xLarge
semantic.dimension.space.control.padding.inline.large
```

Use contiguous subsets:

| Scale                            | Range                  |
| -------------------------------- | ---------------------- |
| Generic padding                  | `xxxSmall`–`xxxxLarge` |
| General size                     | `xxxSmall`–`xLarge`    |
| Generic gap                      | `xxSmall`–`xxxLarge`   |
| Breakpoints, flow spacing        | `xSmall`–`xLarge`      |
| Control block padding and radius | `small`–`large`        |
| Control gap                      | `small`–`xLarge`       |
| Control inline padding           | `xSmall`–`large`       |

`semantic.dimension.space.padding.none` is intentional zero below the size scale. Each size aliases a primitive. Mappings may skip steps and change by brand or density without renaming the semantic tokens (`small`/`medium`/`large` might map to `100`/`200`/`400`). Never expose primitive steps in semantic names or force relative sizing onto purpose-specific roles.

Prefer `semantic.dimension.radius.default`. Choose a size only for a specific shape requirement. `semantic.dimension.radius.full` and `primitive.dimension.radius.full` are exceptions for pills/circles: complete roundness is an extent, not a relative size.

### Heading-level scale exception

Only `semantic.typography.heading` uses numeric levels `1`–`6`, highest to lowest prominence, in the `state` part:

```text
semantic.typography.heading.marketing.1
semantic.typography.heading.marketing.6
semantic.typography.heading.app.1
semantic.typography.heading.app.6
```

`semantic.typography.heading.marketing.display` sits above level `1`. `display` is a variant before numeric heading states. Do not use single-digit levels for other semantic scales. Physical size uses T-shirt names.

### Ordinal intent scales

Use `primary`, `secondary`, and `tertiary` for principal, supporting, and lower-emphasis roles. These are `variant` parts, not states:

```text
semantic.typography.prose.primary
semantic.typography.prose.secondary
semantic.typography.ui.primary
semantic.typography.ui.secondary
semantic.typography.ui.tertiary
```

Use ordinals for prose styles, UI styles, action emphasis, or text colors. Avoid them for headings, interactions, or physical sizes. Add `quaternary`, `quinary`, or later levels only for stable, documented roles.

## Base values with `$root`

Store a base with child variants/states in `$root`, not a `default` child:

```json
{
  "selected": {
    "$root": {
      "$value": "{primitive.color.cerulianBlue.500}",
      "$description": "Use for selected controls and progress indicators."
    },
    "hover": {
      "$value": "{primitive.color.cerulianBlue.540}",
      "$description": "Use when the pointer is over a selected control."
    }
  }
}
```

Logical names are `semantic.color.background.fill.selected` and `semantic.color.background.fill.selected.hover`. `$root` is storage syntax, not a name part. This applies to every base with children, including `focusRing`, `fill.primary`, `fill.secondary`, `onSecondaryFill`, and the checkbox, radio, switch, and slider-track bases. Use `default` only for a specific domain meaning.

Reference a base as `{semantic.color.focusRing.$root}`. Inside a composite part, use a JSON Pointer instead, such as `"timingFunction": {"$ref": "#/primitive/cubicBezier/easeOut/$root/$value"}`: the DTCG schema rejects `$root` in `{…}` references there.

## Rules

- Use lowerCamelCase (`fontSize`, `letterSpacing`, `iconButton`, `onDark`), except numeric steps and reserved `$root`.
- Match controlled spelling exactly. Preserve CTI+ order and keep repeated roles consecutive.
- Omit meaningless parts. Never use `none` as a placeholder.
- `primitive.dimension.100` is a token. `primitive.dimension` is only a group.
- Primitives name value families/scales. Semantics name intent. Prefer `semantic.color.text.primary`, not `semantic.color.text.gray900`.
- Do not encode themes (`light`/`dark`) in names. Resolver modifiers supply them. `onLight`/`onDark` describe contrast context.

## Examples

Examples from the shared tokens:

```text
primitive.color.transparent
primitive.fontFamily.sansSerif
primitive.fontWeight.700
semantic.color.background.fill.primary.warning.hover
semantic.color.background.radio.selected.hover
semantic.color.background.slider.track.endstop
semantic.color.text.link
semantic.dimension.radius.default
semantic.fontFamily.prose
semantic.typography.code.primary
```

Adapted from Kevin Muldoon's CTI+ approach in ["How to Name Tokens in a Design System"](https://app.hopin.com/events/medium-day-2023/replay/Um91bmR0YWJsZVJlY29yZGluZ0FyY2hpdmU6MTkzODcy).
