// The streaming properties (properties.ts) over each answer in tests/corpus, streamed one character
// at a time. Those that need `repairOpenEnd` fail until it lands; flip their `test.fails` to `test`
// then.
import {readdirSync, readFileSync} from 'node:fs';

import {describe, expect, test} from 'vitest';

import {
  core,
  noPrefixShowsHalfFormulaOrDiagram,
  noPrefixShowsSyntax,
  settledBlocksNeverChange,
  streamingEndsAsWhole,
} from './properties.ts';

const directory = new URL('../corpus/', import.meta.url);
const corpus = readdirSync(directory).filter((file) => file.endsWith('.md'));

describe.each(corpus)('%s', (file) => {
  const text = readFileSync(new URL(file, directory), 'utf8');

  test('settled blocks never change', () => {
    expect(() => settledBlocksNeverChange(core, text)).not.toThrow();
  });

  test('streaming ends as the whole text parsed once', () => {
    expect(() => streamingEndsAsWhole(core, text)).not.toThrow();
  });

  test.fails('no prefix shows syntax or an unsafe link (pending: repairOpenEnd)', () => {
    expect(() => noPrefixShowsSyntax(core, text)).not.toThrow();
  });

  test.fails('no prefix shows half a formula or diagram (pending: repairOpenEnd)', () => {
    expect(() => noPrefixShowsHalfFormulaOrDiagram(core, text)).not.toThrow();
  });
});

test('a text with \\r\\n line breaks streams as one with \\n', () => {
  const text = readFileSync(new URL('setup-steps.md', directory), 'utf8').replaceAll('\n', '\r\n');
  expect(() => settledBlocksNeverChange(core, text)).not.toThrow();
  expect(() => streamingEndsAsWhole(core, text)).not.toThrow();
});
