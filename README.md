# Elanor

Elanor is Earendil's design system. You supply routing and state, and choose a brand stylesheet.

- [Application setup](https://elanor.earendil.com/application-setup.md): install the React packages and load the stylesheets.
- [Component index for agents](https://elanor.earendil.com/llms.txt): choose a component and fetch its Markdown page for imports, examples, and props.
- [Design API](https://elanor.earendil.com/api/index.json): look up tokens, icons, and logos as JSON.
- [Live examples](https://elanor.earendil.com/components/): try the components in a browser.

## Packages

| Package                                                                 | Package name                                                                                                                                             | Contents                                                         |
| ----------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| [React](./packages/react/README.md)                                     | `@earendil-works/elanor-react`                                                                                                                           | Components built with Base UI and CSS Modules                    |
| [Fonts](./packages/fonts/README.md)                                     | `@earendil-works/elanor-fonts`                                                                                                                           | Niphra Serif, Sans and Mono, DepartureMono                       |
| [Icons](./packages/icons/README.md)                                     | `@earendil-works/elanor-icons`, `@earendil-works/elanor-icons-react`, `@earendil-works/elanor-icons-boiled`, `@earendil-works/elanor-icons-boiled-react` | Material Symbols, plain or with a hand-drawn boil, SVG and React |
| [Logos](./packages/logos/README.md)                                     | `@earendil-works/elanor-logos`, `@earendil-works/elanor-logos-react`                                                                                     | Brand artwork, SVG and React                                     |
| [Design tokens](./packages/design-tokens/README.md)                     | `@earendil-works/design-tokens`                                                                                                                          | Shared and brand-specific tokens, CSS exports                    |
| [Stylelint plugin](./packages/stylelint-plugin-design-tokens/README.md) | `@earendil-works/stylelint-plugin-design-tokens`                                                                                                         | Token usage rules                                                |
| [Code themes](./packages/code-themes/README.md)                         | `@earendil-works/elanor-code-themes`                                                                                                                     | Shiki and Highlights themes in Elanor's code colors              |
| [Markdown](./packages/markdown/README.md)                               | `@earendil-works/elanor-markdown`                                                                                                                        | A safe, streaming Markdown parser and its React rendering        |

For npm releases, see [Releasing to npm](./docs/releases.md).

## Preview packages

Each successful `main` build publishes to [pkg.earendil.com](https://pkg.earendil.com), including the raw SVG packages and the Shiki theme. Use `@main` for the newest build. pkg deletes these builds after 30 days. For a permanent build, use a tagged release.

Install all your Elanor packages from the same build:

```sh
npm i --save-exact --@earendil-works:registry=https://pkg.earendil.com \
  @earendil-works/elanor-react@main @earendil-works/design-tokens@main
```

npm saves `0.0.0-preview.g<sha>` and locks the tarball URL and checksum. `npm ci` installs that commit until the build expires. After that, the URL returns 404.

- To update, rerun the install command. npm doesn't save the registry flag. Without it, `npm update`, a fresh lockfile, and Renovate look for the preview on npm and fail.
- To pin a commit, replace `@main` with `@0.0.0-preview.g<full sha>`. For a permanent release, use its commit too. npm treats `@vX.Y.Z` as a version rather than a pkg label.
- The registry flag applies to every `@earendil-works` package in the command. Install packages from npm under that scope separately. Other scopes still use npm.

Previews pin Elanor dependencies and peers to the same commit's URLs. npm installs missing Elanor peers and rejects mixed builds or npm versions with `ERESOLVE`. pnpm only warns about a missing peer.

The `v0.1.0` to `v0.1.5` releases declare `^0.1.x` peer ranges, which no preview version satisfies. Install them by URL, with every Elanor package from the same release:

```sh
npm i --save-exact https://pkg.earendil.com/@earendil-works/elanor-react@v0.1.5 \
  https://pkg.earendil.com/@earendil-works/design-tokens@v0.1.5
```

To add a package, update `scripts/release/packages.mjs` and Elanor's entry in `earendil-works/pkg/src/config.ts`.

## Development

Use Node.js `>=24.22.1 <25` and pnpm `12.8.2`. pnpm only installs dependency versions published at least seven days ago (`pnpm-workspace.yaml`).

```sh
pnpm install --frozen-lockfile
pnpm check  # formatting, lint, types, tokens
pnpm test
pnpm build  # packages and docs
pnpm dev    # Astro docs server
```

The [docs app](./apps/docs) builds `/llms.txt` entries from the first paragraph of each component page. It builds `/components/<id>.md` from MDX, example source, and JSDoc on the public types and components. See [Writing docs](./packages/react/AGENTS.md#writing-docs).

Use `pnpm format` to format files, or `pnpm lint` to run only linters.
