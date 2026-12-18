# Primitive token generation

Edit [recipes](../generation/recipes/) for design choices and [generators](../generation/src/generators/) for calculation rules. Run `pnpm tokens:generate` from the repository root to update primitive tokens. Terrazzo reads those files when you build a brand.

## Parts

Paths below are relative to `packages/design-tokens/`:

| Path                         | Purpose                                                      |
| ---------------------------- | ------------------------------------------------------------ |
| `generation/config.json`     | Shared settings. `pixelsPerRem` is the pixel-to-rem baseline |
| `generation/recipes/`        | Scale-specific inputs                                        |
| `generation/schemas/`        | Config and recipe schemas                                    |
| `generation/src/generators/` | Calculation rules                                            |
| `tokens/**/primitive/`       | Generated output, alongside manual leaves                    |

Each recipe needs a `$schema` path relative to the recipe file. The runner uses that path to choose the generator. The examples use paths for `generation/recipes/shared/primitive/`.

Recipe paths mirror the token tree: `generation/recipes/shared/primitive/dimension.json` writes to `tokens/shared/primitive/dimension.tokens.json`. Output paths follow the recipe directory and each patch's DTCG type. The runner discovers recipes without a manifest. Register new output files in the [brand resolver](token-structure.md#resolver-files).

## Output files by DTCG type

Generators return patches containing a DTCG type, destination path, and token subtree. The runner writes each patch to `<type>.tokens.json`, declaring `$type` on the typed group (for example `primitive.dimension`), never the document root. Root types would collide when resolver sources merge, with the last source silently winning.

Namespaces and files follow DTCG types, not recipe categories. Typography therefore writes:

- `primitive.dimension.fontSize` to `dimension.tokens.json`
- `primitive.number.lineHeight` to `number.tokens.json`

Identical or structurally overlapping generated paths, token/group collisions, and conflicting group types fail generation.

## Generated and manual tokens

The runner merges groups and replaces each generated leaf in full. The following metadata identifies the recipe for `primitive.dimension.200`. The catalogue omits this metadata:

```json
{
  "200": {
    "$value": {"value": 0.5, "unit": "rem"},
    "$extensions": {
      "com.earendil-works.generation": {
        "source": "recipes/shared/primitive/dimension.json"
      }
    }
  }
}
```

`source` is relative to `generation/`. After applying patches, the runner deletes marked leaves that no generator emits for that source and path. This includes output from moved or deleted recipes. The runner keeps unmarked manual leaves.

Ownership applies to leaves, not groups. Manual tokens may share a group but not a generated path. Remove `com.earendil-works.generation` when copying a generated token into a manual one, or the runner may replace or remove it.

Generated paths:

| Scale        | Path                                                                                    |
| ------------ | --------------------------------------------------------------------------------------- |
| Font size    | `primitive.dimension.fontSize.<step>`                                                   |
| Line height  | `primitive.number.lineHeight.<step>`                                                    |
| Dimension    | `primitive.dimension.<step>`                                                            |
| Breakpoint   | `primitive.dimension.breakpoint.<step>`                                                 |
| Border width | `primitive.dimension.borderWidth.<step>`                                                |
| Radius       | `primitive.dimension.radius.<step>`, `primitive.dimension.radius.full`                  |
| Opacity      | `primitive.number.opacity.<step>`                                                       |
| Layer        | `primitive.number.layer.<step>`, `primitive.number.layer.below`                         |
| Scale        | `primitive.number.scale.<step>`                                                         |
| Duration     | `primitive.duration.<step>`                                                             |
| Color        | `primitive.color.<name>` (key, or `$root` when scaled), `primitive.color.<name>.<step>` |

Recipes select steps. Omitting one never shifts another step's position or value.

## Typographic scale

Based on Spencer Mortensen's [typographic scale](https://spencermortensen.com/articles/typographic-scale/):

```text
f0 = 12px
r = 2
n = 5
fi = f0 * r^(i / n)
```

Token `100` is index `-1` (rounded to `10px`). Each `100` advances one note. Token `1700` is index `15` (`96px`).

```json
{
  "$schema": "../../../schemas/typography.recipe.schema.json",
  "path": ["primitive"],
  "steps": [100, 200, 300, 400],
  "lineHeight": {
    "anchors": [
      {"fontSizePx": 10, "ratio": 1.2},
      {"fontSizePx": 16, "ratio": 1.45},
      {"fontSizePx": 84, "ratio": 1.1}
    ],
    "gridTiers": [
      {"minFontSizePx": 0, "gridPx": 4},
      {"minFontSizePx": 48, "gridPx": 8}
    ]
  }
}
```

