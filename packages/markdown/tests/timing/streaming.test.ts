// A text written in chunks, as an answer streams: the time to show every update grows in proportion
// to the text, not to its square, also while one list or table holds all of it.
import {expect, test} from 'vitest';

import {MarkdownBlocks, parseBlock} from '../../src/core/index.ts';
import {growth, maxGrowth} from './growth.ts';

/**
 * Shows `text` as it streams in 20 characters at a time: its blocks, and the block where it grows,
 * from a copy, as a renderer that keeps the blocks in its own state may have.
 */
function streamed(text: string): void {
  const blocks = new MarkdownBlocks();
  for (let end = 20; end < text.length + 20; end += 20) {
    const growing = blocks.update(text.slice(0, end)).open.at(-1);
    if (growing !== undefined) parseBlock({...growing}, {open: true});
  }
}

const lines = (line: (index: number) => string) => (count: number) =>
  Array.from({length: count}, (_, index) => line(index)).join('');

test.each<[string, (size: number) => string, number]>([
  [
    'a list',
    lines((i) => `- item ${i} with *emphasis* and a [link](https://example.com/${i})\n`),
    50,
  ],
  [
    'a numbered list with blank lines',
    lines((i) => `${i + 1}. item ${i} with **strong** text\n\n`),
    60,
  ],
  [
    'a table',
    (count) =>
      `| a | b | c |\n|---|---|---|\n${lines((i) => `| row ${i} | some **text** | \`x\` |\n`)(count)}`,
    80,
  ],
])('%s streams in time growing with its length', (_, make, size) => {
  expect(growth(make, size, streamed)).toBeLessThan(maxGrowth);
});
