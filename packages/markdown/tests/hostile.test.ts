// Hostile input: text built to make a parser slow or crash. Each case is about 100 KB; it parses
// within a budget generous enough for a slow CI machine, but far below what quadratic work takes.
// The limits it relies on are in src/core/limits.ts.
import {expect, test} from 'vitest';

import {parse} from '../src/core/index.ts';

const budget = 1_500;

function parseTimed(markdown: string): number {
  const start = performance.now();
  parse(markdown, {breaks: false, taskOffset: 0});
  return performance.now() - start;
}

test.each([
  ['emphasis', '*a '.repeat(40_000)],
  ['strong emphasis', '**a '.repeat(30_000)],
  ['underscores', '_a '.repeat(40_000)],
])('%s runs parse in time', (_, markdown) => {
  expect(parseTimed(markdown)).toBeLessThan(budget);
});
