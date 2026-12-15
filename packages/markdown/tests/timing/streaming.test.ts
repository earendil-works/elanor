// A text written in chunks, as an answer streams: the time to show every update grows in proportion
// to the text, not to its square, also while one list or table holds all of it.
import {expect, test} from 'vitest';

import {githubTags, MarkdownBlocks, parseBlock, type AllowedTags} from '../../src/core/index.ts';
import {growth, maxGrowth} from './growth.ts';

/**
 * Shows `text` as it streams in 20 characters at a time: its blocks, and the block where it grows,
 * from a copy, as a renderer that keeps the blocks in its own state may have.
 */
function streamed(text: string, allowedTags?: AllowedTags): void {
  const blocks = new MarkdownBlocks({allowedTags});
  for (let end = 20; end < text.length + 20; end += 20) {
    const growing = blocks.update(text.slice(0, end)).open.at(-1);
    if (growing !== undefined) parseBlock({...growing}, {open: true, allowedTags});
  }
}

const lines = (line: (index: number) => string) => (count: number) =>
  Array.from({length: count}, (_, index) => line(index)).join('');

const paragraph = (index: number) => `Step ${index} ran with *emphasis* and \`code\`.\n\n`;

const inDetails = (line: (index: number) => string) => (count: number) =>
  `<details>\n<summary>Log</summary>\n\n${lines(line)(count)}`;

test.each<[string, (size: number) => string, number, AllowedTags?]>([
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
  ['paragraphs in an open <details>, with githubTags', inDetails(paragraph), 100, githubTags],
  // What its paragraphs hold doesn't matter: a tag, or a `<` that isn't one.
  [
    'paragraphs with <kbd> in an open <details>, with githubTags',
    inDetails((i) => `Step ${i}: press <kbd>Enter</kbd> and wait.\n\n`),
    100,
    githubTags,
  ],
  [
    'paragraphs with an autolink in an open <details>, with githubTags',
    inDetails((i) => `Step ${i} see <https://e.com/${i}> and \`code\`.\n\n`),
    100,
    githubTags,
  ],
  [
    'paragraphs with a `Vec<T>` code span in an open <details>, with githubTags',
    inDetails((i) => `Step ${i} returns a \`Vec<T>\` and \`code\`.\n\n`),
    100,
    githubTags,
  ],
  [
    'paragraphs with "1 < 2" in an open <details>, with githubTags',
    inDetails((i) => `Step ${i}: checked that ${i} < ${i + 1} holds.\n\n`),
    100,
    githubTags,
  ],
  [
    'a table with <br> in its cells in an open <details>, with githubTags',
    (count) =>
      `<details>\n<summary>Results</summary>\n\n| name | notes |\n| --- | --- |\n${lines((i) => `| test ${i} | passed in 12 ms<br>no retries |\n`)(count)}`,
    200,
    githubTags,
  ],
  // Deep in tags: 32 deep, past it, and far past it.
  [
    'paragraphs in 32 open <div>s, with githubTags',
    (count) => `${'<div>'.repeat(32)}\n\n${lines(paragraph)(count)}`,
    100,
    githubTags,
  ],
  [
    'paragraphs in 64 open <details>, with githubTags',
    (count) => `${'<details>'.repeat(64)}\n\n${lines(paragraph)(count)}`,
    100,
    githubTags,
  ],
  [
    'paragraphs in 2,000 open <div>s, with githubTags',
    (count) => `${'<div>'.repeat(2_000)}\n\n${lines(paragraph)(count)}`,
    25,
    githubTags,
  ],
  [
    'paragraphs with <b> 32 deep in an open <details>, with githubTags',
    inDetails((i) => `Step ${i}: ${'<b>'.repeat(32)}x${'</b>'.repeat(32)} ran.\n\n`),
    25,
    githubTags,
  ],
  [
    'paragraphs in tables 30 tags deep, with githubTags',
    (count) => `${'<table><tr><td>'.repeat(10)}\n\n${lines(paragraph)(count)}`,
    100,
    githubTags,
  ],
  [
    'paragraphs after a table a browser moves, in an open <details>, with githubTags',
    (count) =>
      `<details>\n\n<table><tr><td>\n\n${lines(paragraph)(count)}</td>x\n\n${lines(paragraph)(count)}`,
    50,
    githubTags,
  ],
  [
    'a list in an open <div>, with githubTags',
    (count) => `<div>\n\n${lines((i) => `- item ${i} with *emphasis*\n`)(count)}`,
    50,
    githubTags,
  ],
  [
    'a list after a closed <details>, with githubTags',
    (count) =>
      `<details>\n<summary>Log</summary>\n\nIt ran.\n\n</details>\n\n${lines((i) => `- item ${i} with *emphasis*\n`)(count)}`,
    50,
    githubTags,
  ],
])('%s streams in time growing with its length', (_, make, size, allowedTags) => {
  expect(growth(make, size, (text) => streamed(text, allowedTags))).toBeLessThan(maxGrowth);
});
