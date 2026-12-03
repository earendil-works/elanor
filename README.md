# Elanor

Earendil's design system. It provides UI building blocks. You supply routing, state, and a brand stylesheet.

| Package                                                                 | npm name                                                                                                                                                 | Contents                                                         |
| ----------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| [React](./packages/react/README.md)                                     | `@earendil-works/elanor-react`                                                                                                                           | Components built with Base UI and CSS Modules                    |
| [Fonts](./packages/fonts/README.md)                                     | `@earendil-works/elanor-fonts`                                                                                                                           | Mallos Serif, Commit Mono, and DepartureMono                     |
| [Icons](./packages/icons/README.md)                                     | `@earendil-works/elanor-icons`, `@earendil-works/elanor-icons-react`, `@earendil-works/elanor-icons-boiled`, `@earendil-works/elanor-icons-boiled-react` | Material Symbols, plain or with a hand-drawn boil, SVG and React |
| [Logos](./packages/logos/README.md)                                     | `@earendil-works/elanor-logos`, `@earendil-works/elanor-logos-react`                                                                                     | Brand artwork, SVG and React                                     |
| [Design tokens](./packages/design-tokens/README.md)                     | `@earendil-works/design-tokens`                                                                                                                          | Shared and brand-specific tokens, CSS exports                    |
| [Stylelint plugin](./packages/stylelint-plugin-design-tokens/README.md) | `@earendil-works/stylelint-plugin-design-tokens`                                                                                                         | Token usage rules                                                |
| [Code themes](./packages/code-themes/README.md)                         | `@earendil-works/elanor-code-themes`                                                                                                                     | Shiki and Highlights themes in Elanor's code colors              |

The [docs app](./apps/docs) runs on Astro.

## Preview packages

Each successful main build publishes its packages to [pkg.earendil.com](https://pkg.earendil.com), including raw SVG packages and the Shiki theme.

`main` points to the newest build. Builds expire after 30 days. Versioned releases get a permanent `vX.Y.Z` label, installable by URL (`https://pkg.earendil.com/<name>@vX.Y.Z`). Through the registry, npm would read `@vX.Y.Z` as a version. A dependent that needs a build for longer needs an npm release.

Install through pkg's registry, with every Elanor package you use from the same build:

```sh
npm i --save-exact --@earendil-works:registry=https://pkg.earendil.com \
  @earendil-works/elanor-react@main @earendil-works/design-tokens@main
```

npm saves each package as `0.0.0-preview.g<sha>` and locks that commit's tarball URL and checksum, so `npm ci` keeps installing the same build after `main` moves. Run the command again to move to a newer build, or name one commit with `@0.0.0-preview.g<full sha>`. The flag sends every `@earendil-works` package in that command to pkg, so install npm releases of Elanor packages in a separate command. Packages outside `@earendil-works` keep coming from npm. Elanor's packages on pkg need a login: run `npm login --registry=https://pkg.earendil.com` once. Its token lasts 30 days.

Previews point their Elanor dependencies at the same commit and leave out peer dependencies on Elanor packages, which no preview version satisfies.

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
