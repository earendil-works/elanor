import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {existsSync, readdirSync, readFileSync} from 'node:fs';
import {createRequire} from 'node:module';

import {build} from 'esbuild';

const result = await build({
  entryPoints: ['consumer.tsx', 'styles.css'],
  bundle: true,
  outdir: 'dist',
  format: 'esm',
  platform: 'browser',
  minify: true,
  metafile: true,
  loader: {'.woff2': 'file'},
});
assert.ok(Object.keys(result.metafile.outputs).some((path) => path.endsWith('.woff2')));

for (const entry of ['niphra-serif', 'niphra-sans', 'niphra-mono', 'departure-mono']) {
  const url = import.meta.resolve(`@earendil-works/elanor-fonts/${entry}.css`);
  for (const [, path] of readFileSync(new URL(url), 'utf8').matchAll(
    /url\(['"]?([^'")]+)['"]?\)/g,
  )) {
    assert.ok(existsSync(new URL(path, url)), `Missing font: ${path}`);
  }
}
for (const brand of ['radius', 'pi', 'earendil', 'lefos', 'elanor']) {
  const url = import.meta.resolve(`@earendil-works/design-tokens/${brand}.catalog.json`);
  assert.equal(JSON.parse(readFileSync(new URL(url), 'utf8')).schemaVersion, 2);
}

for (const name of ['elanor-icons-react', 'elanor-icons-boiled-react']) {
  for (const subpath of ['', '/search']) {
    const icons = await build({
      stdin: {
        contents: `export {SearchIcon} from '@earendil-works/${name}${subpath}';`,
        resolveDir: process.cwd(),
      },
      bundle: true,
      write: false,
      format: 'esm',
      external: ['react', 'react/*'],
      metafile: true,
      minify: true,
    });
    const retained = Object.values(icons.metafile.outputs).flatMap(({inputs}) =>
      Object.entries(inputs)
        .filter(
          ([path, {bytesInOutput}]) =>
            path.includes(`/${name}/dist/`) &&
            bytesInOutput > 0 &&
            !/\/(index|create-icon)\.js$/.test(path),
        )
        .map(([path]) => path),
    );
    assert.equal(retained.length, 1);
    assert.ok(retained[0].endsWith('/search.js'));
  }
}
// Bundle dependencies to test tree-shaking, not externalization.
const behaviors = await build({
  stdin: {
    contents: `export {
      announce, enhance, createCopyButton, createLinkedHeading, createCollapsible,
      createScrollArea, createPopover, createModal, createSideNavigation,
      createTableOfContents, createTableOfContentsMenu, createSearchDialog,
      createTopNavigationMenu,
    } from '@earendil-works/elanor-react';`,
    resolveDir: process.cwd(),
  },
  bundle: true,
  write: false,
  format: 'esm',
  platform: 'browser',
  minify: true,
  metafile: true,
});
for (const output of Object.values(behaviors.metafile.outputs)) {
  assert.equal(output.imports.length, 0, 'Behavior bundle must be self-contained');
  for (const [path, {bytesInOutput}] of Object.entries(output.inputs)) {
    if (bytesInOutput > 0 && path !== '<stdin>') {
      assert.ok(
        path.includes('/@earendil-works/elanor-react/dist/'),
        `Unexpected behavior runtime: ${path}`,
      );
    }
  }
}

const announcer = await build({
  stdin: {
    contents: `export {announce} from '@earendil-works/elanor-react';`,
    resolveDir: process.cwd(),
  },
  bundle: true,
  write: false,
  format: 'esm',
  platform: 'browser',
  minify: true,
  metafile: true,
});
const announcerInputs = Object.values(announcer.metafile.outputs).flatMap(({inputs}) =>
  Object.entries(inputs)
    .filter(([path, {bytesInOutput}]) => bytesInOutput > 0 && path !== '<stdin>')
    .map(([path]) => path),
);
assert.deepEqual(
  announcerInputs.map((path) => path.replace(/^.*\/elanor-react\/dist\//, '')),
  ['announce/announce.js'],
  'announce must bundle alone',
);

// Every export resolves to a packed file also with the `source` condition, as for an app that runs
// its own sources with `node --conditions=source`: a `source` export would point at unpacked files.
const scope = new URL('node_modules/@earendil-works/', import.meta.url);
for (const name of readdirSync(scope)) {
  const {exports} = JSON.parse(readFileSync(new URL(`${name}/package.json`, scope), 'utf8'));
  const subpaths = typeof exports === 'string' ? ['.'] : Object.keys(exports ?? {});
  for (const subpath of subpaths.filter((path) => !path.includes('*'))) {
    const specifier = `@earendil-works/${name}${subpath.slice(1)}`;
    const resolved = spawnSync(
      process.execPath,
      [
        '--conditions=source',
        '--input-type=module',
        '--eval',
        `console.log(import.meta.resolve(${JSON.stringify(specifier)}))`,
      ],
      {encoding: 'utf8'},
    );
    assert.equal(resolved.status, 0, `${specifier} doesn't resolve: ${resolved.stderr}`);
    const url = new URL(resolved.stdout.trim());
    assert.ok(existsSync(url), `${specifier} resolves to a file not packed: ${url.pathname}`);
  }
}

// Markdown reads Markdown with the app's one copy of marked, a peer: here 18.3.0, the oldest of its
// range. Its core loads with it, the changed text rule included, and parses with it.
const markdownManifest = new URL('elanor-markdown/package.json', scope);
const {dependencies, peerDependencies} = JSON.parse(readFileSync(markdownManifest, 'utf8'));
assert.equal(dependencies?.marked, undefined, 'marked must be a peer dependency of Markdown');
assert.ok(peerDependencies?.marked, 'Markdown must name marked as a peer dependency');
assert.equal(
  createRequire(markdownManifest).resolve('marked/package.json'),
  createRequire(import.meta.url).resolve('marked/package.json'),
  'Markdown must use the app’s copy of marked',
);
const {parse} = await import('@earendil-works/elanor-markdown/core');
assert.equal(parse('Area $x$')[0]?.children?.[1]?.type, 'math');

// Neither highlighter is installed here: the themes must load without them.
const {default: shikiTheme} = await import('@earendil-works/elanor-code-themes/shiki');
const {default: highlightsTheme} = await import('@earendil-works/elanor-code-themes/highlights');
assert.equal(shikiTheme.fg, 'var(--semantic-color-text-code)');
assert.equal(highlightsTheme.cssVariables.prefix, '--semantic-color-text-code-');

console.log(
  'Packed consumer passed: types, React-free behaviors, production JS/CSS/fonts, both icon variants, the code themes, Markdown, and exports also with the source condition.',
);
