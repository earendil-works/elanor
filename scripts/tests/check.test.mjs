import assert from 'node:assert/strict';
import test from 'node:test';

import {consumerSpecs, validatePackage} from '../release/check.mjs';

test('validatePackage rejects leaked sources and unresolved dependencies', () => {
  const entry = ['@earendil-works/elanor-react', 'packages/react', []];
  const manifest = {
    name: entry[0],
    version: '1.0.0',
    license: 'MIT',
    repository: {directory: entry[1]},
    publishConfig: {access: 'public'},
    exports: './dist/index.js',
  };
  const files = new Set(['LICENSE', 'README.md', 'dist/index.js']);
  validatePackage(manifest, files, entry);
  assert.throws(() => validatePackage(manifest, new Set([...files, 'dist/index.js.map']), entry));
  for (const version of ['workspace:*', 'https://pkg.earendil.com/a@main']) {
    assert.throws(() => validatePackage({...manifest, dependencies: {a: version}}, files, entry));
  }
});

test('validatePackage requires a license file at the package root, or in licenses/ for the fonts', () => {
  const cases = [
    ['@earendil-works/elanor-icons-react', 'Apache-2.0', ['LICENSE'], true],
    ['@earendil-works/elanor-icons-react', 'Apache-2.0', ['dist/LICENSE'], false],
    ['@earendil-works/elanor-react', 'MIT', ['LICENSE.md'], true],
    ['@earendil-works/elanor-react', 'MIT', ['LICENCE'], true],
    ['@earendil-works/elanor-react', 'MIT', ['COPYING'], true],
    ['@earendil-works/elanor-react', 'MIT', ['license.txt'], true],
    ['@earendil-works/elanor-logos-react', 'UNLICENSED', [], true],
    ['@earendil-works/elanor-fonts', 'OFL-1.1', ['licenses/niphra-serif.txt'], true],
    ['@earendil-works/elanor-fonts', 'OFL-1.1', [], false],
  ];
  for (const [name, license, licenseFiles, valid] of cases) {
    const entry = [name, `packages/${name}`, []];
    const manifest = {
      name,
      version: '1.0.0',
      license,
      repository: {directory: entry[1]},
      publishConfig: {access: 'public'},
      exports: null,
    };
    const check = () => validatePackage(manifest, new Set(['README.md', ...licenseFiles]), entry);
    if (valid) check();
    else assert.throws(check, /Missing license file/, `${name}: ${licenseFiles}`);
  }
});

test('consumerSpecs installs planned packages from tarballs and the rest from npm', () => {
  const manifests = [
    {name: '@earendil-works/a', version: '1.0.0'},
    {name: '@earendil-works/b', version: '2.0.0'},
  ];
  const planned = {
    name: '@earendil-works/b',
    version: '2.0.0',
    tarball: 'earendil-works-b-2.0.0.tgz',
  };
  assert.deepEqual(consumerSpecs(manifests, '/out', [planned]), [
    '@earendil-works/a@1.0.0',
    '/out/earendil-works-b-2.0.0.tgz',
  ]);
  assert.throws(() => consumerSpecs(manifests, '/out', [{...planned, version: '1.9.0'}]), /Stale/);
});
