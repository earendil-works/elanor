// Hostile input: text built to make a parser slow or crash. Each case is about 100 KB; it parses
// within a budget generous enough for a slow CI machine, but far below what quadratic work takes.
// The limits it relies on are in src/core/limits.ts.
import {expect, test} from 'vitest';

import {parse} from '../src/core/index.ts';
import type {BlockNode} from '../src/core/index.ts';
import {maxNesting} from '../src/core/limits.ts';
import {toHtml} from './support/to-html.ts';

const budget = 1_500;

function timed(run: () => void): number {
  const start = performance.now();
  run();
  return performance.now() - start;
}

const parseTimed = (markdown: string) =>
  timed(() => parse(markdown, {breaks: false, taskOffset: 0}));

test.each([
  ['emphasis', '*a '.repeat(40_000)],
  ['strong emphasis', '**a '.repeat(30_000)],
  ['underscores', '_a '.repeat(40_000)],
])('%s runs parse in time', (_, markdown) => {
  expect(parseTimed(markdown)).toBeLessThan(budget);
});

const depth = (nodes: readonly BlockNode[]): number =>
  Math.max(
    0,
    ...nodes.map((node) => {
      if (node.type === 'blockquote') return 1 + depth(node.children);
      if (node.type === 'list')
        return 1 + Math.max(...node.children.map((item) => depth(item.children)));
      return 0;
    }),
  );

test.each([
  ['block quotes', `${'> '.repeat(10_000)}x`],
  ['lists', `${'- '.repeat(10_000)}x`],
  ['numbered lists', `${'1. '.repeat(10_000)}x`],
  ['quotes in lists', `${'> - '.repeat(5_000)}x`],
  [
    'indented lists',
    Array.from({length: 300}, (_, level) => `${'  '.repeat(level)}- x`).join('\n'),
  ],
])('%s nested 10,000 deep stop nesting at the limit, the rest as written', (_, markdown) => {
  let nodes: readonly BlockNode[] = [];
  const time = timed(() => {
    nodes = parse(markdown, {breaks: false, taskOffset: 0});
  });
  expect(time).toBeLessThan(budget);
  expect(depth(nodes)).toBe(maxNesting);
});

test('past the nesting limit, the rest of a quote is text as written', () => {
  const html = toHtml(parse(`${'> '.repeat(maxNesting + 2)}x`, {breaks: false, taskOffset: 0}));
  expect(html).toBe(
    `${'<blockquote>\n'.repeat(maxNesting)}<p>&gt; &gt; x</p>\n${'</blockquote>\n'.repeat(maxNesting)}`,
  );
});
