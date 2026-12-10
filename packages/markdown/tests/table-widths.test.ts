// How wide each table column's text sets, which /core measures as it parses: the app can tell which
// columns fit on a line.
import {expect, test} from 'vitest';

import {parse} from '../src/core/index.ts';

const widths = (markdown: string) => {
  const [table] = parse(markdown);
  return table?.type === 'table' ? table.columnWidths : null;
};

const table = (...rows: string[]) => [rows[0], '|-|-|', ...rows.slice(1)].join('\n');

test('a column is as wide as its widest text, the head included', () => {
  expect(widths(table('| Name | Notes |', '| Ada | First |', '| Grace | Compilers |'))).toEqual([
    5, 9,
  ]);
});

test('markup counts as the text it shows', () => {
  expect(widths(table('| a | b |', '| **bold** | [link](https://example.com) `code` |'))).toEqual([
    4, 9,
  ]);
});

test('a wide character or an emoji counts as two, a grapheme of several characters as one', () => {
  expect(widths(table('| 名前 | 🇩🇪👩‍💻 |', '| café | e\u0301 |'))).toEqual([4, 4]);
  expect(widths(table('| 이름 | ｶﾅ |'))).toEqual([4, 2]);
  // Characters that join the one before: a voiced mark, conjoining jamo, an emoji modifier, a
  // variation selector.
  expect(widths(table('| ｶﾞ | \u1100\u1161 |', '| 👍🏽 | ☺\uFE0F |'))).toEqual([2, 2]);
  // A prepended sign, which joins the letter after it: Malayalam's dot reph, Masaram Gondi's repha.
  expect(widths(table('| \u0d4e\u0d15 | \u{11d46}\u{11d0c} |'))).toEqual([1, 1]);
  // Astral characters, wide and not: a CJK extension character, a mathematical letter.
  expect(widths(table('| 𠀋𠀋 | 𝐀𝐀 |'))).toEqual([4, 2]);
});

test('a line break in a cell starts a new line', () => {
  expect(widths(table('| a<br>longer | b |'))).toEqual([6, 1]);
});

test('every column has a width, also one with empty cells', () => {
  expect(widths(table('| a | |', '| | |'))).toEqual([1, 0]);
});

test('a table that streams in measures the rows that came', () => {
  const rows = ['| a | b |', '|-|-|', '| x | y |', '| wider | z |'];
  const measured = rows.map((_, count) => rows.slice(0, count + 1).join('\n'));
  expect(measured.slice(1).map(widths)).toEqual([
    [1, 1],
    [1, 1],
    [5, 1],
  ]);
});
