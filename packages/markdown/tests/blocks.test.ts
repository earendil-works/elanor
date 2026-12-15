// `MarkdownBlocks`: which blocks settle, and what they hold. The streaming properties
// (streaming/properties.ts) check the rest over the corpus.
import {expect, test} from 'vitest';

import {
  githubTags,
  MarkdownBlocks,
  parse,
  parseBlock,
  type AllowedTags,
} from '../src/core/index.ts';
import {seeded, texts} from './support/random.ts';
import {streamedInTime} from './support/time-limit.ts';
import {toHtml} from './support/to-html.ts';

const sources = (text: string, allowedTags?: AllowedTags) => {
  const {settled, open} = new MarkdownBlocks({allowedTags}).update(text);
  return {settled: settled.map((block) => block.source), open: open.map((block) => block.source)};
};

test('a block settles once it ends in a blank line and two blocks follow it', () => {
  expect(sources('One.\n\nTwo.')).toEqual({settled: [], open: ['One.\n\n', 'Two.']});
  expect(sources('One.\n\nTwo.\n\nThr')).toEqual({
    settled: ['One.\n\n'],
    open: ['Two.\n\n', 'Thr'],
  });
});

test('a numbered item does not settle before the next one can join its list', () => {
  expect(sources('1. a\n\n2')).toEqual({settled: [], open: ['1. a\n\n', '2']});
  expect(sources('1. a\n\n2. b\n\nc')).toEqual({settled: [], open: ['1. a\n\n2. b\n\n', 'c']});
  expect(sources('1. a\n\n2. b\n\nc\n\nd')).toEqual({
    settled: ['1. a\n\n2. b\n\n'],
    open: ['c\n\n', 'd'],
  });
});

test('a block without a blank line after it does not settle', () => {
  expect(sources('# Title\nText\n\nMore\n\nEnd')).toEqual({
    settled: [],
    open: ['# Title\n', 'Text\n\n', 'More\n\n', 'End'],
  });
});

test('an element an HTML block opens is one block with what it holds, until it closes', () => {
  expect(sources('<details>\n\nBody.\n\nMore', githubTags)).toEqual({
    settled: [],
    open: ['<details>\n\nBody.\n\nMore'],
  });
  expect(sources('<details>\n\nBody.\n\n</details>\n\nA.\n\nB', githubTags)).toEqual({
    settled: ['<details>\n\nBody.\n\n</details>\n\n'],
    open: ['A.\n\n', 'B'],
  });
  // A table a later block moves holds that block: it decides how the table shows.
  expect(sources('<table>\n\n<b>x\n\nAfter.\n\nEnd', githubTags)).toEqual({
    settled: ['<table>\n\n<b>x\n\n'],
    open: ['After.\n\n', 'End'],
  });
  // A tag the allowlist doesn't draw holds nothing.
  expect(sources('<details>\n\nBody.\n\nMore')).toEqual({
    settled: ['<details>\n\n'],
    open: ['Body.\n\n', 'More'],
  });
});

test('a long list after a closed element stays a block of its own as it grows', () => {
  const blocks = new MarkdownBlocks({allowedTags: githubTags});
  const starts = (text: string) => {
    const {settled, open} = blocks.update(text);
    return [...settled, ...open].map((block) => block.start);
  };
  const text = `<details>\n\nBody.\n\n</details>\n\n${'- an item of the list\n'.repeat(100)}`;
  expect(starts(text)).toEqual([0, 30]);
  expect(starts(`${text}- one more`)).toEqual([0, 30]);
  expect(starts(`${text}- one more\n- and more`)).toEqual([0, 30]);
});

test('a list that ends in a space keeps the blocks before it', () => {
  expect(sources('Intro.\n\n- one ')).toEqual({settled: [], open: ['Intro.\n\n', '- one ']});
});

test('settled blocks stay the same objects, and so do open blocks that did not change', () => {
  const blocks = new MarkdownBlocks();
  const first = blocks.update('One.\n\nTwo.\n\nThree');
  const second = blocks.update('One.\n\nTwo.\n\nThree.\n\nFour');
  expect(second.settled[0]).toBe(first.settled[0]);
  expect(second.settled.map((block) => block.source)).toEqual(['One.\n\n', 'Two.\n\n']);
  // `Two.` settled in the same object it had while open.
  expect(second.settled[1]).toBe(first.open[0]);
  expect(second.open.map((block) => block.start)).toEqual([12, 20]);
});

test('a block keeps where it starts from open to settled', () => {
  const blocks = new MarkdownBlocks();
  const open = blocks.update('One.\n\nTwo').open;
  const {settled} = blocks.update('One.\n\nTwo.\n\nThree.\n\nFour');
  expect(open.map((block) => block.start)).toEqual([0, 6]);
  expect(settled.map((block) => block.start)).toEqual([0, 6]);
});

