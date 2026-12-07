import {existsSync, readFileSync} from 'node:fs';

import {expect, test} from 'vitest';

type Subpath = './core' | './react' | './engines';

interface Manifest {
  readonly exports: Readonly<Record<Subpath, {readonly source: string}>> & {
    readonly './markdown.css': string;
  };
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

test('./markdown.css is the stylesheet the build extracts', () => {
  expect(manifest.exports['./markdown.css']).toBe('./dist/markdown.css');
  expect(readFileSync(new URL('../rollup.config.mjs', import.meta.url), 'utf8')).toContain(
    "extract: 'markdown.css'",
  );
});