Font sizes round to whole pixels, then convert to rem. Line heights multiply the rounded size by a target ratio and snap to the nearest grid multiple, never below the font size. `gridTiers` must start at `0px`, ordered by `minFontSizePx`. The highest matching tier wins.

The target ratio comes from `lineHeight.anchors`, ordered by `fontSizePx`. Between two anchors it interpolates on a logarithmic font-size axis, so each scale step changes it by a similar amount. Outside the anchors the nearest anchor applies. Small labels get compact leading, body sizes the loosest leading for reading, and display sizes progressively tighter leading.

### Why line heights snap to a grid

Grid-aligned line boxes support the layout's 8px vertical rhythm. Below `48px`, a 4px half-grid avoids excessive changes in leading. Larger type uses the full 8px grid.

The snapped height divided by font size becomes a unitless DTCG ratio, rounded to six decimals, for typography composites. Alignment assumes the configured `pixelsPerRem` base. Components must still account for padding and borders.

## Dimension scale

```text
base = 8px
px = step / 200 * base
```

Steps must be integer multiples of `25` (one pixel). Token `200` is `8px`, `400` is `16px`, and `3200` is `128px`.

```json
{
  "$schema": "../../../schemas/dimension.recipe.schema.json",
  "path": ["primitive"],
  "steps": [0, 25, 50, 100, 150, 200, 300, 400, 600, 800, 1000, 1200, 1400, 1600, 2000, 2400, 3200]
}
```

Values convert to rem using `pixelsPerRem`. At the configured `16`, each pixel is exactly `0.0625rem`.

## Breakpoint scale

```text
base = 16rem
rem = step / 100 * base
```

```json
{
  "$schema": "../../../schemas/breakpoint.recipe.schema.json",
  "path": ["primitive"],
  "steps": [250, 300, 400, 500, 600]
}
```

These produce `40rem`, `48rem`, `64rem`, `80rem`, and `96rem`, matching Tailwind defaults. Rem thresholds respond to the person's default font size. Semantic aliases supply T-shirt names.

## Border width scale

```text
base = 1px
px = base * 2^((step - 100) / 100)
```

```json
{
  "$schema": "../../../schemas/borderWidth.recipe.schema.json",
  "path": ["primitive"],
  "steps": [100, 200, 300]
}
```

Steps ascend in increments of `100`, producing `1px`, `2px`, and `4px`. Widths stay in pixels as intentional stroke sizes, not layout dimensions.

## Border radius scale

```text
base = 3px
px = base * 2^((step - 100) / 100)
```

```json
{
  "$schema": "../../../schemas/radius.recipe.schema.json",
  "path": ["primitive"],
  "steps": [100, 200, 300]
}
```

Steps ascend in increments of `100`, producing `3px`, `6px`, and `12px`. At `pixelsPerRem: 16`, these emit as `0.1875rem`, `0.375rem`, and `0.75rem`.

The generator always emits `primitive.dimension.radius.full` as `100rem`: oversized for pills and typical UI circles without tying the value to a component size.

## Opacity scale

```text
value = step / 1000
```

`0` is transparent, `1000` opaque, `150` is `0.15`, and `400` is `0.4`. Add only steps needed by semantic tokens:

```json
{
  "$schema": "../../../schemas/opacity.recipe.schema.json",
  "path": ["primitive"],
  "steps": [150, 400]
}
```

## Duration scale

```text
milliseconds = step
```

Token `0` is an instant change and `150` is `150ms`. Add only steps needed by semantic tokens:

```json
{
  "$schema": "../../../schemas/duration.recipe.schema.json",
  "path": ["primitive"],
  "steps": [0, 150, 200, 300, 450, 600]
}
```

Define standard easing curves by hand in `primitive.cubicBezier`.

## Transform scale

```text
value = step / 1000
```

Token `1000` is an element's own size and `980` is `0.98`. Add only steps needed by semantic tokens:

```json
{
  "$schema": "../../../schemas/scale.recipe.schema.json",
  "path": ["primitive"],
  "steps": [900, 980, 1000]
}
```

## Layer scale

```text
value = step
below = -1
```

Each step is its own z-index value, like opacity's direct mapping. Factor-of-ten steps leave room for new levels between existing ones:

