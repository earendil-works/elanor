// Hostile input: text built to make a parser slow or crash, and what it parses into. How its parse
// time grows is in tests/timing/hostile.test.ts. The limits it relies on are in src/core/limits.ts:
// removing one makes its tests fail.
import {expect, test} from 'vitest';

import {parse} from '../src/core/index.ts';
import type {BlockNode, InlineNode} from '../src/core/index.ts';
import {
  maxAddressLength,
  maxEmailLocalLength,
  maxEmphasisLength,
  maxInlineLength,
  maxInlineNesting,
  maxNesting,
  maxQuoteLength,
  maxReferenceLength,
  maxStrikethroughLength,
  maxTableCells,
  maxTableColumns,
  maxTagNesting,
} from '../src/core/limits.ts';
import {toHtml} from './support/to-html.ts';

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
  expect(depth(parse(markdown, {breaks: false, taskOffset: 0}))).toBe(maxNesting);
});

test('past the nesting limit, the rest of a quote is text as written', () => {
  const html = toHtml(parse(`${'> '.repeat(maxNesting + 2)}x`, {breaks: false, taskOffset: 0}));
  expect(html).toBe(
    `${'<blockquote>\n'.repeat(maxNesting)}<p>&gt; &gt; x</p>\n${'</blockquote>\n'.repeat(maxNesting)}`,
  );
});

const inlineDepth = (nodes: readonly InlineNode[]): number =>
  Math.max(0, ...nodes.map((node) => ('children' in node ? 1 + inlineDepth(node.children) : 0)));

const paragraphChildren = (markdown: string): readonly InlineNode[] => {
  const [first] = parse(markdown, {breaks: false, taskOffset: 0});
  return first?.type === 'paragraph' ? first.children : [];
};

test.each([
  ['emphasis', `${'*'.repeat(5_000)}a${'*'.repeat(5_000)}`],
  ['emphasis around words', `${'*a '.repeat(3_000)}${' a*'.repeat(3_000)}`],
  ['links', `${'[a'.repeat(5_000)}${'](https://example.com)'.repeat(5_000)}`],
  ['brackets', `${'['.repeat(10_000)}a${']'.repeat(10_000)}`],
])('%s nested thousands deep stop nesting at the limit', (_, markdown) => {
  expect(inlineDepth(paragraphChildren(markdown))).toBeLessThanOrEqual(maxInlineNesting);
});

test('allowed tags nest 8 deep; deeper tags are text', () => {
  const nested = (count: number) => `${'<b>'.repeat(count)}x${'</b>'.repeat(count)}`;
  expect(inlineDepth(paragraphChildren(nested(10_000)))).toBe(maxTagNesting);
  expect(toHtml(parse(nested(maxTagNesting + 2), {breaks: false, taskOffset: 0}))).toBe(
    `<p>${'<strong>'.repeat(maxTagNesting)}&lt;b&gt;&lt;b&gt;x&lt;/b&gt;&lt;/b&gt;${'</strong>'.repeat(maxTagNesting)}</p>\n`,
  );
});

test('a paragraph longer than the limit is text as written', () => {
  const markdown = '**a** '.repeat(20_000);
  expect(markdown.length).toBeGreaterThan(maxInlineLength);
  expect(paragraphChildren(markdown)).toEqual([{type: 'text', value: markdown.trimEnd()}]);
});

test('a quote longer than the limit goes on as another quote', () => {
  const html = toHtml(parse('> quote line\n'.repeat(1_000), {breaks: false, taskOffset: 0}));
  expect(html.match(/<blockquote>/g)).toHaveLength(Math.ceil(13_000 / maxQuoteLength));
  expect(html.match(/quote line/g)).toHaveLength(1_000);
});

test('a web address longer than the limit is text', () => {
  const address = (length: number) => `https://example.com/${'a'.repeat(length - 20)}`;
  expect(paragraphChildren(address(maxAddressLength))[0]?.type).toBe('link');
  expect(paragraphChildren(address(maxAddressLength + 1))).toEqual([
    {type: 'text', value: address(maxAddressLength + 1)},
  ]);
});

