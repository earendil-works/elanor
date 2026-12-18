// Hostile input: text built to make a parser slow or crash, and what it parses into. How its parse
// time grows is in tests/timing/hostile.test.ts. The limits it relies on are in src/core/limits.ts:
// removing one makes its tests fail.
import {expect, test} from 'vitest';

import {githubTags, parse} from '../src/core/index.ts';
import type {BlockNode, AllowedTags, InlineNode} from '../src/core/index.ts';
import {
  maxAddressLength,
  maxEmailLocalLength,
  maxEmphasisLength,
  maxInlineLength,
  maxInlineNesting,
  maxNesting,
  maxReferenceLength,
  maxStrikethroughLength,
  maxTableCells,
  maxTableColumns,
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
  expect(depth(parse(markdown))).toBe(maxNesting);
});

test('past the nesting limit, the rest of a quote is text as written', () => {
  const html = toHtml(parse(`${'> '.repeat(maxNesting + 2)}x`));
  expect(html).toBe(
    `${'<blockquote>\n'.repeat(maxNesting)}<p>&gt; &gt; x</p>\n${'</blockquote>\n'.repeat(maxNesting)}`,
  );
});

const inlineDepth = (nodes: readonly InlineNode[]): number =>
  Math.max(0, ...nodes.map((node) => ('children' in node ? 1 + inlineDepth(node.children) : 0)));

