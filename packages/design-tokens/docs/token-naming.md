# Token naming

Names use an adapted **CTI+** taxonomy:

```text
<layer>.<category+>[.<type>][.<item>][.<variant...>][.<subitem...>][.<state...>][.<context>]
```

Keep this order. Every name needs `layer`, `category`, and at least one more part that carries meaning. The build target supplies the domain (`radius`, `pi`, `earendil`, or `lefos`). Do not repeat it in shared names.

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
- `none`, `default`, `full`, `rest`, `hidden`, `visible`, `pulse`, `stale`, `pending`, `dragging`, `hover`, `focus`, `active`, `selected`, `checked`, `disabled`, `visited`. Reserve `none` for explicit zero spacing and `full` for radii. `rest` is the value when nothing moves (`scale.rest`, `travel.rest`). `hidden` and `visible` are the ends of a fade. `pulse` is the far end of a repeating loading pulse. `stale` is content shown while its replacement loads. `pending` is something waiting for its turn, such as a queued message. `dragging` is an element a person drags, shown where it was until they drop it.

Examples:

```text
semantic.color.typography.text.heading.primary.strong.hover.onDark

layer:      semantic
categories: color, typography
type:       text
item:       heading
variants:   primary, strong
state:      hover
context:    onDark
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
| `primitive` | `dimension`    | `borderWidth`, `breakpoint`, `fontSize`, `letterSpacing`                 |
| `primitive` | `number`       | `fontScale`, `layer`, `lineHeight`, `opacity`, `scale`                   |
| `semantic`  | `color`        | `background`, `border`, `focusRing`, `icon`, `text`                      |
| `semantic`  | `dimension`    | `blur`, `borderWidth`, `breakpoint`, `radius`, `size`, `space`, `travel` |
| `semantic`  | `number`       | `opacity`, `layer`, `scale`, `fontScale`                                 |
| `semantic`  | `fontFamily`   | `prose`, `ui`, `code`                                                    |
| `semantic`  | `fontWeight`   | `emphasis`, `ui`                                                         |
| `semantic`  | `typography`   | `code`, `heading`, `primary`, `prose`, `secondary`, `ui`                 |
| `semantic`  | `transition`   | `feedback`, `fade`, `movement`, `pulse`, `spin`, `stale`                 |
| `semantic`  | `duration`     | `confirmation`, `loading`, `press`                                       |

Context-neutral tokens stand directly under their category because they apply in any text context: `semantic.fontWeight.emphasis`, and `semantic.typography.primary` and `.secondary`, which the `textContext` modifier resolves to the UI styles in interfaces and the prose styles in long-form content. `fontWeight.ui.*` and `typography.ui.*` are for interface text only.

Omitted primitive categories have no `type`. Continue with the next applicable part. Document new controlled values here before use. Do not add synonyms such as both `background` and `surface` as types.

## Background surface roles

`semantic.color.background.canvas` is the page/application background. `background.surface` is for cards, panels, and sections. Surfaces express purpose, not nesting depth. Reuse them with borders, spacing, or shadows. Add elevation/context variants only when those cannot meet a demonstrated need.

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

- **Primary:** base brand treatment plus `neutral`, `information`, `negative`, and `positive`. Base and information share Cerulian Blue for now, but retain distinct intent. All primary variants use the shared `text.onPrimaryFill` and `icon.onPrimaryFill`. Add a variant-specific content token only when its color must differ.
- **Secondary:** base plus `information`, `warning`, `negative`, and `positive`. Keep background, text, and icon status paths parallel, as in the preceding example.
- **Ghost:** base plus the primary variants. Resting values are transparent, so the parent shows through. Hover/active are translucent layers of Cerulian Blue (base/information), black or white (neutral), Coral Red (negative), or Turquoise Green (positive), so they are a step off any background they lie on: the canvas, a surface or a fill. Do not draw a ring in the same color around them. It doubles at the edge.
- **Selected:** `background.fill.selected` is an accent for selected controls and progress indicators. Use `icon.onSelectedFill` for indicators. No text role exists because current components put no text inside this fill.
- **Data visualization:** `background.fill.dataViz.100` through `.1000` alias the ordered `primitive.color.dataViz` palette for chart series and meter indicators. They are categorical, not status colors. Assign them in series order. No content roles exist.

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

Checkbox/radio bases alias `fill.ghost.neutral`. Selected variants and slider progress alias `fill.selected`. Slider track aliases the neutral secondary fill. Its endstop aliases the primary border. Switch base is its off track, `selected` its on track, and `knob` its movable part. `skeleton` is a loading placeholder, visible on canvas and surfaces in both schemes. It pulses between `opacity.visible` and `opacity.pulse` over `transition.pulse`.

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

`punctuation` also covers operators, `keyword` tag names, `variable` parameters, properties, and attribute names, `number` literals such as `true`, `false`, and `null`, and `type` classes and built-ins. Code sits on the secondary fill used by code snippets and inline code, so every role must meet text contrast against it in both color schemes.

## Motion roles

Transitions are DTCG `transition` composites. Each references one primitive duration, a `primitive.duration.0` delay (except `stale`), and one primitive easing, so a role is a single token. The type says what changes, which also decides what happens when the reader prefers reduced motion:

| Type       | Use for                                                                | Reduced motion           |
| ---------- | ---------------------------------------------------------------------- | ------------------------ |
| `feedback` | Color, background, border, and shadow changes, such as hover and press | Unchanged                |
| `fade`     | Opacity when something appears or disappears                           | Unchanged                |
| `movement` | Position, size, scale, rotation, and height                            | Instant                  |
| `pulse`    | A repeating opacity pulse while content loads, such as a skeleton      | Stopped                  |
| `spin`     | A turn repeated without end while something waits, such as a clock     | Stopped by the component |
| `stale`    | Dimming content while its replacement loads, after a delay             | Unchanged                |

```text
semantic.transition.feedback
semantic.transition.fade
semantic.transition.pulse
semantic.transition.spin
semantic.transition.stale
semantic.transition.movement.popup
semantic.transition.movement.disclosure
semantic.transition.movement.indicator
semantic.transition.movement.press
semantic.transition.movement.release
semantic.transition.movement.drawer
```

Items under `movement` name a purpose (`popup`, `disclosure`, `indicator`) or, as component tokens, a component (`drawer`, `navigationMenu`, `tableOfContents.indicator`). Add a component item only when no shared purpose fits. How far something moves uses the same item names in its own category: `semantic.number.scale.popup` and `semantic.dimension.travel.popup`, with `rest` for the value when nothing moves. Direction is a sign in the component, and rotation stays structural (DTCG has no angle type).

Durations of states rather than motion are `semantic.duration` tokens, not transitions: `semantic.duration.confirmation` is how long a confirmation, such as a copy button's check, stays before the control returns to rest, and `semantic.duration.press` how long a press shows at least, so people see a quick tap. Nothing animates over them, so they stay the same when the reader prefers reduced motion. Components that time a state in JavaScript read it from the element's computed style.

`semantic.duration.loading.delay` sets how long a loading indicator waits before it appears. Projects or containers can override it for all indicators inside them.

Name primitive easings by shape, never by use: `primitive.cubicBezier.<direction>[.<curve>]`. Directions are `linear`, `easeIn`, `easeOut`, and `easeInOut`. `$root` is the CSS keyword curve. Curve families from gentle to strong are `quad`, `cubic`, `quart`, `quint`, and `expo`, and `back` overshoots. Add only standard curves.

## Scale naming

### Magic-number scales

Primitive numeric steps identify positions, not usage or literal units. Usually spaced by `100`, they leave room for intermediate steps. `0` may mean absence. Define generated intermediate steps in recipes, never by hand. Opacity, layer, scale, font scale, duration, and font weight are the direct-value exceptions below.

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

### Font scale

`primitive.number.fontScale.<step>` is a font size factor relative to the surrounding text, with `10000` as the same size (`9375` is `0.9375`). Its finer base than `scale` names sixteenths exactly. Add only steps required by semantic tokens.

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

| Scale                                      | Range                  |
| ------------------------------------------ | ---------------------- |
| Generic padding                            | `xxxSmall`–`xxxxLarge` |
| General size                               | `xxxSmall`–`xLarge`    |
| Generic gap                                | `xxSmall`–`xLarge`     |
| Breakpoints, flow spacing                  | `xSmall`–`xLarge`      |
| Control block padding, control gap, radius | `small`–`large`        |
| Control inline padding                     | `xSmall`–`large`       |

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

Use ordinals for prose/UI styles, action emphasis, or text colors - not headings, interactions, or physical sizes. Add `quaternary`, `quinary`, or later levels only for stable, documented roles.

## Base values with `$root`

Store a base with child variants/states in `$root`, not a `default` child:

```json
"selected": {
  "$root": { "$value": "{primitive.color.cerulianBlue.500}" },
  "hover": { "$value": "{primitive.color.cerulianBlue.600}" }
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

Additional name shapes:

```text
primitive.color.transparent
primitive.fontFamily.sansSerif
primitive.fontWeight.700
semantic.color.background.button.primary.strong.hover
semantic.color.background.option.selected.hover
semantic.color.background.menu.primary.trigger.icon.hover
semantic.color.text.link
semantic.dimension.radius.button
semantic.fontFamily.prose
semantic.typography.code.primary
```

Adapted from Kevin Muldoon's CTI+ approach in ["How to Name Tokens in a Design System"](https://app.hopin.com/events/medium-day-2023/replay/Um91bmR0YWJsZVJlY29yZGluZ0FyY2hpdmU6MTkzODcy).
