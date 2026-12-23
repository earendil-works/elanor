# Releasing to npm

Elanor uses one version number per release. For tag `vX.Y.Z`, publish each [npm package](../scripts/release/packages.mjs) in the release at `X.Y.Z`. Other packages keep their versions, so a package can skip numbers.

For builds from `main` without an npm release, see [Preview packages](../README.md#preview-packages).

## Choose the version and packages

1. Compare each package with its last npm release. Include packages with changes that affect users. Skip packages where only comments, docs or tests changed.
2. Start from the highest stable version across all Elanor release tags and npm packages. Before `1.0.0`, increment the patch number for fixes and additions. For any breaking change, increment the minor number and reset the patch to zero. This includes type changes that break existing TypeScript code.
3. Check the peer ranges that other Elanor packages declare on npm. If a range excludes a new version, include the package that declares it and update its range. Repeat for each package you add.

For example, `elanor-markdown@0.3.1` accepts `elanor-react` at `^0.3.0`. A React update to `0.3.2` fits that range. An update to `0.4.0` requires a Markdown release too.

A direct dependency can stay pinned. You can release `elanor-icons-react` alone because `elanor-react` keeps its exact icon version until its next release.

### Example release sequence

| Change                       | Tag      | Packages to publish                                |
| ---------------------------- | -------- | -------------------------------------------------- |
| Pin a Markdown dependency    | `v0.3.1` | `elanor-markdown`                                  |
| Remove a public React prop   | `v0.4.0` | `elanor-react`, `elanor-markdown`                  |
| Fix a glyph                  | `v0.4.1` | `elanor-fonts`                                     |
| Remove a public design token | `v0.5.0` | `design-tokens`, `elanor-react`, `elanor-markdown` |

In the last example, `elanor-react` needs a new peer range for `design-tokens`. That React release also falls outside the range that `elanor-markdown` accepts.

## First release of a package

npm trusted publishing requires an existing package. For a new package:

1. Run `pnpm release:check <directory>` to build and check the tarballs.
2. Publish each new package in `packages.mjs` order with `npm publish <directory>/<tarball> --access public`. Don't publish from package directories. npm wouldn't resolve the `workspace:` dependencies.
3. Set each package's npm trusted publisher to `earendil-works/elanor` with workflow `publish.yml`.

You don't need a tag for these versions. The publish workflow skips versions already on npm.

## Prepare

1. Set `version` to `X.Y.Z` in `package.json` for each package in the release. The workflow reads package versions from these files, not from the tag.
2. Run `pnpm release:check` to check the packed packages without publishing. For `workspace:^` peers, pnpm uses the peer's version in the checkout as the lower bound.
3. After review, merge the release commit into `main`.

## Publish

Wait for the previous release to finish. Tag the reviewed release commit on `main`. Use the version without a package name. Never move or reuse a tag.

```sh
git tag vX.Y.Z <reviewed-main-commit>
git push origin vX.Y.Z
```

**Publish npm packages** checks new versions against dependencies already on npm, then publishes missing versions in order. After npm succeeds, **Preview packages** creates the permanent `vX.Y.Z` release on pkg without moving `main`.

The tag determines which packages the pkg release includes. Packages you add to `main` later don't appear in it. Don't rename or remove packages on `main` until the pkg release finishes. Otherwise it fails and you can't retry it.

## Write the GitHub release notes

Write the notes by hand. Name the packages and version in the title, for example `elanor-react 0.3.2` or `elanor-react and elanor-markdown 0.4.0`.

- For one package, start with the changes. For several, use a heading for each package you published.
- For each package, review the commits since its last npm release, not just the previous Git tag. Use the squash-merge commit subjects verbatim, including the PR numbers.
- If only a peer range changed, state the new requirement instead. For example: `elanor-markdown` requires `elanor-react` at `^0.4.0`.
- Omit version bumps, internal maintenance and packages you didn't publish.

## Retry

- If npm fails, fix the cause and select **Re-run all jobs**. The workflow skips versions already on npm. Don't rerun only a publish job.
- If pkg fails after npm succeeds, select **Re-run all jobs** on that **Preview packages** run.
- If the code or versions must change, merge a new commit and use a new tag. Never unpublish versions.

## Verify

Run `npm view <package>@<version>` and install from npm in a fresh project.
Check that the tag's **Preview packages** run also succeeded.
