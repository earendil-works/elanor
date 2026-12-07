import {existsSync, readFileSync} from 'node:fs';

import {expect, test} from 'vitest';

const manifest: {exports: Record<string, {source: string}>} = JSON.parse(
  readFileSync(new URL('../package.json', import.meta.url), 'utf8'),
);

test.each(Object.entries(manifest.exports))(
  '%s points its source condition at a file',
  (_, entry) => {
    expect(existsSync(new URL(`../${entry.source}`, import.meta.url))).toBe(true);
  },
);
