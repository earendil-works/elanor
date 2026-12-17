# Releasing to npm

Use a Git tag to publish new versions of the [npm packages](../scripts/release/packages.mjs). For builds from `main` without an npm release, see [Preview packages](../README.md#preview-packages).

## First release of a package

npm trusted publishing requires an existing package. For a new package:

1. Run `pnpm release:check <directory>` to build and check the tarballs.
2. Publish each new package in `packages.mjs` order with `npm publish <directory>/<tarball> --access public`. Don't publish from package directories. npm wouldn't resolve the `workspace:` dependencies.
3. Set each package's npm trusted publisher to `earendil-works/elanor` with workflow `publish.yml`.

You don't need a tag for these versions. The publish workflow skips versions already on npm.

## Prepare

1. For each package you want to release, choose a stable `X.Y.Z` version higher than its previous stable versions. Package versions don't need to match each other or the Git tag.
2. If a change depends on another Elanor package's changes, bump both packages in the same release. Icons publish before React. React's `workspace:^` peer range uses the tokens version at the tagged commit as its lower bound.
3. Run `pnpm release:check` to check the packed packages without publishing.
4. After review, merge the changes to `main`.

## Publish

Wait for the previous release to finish. Use a new tag on the reviewed commit from `main`:

```sh
git tag vX.Y.Z <reviewed-main-commit>
git push origin vX.Y.Z
```

**Publish npm packages** checks new versions against dependencies already on npm, then publishes missing versions in order. After npm succeeds, **Preview packages** creates the permanent `vX.Y.Z` release on pkg without moving `main`.

The tag determines which packages the pkg release includes. Packages you add to `main` later don't appear in it. Don't rename or remove packages on `main` until the pkg release finishes. Otherwise it fails and you can't retry it.

## Retry

- If npm fails, fix the cause and select **Re-run all jobs**. The workflow skips versions already on npm. Don't rerun only a publish job.
- If pkg fails after npm succeeds, select **Re-run all jobs** on that **Preview packages** run.
- If the code or versions must change, merge a new commit and use a new tag. Never move tags or unpublish versions.

## Verify

Run `npm view <package>@<version>` and install from npm in a fresh project.
Check that the tag's **Preview packages** run also succeeded.