const paragraphChildren = (markdown: string): readonly InlineNode[] => {
  const [first] = parse(markdown);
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

test('allowed tags nested ten thousand deep stop nesting at the limit', () => {
  const nested = `${'<b>'.repeat(10_000)}x${'</b>'.repeat(10_000)}`;
  expect(inlineDepth(paragraphChildren(nested))).toBe(8);
});

/** A node and what it holds, as far as their depth goes. */
interface Nested {
  readonly type: string;
  readonly name?: string;
  readonly children?: readonly Nested[];
}

/** How deep raw HTML's elements and bold nest: a table's `<tbody>`, which a browser adds, aside. */
const tagDepth = (nodes: readonly Nested[]): number =>
  Math.max(
    0,
    ...nodes.map((node) => {
      const inner = tagDepth(node.children ?? []);
      const tag = node.type === 'strong' || (node.type === 'element' && node.name !== 'tbody');
      return tag ? 1 + inner : inner;
    }),
  );

// Each level, and how deep it nests: 32 tags; a table 30, whose 31st and 32nd tags, `<table><tr>`,
// would hold the 33rd as written, which a browser would move out of it.
const nestings: readonly (readonly [string, (levels: number) => string, number])[] = [
  [
    '<div> in an HTML block',
    (levels) => `${'<div>'.repeat(levels)}x${'</div>'.repeat(levels)}`,
    32,
  ],
  ['<div> across blocks', (levels) => `${'<div>\n\n'.repeat(levels)}x`, 32],
  [
    '<details> in an HTML block',
    (levels) => `${'<details>'.repeat(levels)}x${'</details>'.repeat(levels)}`,
    32,
  ],
  ['<b> in a paragraph', (levels) => `${'<b>'.repeat(levels)}x${'</b>'.repeat(levels)}`, 32],
  ['tables across blocks', (levels) => `${'<table><tr><td>\n\n'.repeat(levels)}x`, 30],
];

test.each(
  nestings.flatMap(([kind, nested, depth]) =>
    [32, 64, 2_000].map((levels) => [kind, levels, nested(levels), depth] as const),
  ),
)(
  'with an allowlist, %s nested %i levels deep nest 32 tags deep at most',
  (_, __, markdown, depth) => {
    expect(tagDepth(parse(markdown, {allowedTags: githubTags}))).toBe(depth);
  },
);

/** `count` levels of `<div>`, each an HTML block of its own, around `markdown`. */
const inDivs = (count: number, markdown: string) => `${'<div>\n\n'.repeat(count)}${markdown}`;

test.each<[string, string, string, AllowedTags?]>([
  [
    '8 deep in a paragraph',
    `${'<b>'.repeat(10)}x${'</b>'.repeat(10)}`,
    `<p>${'<strong>'.repeat(8)}&lt;b&gt;&lt;b&gt;x&lt;/b&gt;&lt;/b&gt;${'</strong>'.repeat(8)}</p>\n`,
  ],
  [
    '8 deep through emphasis',
    `${'<i>'.repeat(4)}*${'<i>'.repeat(5)}x${'</i>'.repeat(5)}*${'</i>'.repeat(4)}`,
    `<p>${'<em>'.repeat(9)}&lt;i&gt;x&lt;/i&gt;${'</em>'.repeat(9)}</p>\n`,
  ],
  [
    "8 deep through a picture's description",
    `${'<b>'.repeat(8)}![<b>x</b>](https://e.com/a.png)${'</b>'.repeat(8)}`,
    `<p>${'<strong>'.repeat(8)}<img src="https://e.com/a.png" alt="&lt;b&gt;x&lt;/b&gt;" />${'</strong>'.repeat(8)}</p>\n`,
  ],
  // A void tag holds nothing, so it nests nothing: the closing tags after it close what's open.
  [
    '8 deep around a void tag',
    `${'<b>'.repeat(8)}x<br>y${'</b>'.repeat(8)} after`,
    `<p>${'<strong>'.repeat(8)}x<br />\ny${'</strong>'.repeat(8)} after</p>\n`,
  ],
  // With an allowlist, 32 deep.
  [
    '32 deep in a paragraph, with an allowlist',
    `${'<b>'.repeat(34)}x${'</b>'.repeat(34)}`,
    `<p>${'<strong>'.repeat(32)}&lt;b&gt;&lt;b&gt;x&lt;/b&gt;&lt;/b&gt;${'</strong>'.repeat(32)}</p>\n`,
    githubTags,
  ],
  [
    '32 deep around a void block tag, with an allowlist',
    `${'<details>'.repeat(32)}<hr>${'</details>'.repeat(32)}\n\nAfter`,
    `${'<details>\n'.repeat(32)}<hr />\n${'</details>\n'.repeat(32)}<p>After</p>\n`,
    githubTags,
  ],
  [
    '32 deep through paragraphs, with an allowlist',
    inDivs(32, 'a <span>b</span>'),
    `${'<div>\n'.repeat(32)}<p>a &lt;span&gt;b&lt;/span&gt;</p>\n${'</div>\n'.repeat(32)}`,
    githubTags,
  ],
  [
    '32 deep through quotes, with an allowlist',
    inDivs(32, '> <div>x'),
    `${'<div>\n'.repeat(32)}<blockquote>\n<p>&lt;div&gt;x</p>\n</blockquote>\n${'</div>\n'.repeat(32)}`,
    githubTags,
  ],
  [
    '32 deep through list items, with an allowlist',
    inDivs(32, '- <b>x</b>'),
    `${'<div>\n'.repeat(32)}<ul>\n<li>&lt;b&gt;x&lt;/b&gt;</li>\n</ul>\n${'</div>\n'.repeat(32)}`,
    githubTags,
  ],
  // A table a browser moves shows as written, and what's after it nests as if it never opened.
  [
    '32 deep after a table a browser moves, with an allowlist',
    inDivs(30, '<table><td>\n\n<p>deep</p>\n\n</td>\n\nstray\n\n'),
    `${'<div>\n'.repeat(30)}<p>&lt;table&gt;&lt;td&gt;</p>\n<p>deep</p>\n<p>stray</p>\n${'</div>\n'.repeat(30)}`,
    githubTags,
  ],
  // In `<code>`, tags are its text, however many.
  [
    '150,000 deep in <code>, with an allowlist',
    `<div><code>${'<b>'.repeat(150_000)}</code></div>`,
    `<div><code>${'&lt;b&gt;'.repeat(150_000)}</code></div>\n`,
    githubTags,
  ],
  // The `<tbody>` and `<tr>` a browser adds to a table aren't written: they count for nothing.
  [
    '32 deep through tables, with an allowlist',
    `<details>${'<table><tr><td>'.repeat(10)}<b>x<b>y</b></b>${'</td></tr></table>'.repeat(10)}</details>`,
    `<details>\n${'<table>\n<tbody>\n<tr>\n<td>\n'.repeat(9)}<table>\n<tbody>\n<tr>\n<td><strong>x&lt;b&gt;y&lt;/b&gt;</strong></td>\n</tr>\n</tbody>\n</table>\n${'</td>\n</tr>\n</tbody>\n</table>\n'.repeat(9)}</details>\n`,
    githubTags,
  ],
])('tags nest %s; deeper ones are text', (_, markdown, html, allowedTags) => {
  expect(toHtml(parse(markdown, {allowedTags}))).toBe(html);
});

test('a paragraph longer than the limit is text as written', () => {
  const markdown = '**a** '.repeat(20_000);
  expect(markdown.length).toBeGreaterThan(maxInlineLength);
  expect(paragraphChildren(markdown)).toEqual([{type: 'text', value: markdown.trimEnd()}]);
});

test('a quote longer than the limit goes on as another quote', () => {
  const html = toHtml(parse('> quote line\n'.repeat(1_000)));
  // 13,000 characters of quote: one of 10,000, and one of the rest.
  expect(html.match(/<blockquote>/g)).toHaveLength(2);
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
  const html = (local: number) => toHtml(parse(`Write to ${'a'.repeat(local)}@example.com`));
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
  expect(parse(table(maxTableColumns, 1))[0]?.type).toBe('table');
  const wide = table(maxTableColumns + 1, 1);
  expect(parse(wide)).toEqual([{type: 'paragraph', children: expect.any(Array)}]);
});

test.each([
  ['64 columns', maxTableColumns],
  ['one column', 1],
])('a table of %s stops at 20,000 cells, the rows past them text', (_, columns) => {
  const [first, ...rest] = parse(table(columns, 30_000));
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
