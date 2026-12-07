// Hostile input (tests/hostile.test.ts has what it parses into): its parse time grows in proportion
// to its length, not to its square. Each case runs at a size and at four times it, up to about 100 KB,
// under `maxInlineLength` where it's one paragraph. The limits in src/core/limits.ts keep the growth
// linear: removing one makes its case fail. Vitest runs these alone, after the other tests.
import {expect, test} from 'vitest';

import {parse, repairOpenEnd} from '../../src/core/index.ts';
import {growth, maxGrowth, maxGrowthAt8} from './growth.ts';

const parsed = (markdown: string) => {
  parse(markdown);
};

const repeated = (unit: string) => (count: number) => unit.repeat(count);

test.each<[string, (size: number) => string, number]>([
  ['emphasis', repeated('*a '), 7_500],
  ['strong emphasis', repeated('**a '), 5_500],
  ['underscores', repeated('_a '), 7_500],
  ['single tildes', repeated('~~a~ '), 5_000],
  ['emphasis openings between punctuation', repeated('.*a'), 7_500],
  ['underscore openings between punctuation', repeated('._a'), 7_500],
  ['strong openings between punctuation', repeated('.**a'), 5_600],
  ['emphasis openings in a numbered list', repeated('1. (*'), 4_500],
  ['address characters between stops', repeated('a!'), 11_000],
  ['file reference starts', repeated('@a:'), 8_000],
  ['mentions', repeated('@a '), 8_000],
  ['paths opening parentheses', repeated('(@a:b('), 4_000],
  ['single tildes between letters', repeated('a~'), 11_000],
  ['dollars', repeated('$a '), 7_500],
  ['a run of dollars', repeated('$'), 25_000],
  ['unclosed \\(', repeated('\\( x '), 5_000],
  ['unclosed \\[', repeated('\\[ x '), 5_000],
  ['lines opening display formulas', repeated('$$ a\n'), 5_000],
  ['display formulas between lines', repeated('$$\nx\n'), 5_000],
  ['headings between lines', repeated('x\n# h\n'), 5_000],
  ['block quotes nested', (count) => `${'> '.repeat(count)}x`, 2_500],
  ['lists nested', (count) => `${'- '.repeat(count)}x`, 2_500],
  ['numbered lists nested', (count) => `${'1. '.repeat(count)}x`, 2_500],
  ['quotes in lists nested', (count) => `${'> - '.repeat(count)}x`, 1_250],
  ['emphasis nested', (count) => `${'*'.repeat(count)}a${'*'.repeat(count)}`, 1_250],
  ['emphasis around words', (count) => `${'*a '.repeat(count)}${' a*'.repeat(count)}`, 750],
  [
    'links nested',
    (count) => `${'[a'.repeat(count)}${'](https://example.com)'.repeat(count)}`,
    1_250,
  ],
  ['brackets nested', (count) => `${'['.repeat(count)}a${']'.repeat(count)}`, 2_500],
  ['allowed tags nested', (count) => `${'<b>'.repeat(count)}x${'</b>'.repeat(count)}`, 2_500],
  // marked's quote rule is quadratic in a quote's lines.
  ['a quote continued by lines without `>`', repeated('x\n> q\n'), 15_000],
  // A row of a table makes as many cells as its header has.
  [
    'short rows under a wide header',
    (count) => `${'|a'.repeat(64)}|\n${'|-'.repeat(64)}|\n${'|\n'.repeat(count)}`,
    5_000,
  ],
  ['rows of a one-column table', (count) => `|a|\n|-|\n${'|b\n'.repeat(count)}`, 5_000],
  [
    'a web address ending in punctuation',
    (count) => `https://example.com/${')'.repeat(count)}`,
    25_000,
  ],
])('%s parse in time growing with their length', (_, make, size) => {
  expect(growth(make, size, parsed)).toBeLessThan(maxGrowth);
});

// Paragraphs that grow faster than in proportion, but only up to `maxInlineLength`, where they show
// as text: at 8 times their size, up to about 100 KB, they take about 18 to 28 times as long, and
// a quadratic 64 times.
test.each<[string, (size: number) => string, number]>([
  ['at signs after words', repeated('a@ '), 4_000],
  [
    'backtick runs of every length',
    // Runs up to the square root of the size long, so the text's length grows with the size.
    (size) =>
      Array.from({length: Math.round(Math.sqrt(size))}, (_, i) => '`'.repeat(i + 1)).join(' x '),
    23_750,
  ],
])('%s parse in time growing with their length, up to the limit', (_, make, size) => {
  expect(growth(make, size, parsed, {times: 8, limit: maxGrowthAt8})).toBeLessThan(maxGrowthAt8);
});

test.each<[string, (size: number) => string, number]>([
  ['unclosed brackets', repeated('[a '), 7_500],
  ['emphasis openings', repeated('**a '), 6_000],
  ['backticks', repeated('`a '), 7_500],
  ['dollars before letters', repeated('$a '), 7_500],
  ['lines opening display formulas', repeated('$$ a\n'), 5_000],
  ['file references in one word', repeated('@a:b@'), 5_000],
  ['unfinished tags', repeated('<a '), 7_500],
  ['spaces before the last word', (count) => `${' '.repeat(count)}x`, 25_000],
  ['blank lines in a fence', (count) => `\`\`\`\n${'\n'.repeat(count)}x`, 25_000],
  ['a long word before the last', (count) => `${'a'.repeat(count)} b`, 25_000],
  ['list items opening emphasis', repeated('- **a\n'), 4_000],
  ['table rows', repeated('| a |\n'), 4_000],
])('the open rest repairs in time growing with its length: %s', (_, make, size) => {
  expect(growth(make, size, repairOpenEnd)).toBeLessThan(maxGrowth);
});
