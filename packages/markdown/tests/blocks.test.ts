// `MarkdownBlocks`: which blocks settle, and what they hold. The streaming properties
// (streaming/properties.ts) check the rest over the corpus.
import {expect, test} from 'vitest';

import {MarkdownBlocks} from '../src/core/index.ts';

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
