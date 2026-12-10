# Elanor

Earendil's design system. It provides UI building blocks. You supply routing, state, and a brand stylesheet.

| Package                                                                 | npm name                                                                                                                                                 | Contents                                                         |
| ----------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| [React](./packages/react/README.md)                                     | `@earendil-works/elanor-react`                                                                                                                           | Components built with Base UI and CSS Modules                    |
| [Fonts](./packages/fonts/README.md)                                     | `@earendil-works/elanor-fonts`                                                                                                                           | Niphra Serif, Sans and Mono, DepartureMono                       |
| [Icons](./packages/icons/README.md)                                     | `@earendil-works/elanor-icons`, `@earendil-works/elanor-icons-react`, `@earendil-works/elanor-icons-boiled`, `@earendil-works/elanor-icons-boiled-react` | Material Symbols, plain or with a hand-drawn boil, SVG and React |
| [Logos](./packages/logos/README.md)                                     | `@earendil-works/elanor-logos`, `@earendil-works/elanor-logos-react`                                                                                     | Brand artwork, SVG and React                                     |
| [Design tokens](./packages/design-tokens/README.md)                     | `@earendil-works/design-tokens`                                                                                                                          | Shared and brand-specific tokens, CSS exports                    |
| [Stylelint plugin](./packages/stylelint-plugin-design-tokens/README.md) | `@earendil-works/stylelint-plugin-design-tokens`                                                                                                         | Token usage rules                                                |
| [Code themes](./packages/code-themes/README.md)                         | `@earendil-works/elanor-code-themes`                                                                                                                     | Shiki and Highlights themes in Elanor's code colors              |
| [Markdown](./packages/markdown/README.md)                               | `@earendil-works/elanor-markdown`                                                                                                                        | A safe, streaming Markdown parser and its React rendering        |

The [docs app](./apps/docs) runs on Astro.

## Preview packages

Each successful main build publishes its packages to [pkg.earendil.com](https://pkg.earendil.com), including raw SVG packages and the Shiki theme.

`main` points to the newest build. pkg deletes a main build after 30 days. A versioned release keeps its build permanently under the `vX.Y.Z` label. A dependent that needs a build for longer than 30 days needs a release.

Install through pkg's registry, with every Elanor package you use from the same build:

```sh
npm i --save-exact --@earendil-works:registry=https://pkg.earendil.com \
  @earendil-works/elanor-react@main @earendil-works/design-tokens@main
```

- npm saves each package as `0.0.0-preview.g<sha>` and locks that commit's tarball URL and checksum. `npm ci` keeps installing the same build after `main` moves, until pkg deletes the build. Then the tarball URL returns 404.
- To move to a newer build, run the command again. To install one commit, use `@0.0.0-preview.g<full sha>`. To install a release, use its commit, because npm reads `@vX.Y.Z` as a version, not as pkg's label.
- The flag sends every `@earendil-works` package in that command to pkg. Install npm releases of Elanor packages in a separate command. Packages outside `@earendil-works` keep coming from npm.
- npm doesn't save the flag. `npm update`, a new lockfile and Renovate look for `0.0.0-preview.g<sha>` on npm and fail. Run the install command again instead.

Previews pin their Elanor dependencies and peer dependencies to the same commit's URL. npm refuses to install a preview next to an Elanor package from npm or from another build (`ERESOLVE`), and installs a missing Elanor peer from the same build. pnpm only warns about a missing peer.

The `v0.1.0` to `v0.1.5` releases declare `^0.1.x` peer ranges, which no preview version satisfies. Install them by URL, with every Elanor package from the same release:

```sh
npm i --save-exact https://pkg.earendil.com/@earendil-works/elanor-react@v0.1.5 \
  https://pkg.earendil.com/@earendil-works/design-tokens@v0.1.5
```

To add a package, update `scripts/release/packages.mjs` and Elanor's entry in `earendil-works/pkg/src/config.ts`.

## Development

Requires Node.js ≥24.22.1 <25 and pnpm 12.8.2. pnpm only installs dependency versions published at least seven days ago (`pnpm-workspace.yaml`).

```sh
pnpm install --frozen-lockfile
pnpm check  # formatting, lint, types, tokens
pnpm test
pnpm build  # packages and docs
pnpm dev    # docs dev server
```

Use `pnpm format` to format files, or `pnpm lint` to run only linters.
