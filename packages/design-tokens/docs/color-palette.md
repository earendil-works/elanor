# Shared color palette

The shared palette uses four logo colors, a compatible positive green, a violet for code syntax, and tint-free Graphite.

## Palette model

The build emits each OKLCH key unchanged as `primitive.color.<family>` (`$root` for scaled families). Scales keep its hue, decrease OKHSL lightness linearly, and use bell-curve saturation for quieter extremes. The output is DTCG OKLCH, rounded, with matching hex fallbacks. See [generation details](token-generation.md#color-scale).

Resting colors use core steps `100`–`900` by hundreds, plus `10`, `20` and `880` for structural backgrounds, `60` for the light secondary fills, and `25` for the inverse fill. Other intermediate steps are for hover/active only.

| Family           | Key       |     Hue | Saturation min–max | Purpose                                                   |
| ---------------- | --------- | ------: | -----------------: | --------------------------------------------------------- |
| `cerulianBlue`   | `#4D9ABF` | 231.49° |             10–68% | Logo color. Information, selection, and links             |
| `coralRed`       | `#F08F88` |     25° |             10–92% | Logo color. Negative and destructive states               |
| `creamYellow`    | `#F1BE58` |  82.36° |            50–100% | Logo color. Warning and attention states                  |
| `calamineBlue`   | `#83CCD2` | 202.43° |             10–72% | Logo color. Supporting accent                             |
| `turquoiseGreen` | `#6AB98E` | 158.68° |             10–76% | Compatible green. Positive and success states             |
| `amethystViolet` | `#A798D6` |    295° |             10–72% | Code syntax: types, classes, and built-ins                |
| `graphite`       | `#6E6E6E` |       – |                 0% | Logo wordmark. Neutral content and structural backgrounds |

Logo key hex fallbacks match the logo artwork exactly.

## Standalone colors

Brand black and white are key-only `primitive.color.<name>` tokens for logos and UI, not pure endpoints. Scales calculate between pure white (`0`) and black (`1000`), so `graphite.25` and lighter steps are lighter than `white`.

| Token   | Key (OKLCH L C H) | Hex       |
| ------- | ----------------- | --------- |
| `black` | `0.1776 0 0`      | `#111111` |
| `white` | `0.9731 0 0`      | `#F6F6F6` |

## Print builds

Recipe `print` values become CMYK builds in `com.earendil-works.print`:

| Token          | CMYK, PSO Coated v3 | CMYK, PSO Uncoated v3 |
| -------------- | ------------------- | --------------------- |
| `cerulianBlue` | 66 20 10 6          | 67 15 7 4             |
| `coralRed`     | 1 53 36 0           | 1 50 33 0             |
| `creamYellow`  | 4 26 71 1           | 3 21 70 0             |
| `calamineBlue` | 49 0 18 0           | 44 0 14 0             |
| `graphite`     | 0 0 0 73            | 0 0 0 79              |
| `black`        | 0 0 0 100           | 0 0 0 100             |
| `white`        | 0 0 0 0             | 0 0 0 0               |

Converted from sRGB with LittleCMS, relative colorimetric intent, and black-point compensation. Coated colors are within ΔE2000 1.5. Uncoated paper cannot reach the saturated colors. Neutrals use lightness-matched black ink only. `white` means no ink (paper knockout). Use white spot ink on dark stock. These values are estimates: verify them with a printed proof.

## Logo colors

Use `semantic.color.logo.*` only for logo artwork: `symbol.1`–`4` use the four logo keys. `wordmark` and `earendil` use `graphite` in light mode and `white` in dark. `monochrome` uses `black`/`white`.

## Semantic mapping

| Semantic role                                     | Primitive family |
| ------------------------------------------------- | ---------------- |
| Default primary, information, selected, and links | `cerulianBlue`   |
| Neutral                                           | `graphite`       |
| Warning                                           | `creamYellow`    |
| Negative                                          | `coralRed`       |
| Positive                                          | `turquoiseGreen` |

`calamineBlue` is a supporting brand accent without a semantic status role. `amethystViolet` serves only code syntax.

Structural backgrounds are neutral Graphite in both themes:

| Theme | Canvas                     | Surface                    |
| ----- | -------------------------- | -------------------------- |
| Light | `graphite.10` (`#FCFCFC`)  | `graphite.20` (`#F9F9F9`)  |
| Dark  | `graphite.880` (`#1B1B1B`) | `graphite.900` (`#161616`) |

The surface is a step darker than the canvas in both themes, and close to it, so fills keep nearly the same contrast on either.

Choose a [semantic fill role](token-naming.md#color-fill-roles), not a family name. The default secondary fill uses Graphite. The default and information variants of primary and ghost fills use the same Cerulian Blue steps.

| Fill      | Light rest / hover / active | Dark rest / hover / active |
| --------- | --------------------------- | -------------------------- |
| Primary   | `600` / `640` / `680`       | `600` / `560` / `520`      |
| Secondary | `60` / `80` / `100`         | `800` / `770` / `740`      |
| Ghost     | transparent / 8% / 14%      | transparent / 8% / 14%     |
| Inverse   | `900` / `860` / `820`       | `25` / `80` / `140`        |
| Selected  | `500` / `540` / `580`       | `500` / `460` / `420`      |

Secondary fills use [smaller interaction steps near the canvas](token-generation.md#interaction-steps-near-a-canvas). Primary fills use the full step of `40`.

Ghost hover and active layers use `primitive.number.opacity.80` and `.140` over the background. Neutral layers use black in light mode and white in dark mode. Other variants use step `600` in light mode and `400` in dark mode.

## Contrast audit

Run `pnpm tokens:check:contrast` from the repository root. The check covers the shared palette in both color schemes, not brand overrides. WCAG 2.1 thresholds for the required resting-state pairs are:

- **4.5:1** for text on the canvas, surface, media background, and primary, secondary, and inverse fills. The check includes code syntax and message names on the secondary fill.
- **3:1** for icons, borders that convey information, focus rings, inverse and selected fills, indicators, and switch knobs.
- **3:1** for the inner edge of a primary fill against the canvas and surface. The check composites `border.edge` over the fill first.

All 256 pairs pass. The smallest margin is the dark edge on the negative primary fill against the canvas at **3.04:1**. The dark edge is white at 12% (`primitive.number.opacity.120`), the light one black at 10%.

Project policy excludes hover/active states from conformance checks. Secondary borders, secondary fills against their surroundings, and transparent ghost fills may fall below 3:1 only when decorative or lower-prominence and not the sole cue for a control or state.
