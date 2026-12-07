// `MarkdownBlocks`: which blocks settle, and what they hold. The streaming properties
// (streaming/properties.ts) check the rest over the corpus.
import {expect, test} from 'vitest';

import {MarkdownBlocks, parse} from '../src/core/index.ts';
import {core, settledBlocksNeverChange, streamingEndsAsWhole} from './streaming/properties.ts';
import {toHtml} from './support/to-html.ts';

const sources = (text: string, writing = true) => {
  const {settled, open} = new MarkdownBlocks().update(text, writing);
  return {settled: settled.map((block) => block.source), open: open.source};
};

test('a block settles once it ends in a blank line and two blocks follow it', () => {
  expect(sources('One.\n\nTwo.')).toEqual({settled: [], open: 'One.\n\nTwo.'});
  expect(sources('One.\n\nTwo.\n\nThr')).toEqual({settled: ['One.\n\n'], open: 'Two.\n\nThr'});
});

test('a numbered item does not settle before the next one can join its list', () => {
  expect(sources('1. a\n\n2')).toEqual({settled: [], open: '1. a\n\n2'});
  expect(sources('1. a\n\n2. b\n\nc')).toEqual({settled: [], open: '1. a\n\n2. b\n\nc'});
  expect(sources('1. a\n\n2. b\n\nc\n\nd')).toEqual({
    settled: ['1. a\n\n2. b\n\n'],
    open: 'c\n\nd',
  });
});

test('a block without a blank line after it does not settle', () => {
  expect(sources('# Title\nText\n\nMore\n\nEnd')).toEqual({
    settled: [],
    open: '# Title\nText\n\nMore\n\nEnd',
  });
});

test('settled blocks stay the same objects; only the open rest is new', () => {
  const blocks = new MarkdownBlocks();
  const first = blocks.update('One.\n\nTwo.\n\nThree', true);
  const second = blocks.update('One.\n\nTwo.\n\nThree.\n\nFour', true);
  expect(second.settled[0]).toBe(first.settled[0]);
  expect(second.settled.map((block) => block.source)).toEqual(['One.\n\n', 'Two.\n\n']);
});

test('once the text is complete, every block settles', () => {
  expect(sources('One.\n\nTwo.', false)).toEqual({settled: ['One.\n\n', 'Two.'], open: ''});
  expect(sources('\n\n', false)).toEqual({settled: ['\n\n'], open: ''});
});

test('a text that does not continue the last one starts over', () => {
  const blocks = new MarkdownBlocks();
  blocks.update('One.\n\nTwo.\n\nThree', true);
  expect(blocks.update('Other.\n\nText', true)).toEqual({
    settled: [],
    open: {source: 'Other.\n\nText', taskOffset: 0},
  });
});

test('each block knows the task items before it', () => {
  const {settled, open} = new MarkdownBlocks().update(
    '- [ ] a\n\nText\n\n- [x] b\n  - [ ] c\n\n> - [ ] d\n\nEnd\n\nMore',
    true,
  );
  expect(settled.map((block) => block.taskOffset)).toEqual([0, 1, 1, 3]);
  expect(open.taskOffset).toBe(4);
});

test('a text with \\r\\n or \\r line breaks settles as one with \\n', () => {
  expect(sources('One.\r\n\r\nTwo.\r\rThree')).toEqual({
    settled: ['One.\n\n'],
    open: 'Two.\n\nThree',
  });
  const blocks = new MarkdownBlocks();
  blocks.update('One.\r\n\r', true);
  expect(blocks.update('One.\r\n\r\nTwo.\r\n\r\nThree', true).settled[0]?.source).toBe('One.\n\n');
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
])('blocks without blank lines between them stream as the whole text: %s', (_, text) => {
  expect(() => settledBlocksNeverChange(core, text)).not.toThrow();
  expect(() => streamingEndsAsWhole(core, text)).not.toThrow();
});

test('a reference link whose definition is in another block stays text', () => {
  const blocks = new MarkdownBlocks();
  const text = 'See [the docs][docs].\n\nMore.\n\nEnd.\n\n[docs]: https://example.com\n';
  const {settled} = blocks.update(text, false);
  const html = settled
    .map((block) => toHtml(parse(block.source, {breaks: false, taskOffset: block.taskOffset})))
    .join('');
  expect(html).toBe('<p>See [the docs][docs].</p>\n<p>More.</p>\n<p>End.</p>\n');
});