test('the end of a text settles nothing: a text that goes on continues its list', () => {
  const blocks = new MarkdownBlocks();
  blocks.update('a\n\n- one');
  const {settled, open} = blocks.update('a\n\n- one\n- two');
  expect(settled).toEqual([]);
  expect(open.map((block) => block.source)).toEqual(['a\n\n', '- one\n- two']);
});

test('the end of a text settles nothing: a fence closed after it is one code block', () => {
  const blocks = new MarkdownBlocks();
  blocks.update('```js\nlet a');
  const {open} = blocks.update('```js\nlet a\n```\n\nDone.');
  expect(open.map((block) => block.source)).toEqual(['```js\nlet a\n```\n\n', 'Done.']);
});

test('a text that does not continue the last one starts over', () => {
  const blocks = new MarkdownBlocks();
  blocks.update('One.\n\nTwo.\n\nThree');
  expect(blocks.update('Other.\n\nText')).toEqual({
    settled: [],
    open: [
      {source: 'Other.\n\n', start: 0, taskOffset: 0},
      {source: 'Text', start: 8, taskOffset: 0},
    ],
  });
});

test('each block knows the task items before it', () => {
  const {settled, open} = new MarkdownBlocks().update(
    '- [ ] a\n\nText\n\n- [x] b\n  - [ ] c\n\n> - [ ] d\n\nEnd\n\nMore',
  );
  expect(settled.map((block) => block.taskOffset)).toEqual([0, 1, 1, 3]);
  expect(open.map((block) => block.taskOffset)).toEqual([4, 4]);
});

test('a text with \\r\\n or \\r line breaks settles as one with \\n', () => {
  expect(sources('One.\r\n\r\nTwo.\r\rThree')).toEqual({
    settled: ['One.\n\n'],
    open: ['Two.\n\n', 'Three'],
  });
  const blocks = new MarkdownBlocks();
  blocks.update('One.\r\n\r');
  expect(blocks.update('One.\r\n\r\nTwo.\r\n\r\nThree').settled[0]?.source).toBe('One.\n\n');
});

// Without the blank-line half of the settle rule, none of the texts without blank lines fails
// either: the blank line is the boundary marked's lazy continuation and HTML blocks make safe, kept
// though no text tried shows it. Each streams under a time limit: a layout that never ends fails.
test.each<[string, string, typeof githubTags?]>([
  [
    'a quote continued lazily',
    '> quoted line\nlazy continuation\n# Heading\nText after.\n\nMore.\n',
  ],
  ['a list item continued', '- item\n  continued line\nlazy line\n# Heading\nText.\n\nEnd.\n'],
  [
    'indented text after a paragraph',
    'A paragraph\n    indented after it\n# Heading\nText.\n\nEnd.\n',
  ],
  ['an HTML block', '<div>\nhtml\n</div>\nafter the block\n# Heading\nText.\n\nEnd.\n'],
  ['a setext underline after a heading', 'Title\n# Heading\nText\n---\nMore text.\n\nEnd.\n'],
  ['a table before a heading', '| a |\n|---|\n| 1 |\n# Heading\nText.\n\nEnd.\n'],
  ['numbered items around a heading', '1. a\n# Heading\n2. b\n\n3. c\n\nEnd.\n'],
  // marked left a raw `<a>` open into the blocks after its own, where it made no autolink.
  ['a raw link left open', 'Click <a href="https://e.com">\n\nsee https://e.com/b\n\nEnd.\n'],
  // An element's Markdown read in a part still lays out the table it moves.
  [
    'a table a paragraph moves, after an element closed',
    '<div align="center">\n\n# Title\n\n</div>\n<table>\n\nSome text\n\n</table>\n\nAfter the table.\n\nMore.\n\nEnd.\n',
    githubTags,
  ],
  // A part read where a table holds it reads again where it is once the table moves.
  [
    'a table that moves after its cell was read in parts',
    `<div><pre><table><tr><td>\n\n${'Step ran \n  with spaces.\n\n'.repeat(80)}</td></tr>\n\nstray\n\n</table>\n\nAfter.\n\nEnd.\n`,
    githubTags,
  ],
  // The tags past the nesting limit hold the blocks after them, whose closing tags they take.
  [
    'tags past the nesting limit, left open where those around them closed',
    `${'<h1><pre>'.repeat(16)}<div>\n\n</div>\n\nAfter.\n\nMore.\n`,
    githubTags,
  ],
  // A table after the end of a comment that holds blocks: its tags held while they're written, and
  // one that a browser moves shown as written, the layout starting again once.
  [
    'a table written after a comment',
    '<div><!--\n\n--><table><tr><td>z</td></tr></table></div>',
    githubTags,
  ],
  ['a table a browser moves after a comment', '<div><!--\n\n--><table>x</table></div>', githubTags],
  // A `<!--` in a paragraph without its `-->` there is text: its tail waits for the paragraph's end,
  // or for `-->`; one at a line's start holds the rest up to its `-->`.
  [
    'a picture after a `<!--` in a paragraph',
    'abc <!-- <img src="https://e.test/p.png">\n\n-->',
    githubTags,
  ],
  [
    'paragraphs after a `<!--` in a paragraph',
    'Type <!-- to start an HTML comment.\n\nNext paragraph.\n\nLast one.',
    githubTags,
  ],
  [
    'a paragraph after a `<!--` left open at a line start',
    '<!-- unclosed at line start\n\nNext paragraph.',
    githubTags,
  ],
  [
    'a comment that hides a template’s closing tag',
    '<div><template><!--\n\n</template>\n\n-->\n\n<img src="https://e.test/p.png">\n\n</template></div>',
    githubTags,
  ],
  // A code span's `<!--`, `<template>` or `-->` is code: it neither opens a comment nor ends one.
  [
    'a picture in a comment after a `<!--` in a code span',
    'Type `<!--` here. <!-- <img src="https://e.test/p.png"> -->',
    githubTags,
  ],
  [
    'a picture in a comment after a `<!--` in a code span, without an allowlist',
    'Type `<!--` here. <!-- <img src="https://e.test/p.png"> -->',
  ],
  [
    'a picture in a comment after a `<template>` in a code span',
    'Type `<template>` here. <!-- <img src="https://e.test/p.png"> -->',
    githubTags,
  ],
  [
    'a picture in a comment after a `-->` in a code span',
    'Type `-->` here. <!-- <img src="https://e.test/p.png"> -->',
    githubTags,
  ],
  [
    'a task in a comment after a `<!--` in a code span',
    'Type `<!--` here.\n\n<div><!--\n\n- [ ] hidden\n\n--></div>\n\n- [ ] visible',
    githubTags,
  ],
  [
    'a task in a comment after a `<!--` in a code span, without an allowlist',
    'Type `<!--` here.\n\n<div><!--\n\n- [ ] hidden\n\n--></div>\n\n- [ ] visible',
  ],
  [
    'a task in a comment ended by a `-->` in a code span',
    '<div><!--\n\n- [ ] hidden `-->` x\n\n</div>\n\n- [ ] visible',
    githubTags,
  ],
  // What raw HTML holds draws no task item: the task items after it number from 0.
  [
    'a task in a comment after a `</template>`',
    '<template>\n\n</template><!--\n\n- [ ] hidden\n\n-->\n\n- [ ] visible',
    githubTags,
  ],
  [
    'a task in a `<template>`',
    '<template>\n\n- [ ] hidden\n\n</template>\n\n- [ ] visible',
    githubTags,
  ],
  [
    'a task in a comment in a list item',
    '- [ ] a\n\n  <div><!--\n\n  - [ ] hidden\n\n  -->\n\ntext\n\n- [ ] visible',
    githubTags,
  ],
  [
    'a task in a comment in a quote',
    '> <div><!--\n>\n> - [ ] hidden\n>\n> -->\n\ntext\n\n- [ ] visible',
    githubTags,
  ],
])('%s streams as the whole text', async (_, text, allowedTags) => {
  expect(await streamedInTime(text, allowedTags !== undefined)).toBeNull();
});

