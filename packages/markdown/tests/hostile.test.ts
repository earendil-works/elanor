// Hostile input: text built to make a parser slow or crash. Each case is up to about 100 KB, under
// `maxInlineLength` where it's one paragraph; it parses within a budget generous enough for a slow CI
// machine, but far below what quadratic work takes. The limits it relies on are in
// src/core/limits.ts: removing one makes its tests fail.
import {expect, test} from 'vitest';

import {parse, repairOpenEnd} from '../src/core/index.ts';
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
  maxTagNesting,
} from '../src/core/limits.ts';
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
  ['emphasis', '*a '.repeat(30_000)],
  ['strong emphasis', '**a '.repeat(22_000)],
  ['underscores', '_a '.repeat(30_000)],
  ['single tildes', '~~a~ '.repeat(20_000)],
  ['emphasis openings between punctuation', '.*a'.repeat(30_000)],
  ['underscore openings between punctuation', '._a'.repeat(30_000)],
  ['strong openings between punctuation', '.**a'.repeat(22_500)],
  ['emphasis openings in a numbered list', '1. (*'.repeat(18_000)],
  ['address characters between stops', 'a!'.repeat(45_000)],
  ['file reference starts', '@a:'.repeat(33_000)],
  ['mentions', '@a '.repeat(33_000)],
  ['at signs after words', 'a@ '.repeat(33_000)],
  ['paths opening parentheses', '(@a:b('.repeat(16_000)],
  ['single tildes between letters', 'a~'.repeat(45_000)],
  ['dollars', '$a '.repeat(30_000)],
  ['a run of dollars', '$'.repeat(100_000)],
  ['unclosed \\(', '\\( x '.repeat(20_000)],
  ['unclosed \\[', '\\[ x '.repeat(20_000)],
  ['lines opening display formulas', '$$ a\n'.repeat(20_000)],
  ['display formulas between lines', '$$\nx\n'.repeat(20_000)],
  ['headings between lines', 'x\n# h\n'.repeat(20_000)],
])('%s parse in time', (_, markdown) => {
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
  let children: readonly InlineNode[] = [];
  expect(timed(() => (children = paragraphChildren(markdown)))).toBeLessThan(budget);
  expect(inlineDepth(children)).toBeLessThanOrEqual(maxInlineNesting);
});

test('allowed tags nest 8 deep; deeper tags are text', () => {
  const nested = (count: number) => `${'<b>'.repeat(count)}x${'</b>'.repeat(count)}`;
  expect(timed(() => paragraphChildren(nested(10_000)))).toBeLessThan(budget);
  expect(toHtml(parse(nested(maxTagNesting + 2), {breaks: false, taskOffset: 0}))).toBe(
    `<p>${'<strong>'.repeat(maxTagNesting)}&lt;b&gt;&lt;b&gt;x&lt;/b&gt;&lt;/b&gt;${'</strong>'.repeat(maxTagNesting)}</p>\n`,
  );
});

test('a paragraph longer than the limit is text as written', () => {
  const markdown = '**a** '.repeat(20_000);
  expect(markdown.length).toBeGreaterThan(maxInlineLength);
  expect(paragraphChildren(markdown)).toEqual([{type: 'text', value: markdown.trimEnd()}]);
});

// marked's quote rule is quadratic in a quote's lines: 360 KB, so that without the limit it exceeds
// the budget.
test('a quote continued by lines without `>` parses in time', () => {
  expect(parseTimed('x\n> q\n'.repeat(60_000))).toBeLessThan(budget);
});

test('a quote longer than the limit goes on as another quote', () => {
  const html = toHtml(parse('> quote line\n'.repeat(1_000), {breaks: false, taskOffset: 0}));
  expect(html.match(/<blockquote>/g)).toHaveLength(Math.ceil(13_000 / maxQuoteLength));
  expect(html.match(/quote line/g)).toHaveLength(1_000);
});

test('a web address ending in a run of punctuation parses in time', () => {
  expect(parseTimed(`https://example.com/${')'.repeat(99_000)}`)).toBeLessThan(budget);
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

test.each([
  ['unclosed brackets', '[a '.repeat(30_000)],
  ['emphasis openings', '**a '.repeat(25_000)],
  ['backticks', '`a '.repeat(30_000)],
  [
    'backtick runs of every length',
    Array.from({length: 440}, (_, i) => '`'.repeat(i + 1)).join(' x '),
  ],
  ['dollars before letters', '$a '.repeat(30_000)],
  ['lines opening display formulas', '$$ a\n'.repeat(20_000)],
  ['file references in one word', '@a:b@'.repeat(20_000)],
  ['unfinished tags', '<a '.repeat(30_000)],
  ['spaces before the last word', `${' '.repeat(99_000)}x`],
  ['blank lines in a fence', `\`\`\`\n${'\n'.repeat(99_000)}x`],
  ['a long word before the last', `${'a'.repeat(99_000)} b`],
  ['list items opening emphasis', '- **a\n'.repeat(16_000)],
  ['table rows', '| a |\n'.repeat(16_000)],
])('the open rest repairs in time: %s', (_, source) => {
  expect(timed(() => repairOpenEnd(source))).toBeLessThan(budget);
});
