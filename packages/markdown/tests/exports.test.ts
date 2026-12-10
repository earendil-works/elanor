// The package's source condition, which the tests and the docs read; scripts/check-dist.mjs checks
// what the build makes.
import {existsSync, readFileSync} from 'node:fs';

import {expect, test} from 'vitest';

type Subpath = './core' | './react' | './engines';

interface Manifest {
  readonly exports: Readonly<Record<Subpath, {readonly source: string}>>;
}

const manifest: Manifest = JSON.parse(
  readFileSync(new URL('../package.json', import.meta.url), 'utf8'),
);

test.each<Subpath>(['./core', './react', './engines'])(
  '%s points its source condition at a file',
  (subpath) => {
    expect(existsSync(new URL(`../${manifest.exports[subpath].source}`, import.meta.url))).toBe(
      true,
    );
  },
);