/** Pieces of a text whose layout starts again: comments that hold blocks, tables, templates. */
const restarting = [
  '<div><!--',
  '\n\n-->',
  'a <!--',
  '-->',
  '<table>',
  'x',
  '<',
  '<tr><td>',
  '</td>',
  '</table>',
  '<template>',
  '</template>',
  '</div>',
  '\n\n',
];

test(
  '1,000 texts of comments, tables, <div>s and <template>s stream as the whole text, each within a time limit',
  {timeout: 60_000},
  async () => {
    for (const text of texts(seeded(5), restarting, 1_000, 12)) {
      expect({text, broken: await streamedInTime(text, true)}).toEqual({text, broken: null});
    }
  },
);

test('a reference link whose definition is in another block stays text', () => {
  const blocks = new MarkdownBlocks();
  const text = 'See [the docs][docs].\n\nMore.\n\nEnd.\n\n[docs]: https://example.com\n';
  const {settled, open} = blocks.update(text);
  const html = [...settled, ...open]
    .map((block) => toHtml(parse(block.source, {breaks: false, taskOffset: block.taskOffset})))
    .join('');
  expect(html).toBe('<p>See [the docs][docs].</p>\n<p>More.</p>\n<p>End.</p>\n');
});

test('a block in parts keeps its complete parts’ nodes for each `breaks`, as two texts showing it do', () => {
  const list = `${'- an item long enough to make a few parts\n'.repeat(60)}- last`;
  const [block] = new MarkdownBlocks().update(list).open;
  if (block?.parts === undefined) throw new Error('the list streams in one part');
  const firstItem = (breaks: boolean) => {
    const [node] = parseBlock(block, {breaks, open: true}).nodes;
    return node?.type === 'list' ? node.children[0] : undefined;
  };
  const withBreaks = firstItem(true);
  expect(withBreaks).toBeDefined();
  const withoutBreaks = firstItem(false);
  expect(firstItem(true)).toBe(withBreaks);
  expect(firstItem(false)).toBe(withoutBreaks);
});
