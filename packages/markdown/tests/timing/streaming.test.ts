// A text written in chunks, as an answer streams: the time to show every update grows in proportion
// to the text, not to its square, also while one list or table holds all of it, and while
// definitions arrive for the reference links before them.
import {Lexer} from 'marked';
import {expect, test, vi} from 'vitest';

import {
  githubTags,
  MarkdownBlocks,
  parseBlock,
  type AllowedTags,
  type MarkdownBlock,
} from '../../src/core/index.ts';
import {growth, maxGrowth} from './growth.ts';

/**
 * Shows `text` as it streams in 20 characters at a time, as a renderer that keeps what it made of
 * each block does: its blocks, each it hasn't shown, and the block where it grows, from a copy, as
 * a renderer that keeps the blocks in its own state may have.
 */
function streamed(text: string, allowedTags?: AllowedTags): void {
  const blocks = new MarkdownBlocks({allowedTags});
  const shown = new WeakSet<MarkdownBlock>();
  for (let end = 20; end < text.length + 20; end += 20) {
    const {settled, open} = blocks.update(text.slice(0, end), {writing: true});
    const growing = open.at(-1);
    for (const block of [...settled, ...open]) {
      if (block !== growing && !shown.has(block)) parseBlock(block, {allowedTags});
      shown.add(block);
    }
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
    'paragraphs with reference links, then their definitions',
    (count) =>
      `${lines((i) => `Step ${i} follows [the guide][g${i}] and [the notes][n${i % 7}].\n\n`)(count)}${lines((i) => `[g${i}]: https://example.com/guide/${i}\n\n`)(count)}${lines((i) => `[n${i}]: https://example.com/notes/${i}\n\n`)(7)}`,
    50,
  ],
  [
    'definitions, then paragraphs with reference links to them',
    (count) =>
      `${lines((i) => `[g${i}]: https://example.com/guide/${i}\n\n`)(count)}${lines((i) => `Step ${i} follows [the guide][g${i}].\n\n`)(count)}`,
    50,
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

/**
 * The heap the blocks of `text` keep once it streamed in, 20 characters at a time; with `forks`,
 * each update from a fork, after another fork's update that's discarded, as React's discarded
 * renders leave them.
 */
function keptHeap(text: string, forks: boolean): number {
  const collect = globalThis.gc;
  if (collect === undefined) throw new Error('The timing tests run with --expose-gc.');
  collect();
  const before = process.memoryUsage().heapUsed;
  let blocks = new MarkdownBlocks();
  for (let end = 20; end < text.length + 20; end += 20) {
    const written = text.slice(0, end);
    if (forks) {
      blocks.fork().update(written, {writing: true});
      blocks = blocks.fork();
    }
    blocks.update(written, {writing: true});
  }
  collect();
  const kept = process.memoryUsage().heapUsed - before;
  blocks.update(text);
  return kept;
}

/** Below this, the heap the smaller text keeps tells nothing: it counts as this much. */
const smallHeap = 1 << 20;

const definitions = lines((i) => `[${i}]: https://example.com/${i}\n\n`);

test.each<[string, (size: number) => string, boolean?]>([
  ['definitions, each in a block of its own', definitions],
  ['definitions, each in a block of its own, after a discarded fork', definitions, true],
  [
    'paragraphs with reference links, then their definitions',
    (count) =>
      `${lines((i) => `Step ${i} follows [the guide][g${i}].\n\n`)(count)}${lines((i) => `[g${i}]: https://example.com/guide/${i}\n\n`)(count)}`,
  ],
])('%s keep memory growing with their length', (_, make, forks = false) => {
  const small = Math.max(keptHeap(make(600), forks), smallHeap);
  expect(keptHeap(make(2_400), forks) / small).toBeLessThan(maxGrowth);
});

/** How many characters marked's block pass reads while `text` streams in, 20 at a time. */
function lexedWhileStreaming(text: string): number {
  const read = vi.spyOn(Lexer.prototype, 'blockTokens');
  const blocks = new MarkdownBlocks();
  for (let end = 20; end < text.length + 20; end += 20)
    blocks.update(text.slice(0, end), {writing: true});
  const lexed = read.mock.calls.reduce((sum, [source]) => sum + source.length, 0);
  read.mockRestore();
  return lexed;
}

test.each<[string, (size: number) => string]>([
  [
    'sections whose paragraph runs into a list, as answers often have them',
    lines(
      (i) =>
        `## Step ${i}\n\nHere is what to do next:\n- check the \`config\` file\n- run **the tests** again\n\nThen go on to the next part.\n\n`,
    ),
  ],
])('%s are read in proportion to their length', (_, make) => {
  expect(lexedWhileStreaming(make(320)) / lexedWhileStreaming(make(80))).toBeLessThan(maxGrowth);
});