test('struck text longer than the limit keeps its `~~` as text', () => {
  const struck = (length: number) => `~~${'a'.repeat(length)}~~`;
  expect(paragraphChildren(struck(maxStrikethroughLength))[0]?.type).toBe('strikethrough');
  expect(paragraphChildren(struck(maxStrikethroughLength + 1))).toEqual([
    {type: 'text', value: struck(maxStrikethroughLength + 1)},
  ]);
});

test('an email address with more than 64 characters before its `@` is text', () => {
  const html = (local: number) =>
    toHtml(parse(`Write to ${'a'.repeat(local)}@example.com`, {breaks: false, taskOffset: 0}));
  expect(html(maxEmailLocalLength)).toContain(
    `<a href="mailto:${'a'.repeat(maxEmailLocalLength)}@`,
  );
  expect(html(maxEmailLocalLength + 1)).toBe(
    `<p>Write to ${'a'.repeat(maxEmailLocalLength + 1)}@example.com</p>\n`,
  );
});

test('a paragraph keeps its emphasis among stray stars', () => {
  const children = paragraphChildren('**bold** and *em* and 2 * 3 * 4. '.repeat(100));
  expect(children.filter((node) => node.type === 'strong')).toHaveLength(100);
  expect(children.filter((node) => node.type === 'emphasis')).toHaveLength(100);
});

test('emphasis longer than the limit is text', () => {
  const emphasized = (length: number) => `**${'a'.repeat(length)}**`;
  expect(paragraphChildren(emphasized(maxEmphasisLength - 4))[0]?.type).toBe('strong');
  expect(paragraphChildren(emphasized(maxEmphasisLength))).toEqual([
    {type: 'text', value: emphasized(maxEmphasisLength)},
  ]);
});

test('once a paragraph has spent its search budget, its remaining openings are text', () => {
  const children = paragraphChildren(`${'.*a'.repeat(30_000)} **bold**`);
  expect(children.at(-1)).toEqual({type: 'text', value: expect.stringMatching(/\*\*bold\*\*$/)});
});

test('a file reference as long as the limit is text', () => {
  const reference = (length: number) => `@devbox:${'a'.repeat(length - '@devbox:'.length)}`;
  expect(paragraphChildren(reference(maxReferenceLength - 1))[0]?.type).toBe('fileReference');
  expect(paragraphChildren(reference(maxReferenceLength))).toEqual([
    {type: 'text', value: reference(maxReferenceLength)},
  ]);
});

const table = (columns: number, rows: number) =>
  `${'|a'.repeat(columns)}|\n${'|-'.repeat(columns)}|\n${'|b\n'.repeat(rows)}`;

test('a table of more than 64 columns is text as written', () => {
  expect(parse(table(maxTableColumns, 1), {breaks: false, taskOffset: 0})[0]?.type).toBe('table');
  const wide = table(maxTableColumns + 1, 1);
  expect(parse(wide, {breaks: false, taskOffset: 0})).toEqual([
    {type: 'paragraph', children: expect.any(Array)},
  ]);
});

test.each([
  ['64 columns', maxTableColumns],
  ['one column', 1],
])('a table of %s stops at 20,000 cells, the rows past them text', (_, columns) => {
  const [first, ...rest] = parse(table(columns, 30_000), {breaks: false, taskOffset: 0});
  if (first?.type !== 'table') throw new Error('Not a table');
  const cells = columns * (first.body.length + 1);
  expect(cells).toBeLessThanOrEqual(maxTableCells);
  expect(cells).toBeGreaterThan(maxTableCells - columns);
  expect(rest.map((node) => node.type)).toEqual(['paragraph']);
});

test('a header 5,000 columns wide over 2,000 short rows makes no cells', () => {
  const nodes = parse(`${'|a'.repeat(5_000)}|\n${'|-'.repeat(5_000)}|\n${'|\n'.repeat(2_000)}`, {
    breaks: false,
    taskOffset: 0,
  });
  expect(nodes.map((node) => node.type)).toEqual(['paragraph']);
});
