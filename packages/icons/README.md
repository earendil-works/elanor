# Elanor icons

Material Symbols Outlined (20px, weight 400), published as four packages with matching exports:

| Package                                                                 | Directory       | Contents                                    |
| ----------------------------------------------------------------------- | --------------- | ------------------------------------------- |
| [`@earendil-works/elanor-icons`](./plain/README.md)                     | `plain/`        | Plain icons as SVG files                    |
| [`@earendil-works/elanor-icons-react`](./plain/react/README.md)         | `plain/react/`  | Plain icons as React components             |
| [`@earendil-works/elanor-icons-boiled`](./boiled/README.md)             | `boiled/`       | Icons with a hand-drawn "boil" as SVG files |
| [`@earendil-works/elanor-icons-boiled-react`](./boiled/react/README.md) | `boiled/react/` | Boiled icons as React components            |

Use a per-icon import such as `@earendil-works/elanor-icons-react/search` in React. For SVG files, use `@earendil-works/elanor-icons/svg/search.svg`. To switch styles, change the package name and keep the subpath.

## Development

Run these commands in `packages/icons/`, the private source package:

```sh
pnpm check    # validate SVGs, complete search tags, and the packages' copies of LICENSE, NOTICE, and provenance.json
pnpm test     # pipeline, geometry, metadata, and React output tests
pnpm refresh  # update sources and the packages' copies of provenance.json
pnpm --filter @earendil-works/elanor-icons... build   # build one package and what it depends on
```

Edit search tags in `metadata.json` and pipeline settings in [`config.ts`](./config.ts). `pnpm refresh` replaces `sources/` with the revision in `provenance.json`. After a refresh, review the upstream license and notices against each SVG package's `NOTICE`.

`plain/` and `boiled/` run `scripts/build.ts` with their variant. Each React package runs `scripts/build-react.ts` on its SVG package and compiles `src/create-icon.tsx`.

See [`LICENSE`](./LICENSE).
