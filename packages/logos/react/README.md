# `@earendil-works/elanor-logos-react`

React components for the Earendil, Pi, Radius, and Lefos logos. Import a fixed variant if you know the artwork in advance. Use a configurable logo to switch variants at runtime.

```sh
npm install @earendil-works/elanor-logos-react react
```

Earendil grants no license. Contact [brand@earendil.com](mailto:brand@earendil.com) for permission to use these logos.

## Exports

Subpaths are relative to `@earendil-works/elanor-logos-react`. For `earendil`, `pi`, or `lefos`, change both the brand path and the export name. For example, `/pi/symbol` exports `PiSymbol`.

| Subpath                                | Export                                              |
| -------------------------------------- | --------------------------------------------------- |
| `/radius/symbol`                       | `RadiusSymbol`                                      |
| `/radius/symbol-monochrome`            | `RadiusSymbolMonochrome`                            |
| `/radius/lockup-horizontal`            | `RadiusLockupHorizontal`                            |
| `/radius/lockup-horizontal-monochrome` | `RadiusLockupHorizontalMonochrome`                  |
| `/radius/lockup-vertical`              | `RadiusLockupVertical`                              |
| `/radius/lockup-vertical-monochrome`   | `RadiusLockupVerticalMonochrome`                    |
| `/radius`                              | `RadiusLogo`                                        |
| Package root                           | `EarendilLogo`, `PiLogo`, `RadiusLogo`, `LefosLogo` |

## Fixed variants

Import one variant to include only its artwork:

```tsx
import {RadiusSymbol} from '@earendil-works/elanor-logos-react/radius/symbol';

<RadiusSymbol height={24} aria-hidden="true" focusable="false" />;
```

## Configurable logos

The brand component accepts variant props and includes all of the brand's artwork:

```tsx
import {RadiusLogo} from '@earendil-works/elanor-logos-react/radius';

<RadiusLogo lockup="horizontal" monochrome />;
```

## Props

All components forward refs to the SVG. They accept SVG attributes except `width` and `children`, with these options:

- `height`: defaults to `32`. Width follows the artwork's aspect ratio.
- `scheme`: `light`, `dark`, or `auto` (default). The `auto` scheme follows the page's `color-scheme` using CSS `light-dark()`.

Configurable logos also accept:

- `lockup`: `horizontal` or `vertical`. Omit it to render the symbol.
- `monochrome`: defaults to `false`.

The accessible label defaults to the brand name. Use `aria-hidden="true"` for decorative logos.