```json
{
  "$schema": "../../../schemas/layer.recipe.schema.json",
  "path": ["primitive"],
  "steps": [1, 10, 100, 1000]
}
```

The generator always emits `primitive.number.layer.below` (`-1`) for content behind its siblings.

## Color scale

```text
lightness = 1 - step / 1000
saturation = min + (max - min) * bellCurve(step / 1000)
```

OKHSL lightness falls linearly from pure white (`0`) to pure black (`1000`). These endpoints are not emitted. Omit them from `steps`. Brand `black` and `white` are separate key colors. The reserved name `transparent` is always emitted with black components and zero alpha.

Core steps are multiples of `100`, plus steps near the ends for structural backgrounds and quiet fills (multiples of `10`, and `25`). The generator makes other intermediate steps for interactions only. Resting semantic colors must not reference them.

The normalized Gaussian saturation curve reaches `max` at `500` and `min` at both endpoints, keeping extremes quieter than mid-tones.

Each recipe color has a `name` and:

- `key`: an in-sRGB DTCG OKLCH value, emitted unchanged as `primitive.color.<name>` with a derived hex fallback. For scaled colors, it becomes the group's `$root`.
- Optional `saturation`: `min` and `max` enable a scale that keeps the key's hue (shared by OKLCH and OKHSL).
- Optional `print`: CMYK builds by profile, emitted in `com.earendil-works.print` on the key token.

```json
{
  "$schema": "../../../schemas/color.recipe.schema.json",
  "path": ["primitive"],
  "steps": [10, 20, 25, 60, 100, 200, 300, 400, 500, 600, 700, 800, 880, 900],
  "interactiveSteps": {
    "distance": 40,
    "states": ["hover", "active"],
    "lighterFrom": [500, 600, 900],
    "darkerFrom": [100, 500, 600],
    "fromCanvas": {
      "ratio": 0.4,
      "rounding": 5,
      "lighterFrom": {"canvas": 880, "steps": [800]},
      "darkerFrom": {"canvas": 10, "steps": [60]}
    }
  },
  "colors": [
    {
      "name": "cerulianBlue",
      "key": {"colorSpace": "oklch", "components": [0.6523, 0.0938, 231.49]},
      "saturation": {"min": 0.1, "max": 0.68}
    },
    {
      "name": "white",
      "key": {"colorSpace": "oklch", "components": [0.9731, 0, 0]}
    }
  ]
}
```

For each color family, `lighterFrom` subtracts distance and `darkerFrom` adds it: once for hover, twice for active. For example, `lighterFrom` with source `600` and distance `40` yields `560` and `520`. Sources may include `0` and `1000`, but derived steps must remain strictly between them. Output names stay numeric. Semantic aliases assign interaction intent.

### Interaction steps near a canvas

The same color change looks larger on a fill close to its background. Use `interactiveSteps.fromCanvas` to reduce the change for these fills:

```text
distance = min(interactiveSteps.distance, round(ratio × |source - canvas| / rounding) × rounding)
```

Use core steps for the canvas and its fills. A fill far from its canvas gets the full `distance`. The shared secondary fills use smaller steps:

| Scheme | Canvas | Source | Distance per state | Hover | Active |
| ------ | -----: | -----: | -----------------: | ----: | -----: |
| Light  |     10 |     60 |                 20 |    80 |    100 |
| Dark   |    880 |    800 |                 30 |   770 |    740 |

colorjs.io calculates OKHSL and emits DTCG `oklch`, rounding lightness/chroma to four decimals and hue to two. Achromatic colors retain numeric input hue for compatibility with Terrazzo 2.4, whose Color.js adapter cannot convert DTCG `none`. Hue has no effect at zero chroma. Six-digit `hex` fallbacks derive from rounded components. OKHSL stays within sRGB, so it needs no gamut mapping.

## Commands

From the repository root:

```bash
pnpm tokens:generate       # Generate primitive files
pnpm tokens:generate:check # Check committed output against recipes
```

`pnpm tokens:check` runs generation checks before DTCG and Terrazzo validation. Root `pnpm check` includes them.

## Adding a brand scale

1. Add a recipe such as `generation/recipes/radius/primitive/typography.json`.
2. Run `pnpm tokens:generate`. For this example, expect `dimension.tokens.json` and `number.tokens.json` under `tokens/radius/primitive/`.
3. Register the files after their shared equivalents in `tokens/radius.resolver.json`. Matching paths override the shared scale.
4. Run `pnpm tokens:check` and `pnpm tokens:build:radius`.
