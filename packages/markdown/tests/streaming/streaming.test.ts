// The streaming properties (properties.ts) over each answer in tests/corpus, streamed one character
// at a time. They fail until the parts they need land; flip each `test.fails` to `test` then:
// - settled blocks never change: `MarkdownBlocks`
// - streaming ends as the whole text: `MarkdownBlocks` and `parse`
// - no prefix shows syntax: `MarkdownBlocks`, `parse` and `repairOpenEnd`
// - no prefix shows half a formula or diagram: `MarkdownBlocks`, `parse` and `repairOpenEnd`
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

  test.fails('settled blocks never change (pending: MarkdownBlocks)', () => {
    expect(() => settledBlocksNeverChange(core, text)).not.toThrow();
  });

  test.fails('streaming ends as the whole text parsed once (pending: MarkdownBlocks, parse)', () => {
    expect(() => streamingEndsAsWhole(core, text)).not.toThrow();
  });

  test.fails('no prefix shows syntax or an unsafe link (pending: repairOpenEnd)', () => {
    expect(() => noPrefixShowsSyntax(core, text)).not.toThrow();
  });

  test.fails('no prefix shows half a formula or diagram (pending: repairOpenEnd)', () => {
    expect(() => noPrefixShowsHalfFormulaOrDiagram(core, text)).not.toThrow();
  });
});
