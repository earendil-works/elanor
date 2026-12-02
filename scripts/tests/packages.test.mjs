import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';

import {previewPackages} from '../release/packages.mjs';

test('every listed directory contains the listed package', () => {
  for (const [name, directory] of previewPackages) {
    const manifest = JSON.parse(
      readFileSync(new URL(`../../${directory}/package.json`, import.meta.url), 'utf8'),
    );
    assert.equal(manifest.name, name);
  }
});

test('preview packages list their Elanor dependencies first', () => {
  const names = previewPackages.map(([name]) => name);
  for (const [index, [name, directory]] of previewPackages.entries()) {
    const manifest = JSON.parse(
      readFileSync(new URL(`../../${directory}/package.json`, import.meta.url), 'utf8'),
    );
    for (const field of ['dependencies', 'optionalDependencies', 'peerDependencies']) {
      for (const dependency of Object.keys(manifest[field] ?? {})) {
        if (!names.includes(dependency)) continue;
        assert.ok(names.indexOf(dependency) < index, `${dependency} must precede ${name}`);
      }
    }
  }
});
