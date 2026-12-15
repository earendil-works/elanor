// `MarkdownBlocks`: which blocks settle, and what they hold. The streaming properties
// (streaming/properties.ts) check the rest over the corpus.
import {expect, test} from 'vitest';

import {MarkdownBlocks, parse, parseBlock} from '../src/core/index.ts';
import {core, settledBlocksNeverChange, streamingEndsAsWhole} from './streaming/properties.ts';
import {toHtml} from './support/to-html.ts';

const sources = (text: string) => {
  const {settled, open} = new MarkdownBlocks().update(text);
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

// Without the blank-line half of the settle rule, none of these fails either: the blank line is the
// boundary marked's lazy continuation and HTML blocks make safe, kept though no text tried shows it.
test.each([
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
])('blocks without blank lines between them stream as the whole text: %s', (_, text) => {
  expect(() => settledBlocksNeverChange(core, text)).not.toThrow();
  expect(() => streamingEndsAsWhole(core, text)).not.toThrow();
});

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
