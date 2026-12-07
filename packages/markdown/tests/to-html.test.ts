// The test helper `toHtml` against the specs' expected HTML, with nodes built by hand.
import {expect, test} from 'vitest';

import type {BlockNode, InlineNode, SafeHref} from '../src/core/index.ts';
import {toHtml} from './support/to-html.ts';

// SAFETY: test data, written as web addresses; only the safety rules may make one in the package.
const href = (address: `https://${string}`) => address as SafeHref;

const text = (value: string): InlineNode => ({type: 'text', value});
const paragraph = (...children: InlineNode[]): BlockNode => ({type: 'paragraph', children});

test('a tight list with a nested list (CommonMark example 323)', () => {
  const nodes: BlockNode[] = [
    {
      type: 'list',
      ordered: false,
      loose: false,
      children: [
        {
          type: 'listItem',
          task: null,
          children: [
            paragraph(text('a')),
            {
              type: 'list',
              ordered: false,
              loose: false,
              children: [{type: 'listItem', task: null, children: [paragraph(text('b'))]}],
            },
          ],
        },
      ],
    },
  ];
  expect(toHtml(nodes)).toBe('<ul>\n<li>a\n<ul>\n<li>b</li>\n</ul>\n</li>\n</ul>\n');
});

test('a loose ordered list that starts at 2', () => {
  const nodes: BlockNode[] = [
    {
      type: 'list',
      ordered: true,
      start: 2,
      loose: true,
      children: [
        {type: 'listItem', task: null, children: [paragraph(text('a'))]},
        {type: 'listItem', task: null, children: [paragraph(text('b'))]},
      ],
    },
  ];
  expect(toHtml(nodes)).toBe(
    '<ol start="2">\n<li>\n<p>a</p>\n</li>\n<li>\n<p>b</p>\n</li>\n</ol>\n',
  );
});

test('task items (GFM example 279)', () => {
  const nodes: BlockNode[] = [
    {
      type: 'list',
      ordered: false,
      loose: false,
      children: [
        {type: 'listItem', task: {checked: false, index: 0}, children: [paragraph(text('foo'))]},
        {type: 'listItem', task: {checked: true, index: 1}, children: [paragraph(text('bar'))]},
      ],
    },
  ];
  expect(toHtml(nodes)).toBe(
    '<ul>\n<li><input disabled="" type="checkbox"> foo</li>\n<li><input checked="" disabled="" type="checkbox"> bar</li>\n</ul>\n',
  );
});

test('a table with aligned columns (GFM example 199)', () => {
  const nodes: BlockNode[] = [
    {
      type: 'table',
      head: {
        type: 'tableRow',
        children: [
          {type: 'tableCell', align: 'center', children: [text('abc')]},
          {type: 'tableCell', align: 'end', children: [text('defghi')]},
        ],
      },
      body: [
        {
          type: 'tableRow',
          children: [
            {type: 'tableCell', align: 'center', children: [text('bar')]},
            {type: 'tableCell', align: 'end', children: [text('baz')]},
          ],
        },
      ],
      columnWidths: [3, 6],
    },
  ];
  expect(toHtml(nodes)).toBe(
    '<table>\n<thead>\n<tr>\n<th align="center">abc</th>\n<th align="right">defghi</th>\n</tr>\n</thead>\n<tbody>\n<tr>\n<td align="center">bar</td>\n<td align="right">baz</td>\n</tr>\n</tbody>\n</table>\n',
  );
});

test('a fenced code block with a language (CommonMark example 142)', () => {
  const nodes: BlockNode[] = [
    {type: 'codeBlock', code: 'def foo(x)\n  return 3\nend', language: 'ruby', open: false},
  ];
  expect(toHtml(nodes)).toBe(
    '<pre><code class="language-ruby">def foo(x)\n  return 3\nend\n</code></pre>\n',
  );
});

test('inline formatting, a link and escaped text', () => {
  const nodes: BlockNode[] = [
    paragraph(
      {type: 'strong', children: [text('bold')]},
      text(' and '),
      {type: 'emphasis', children: [text('<i>')]},
      text(' '),
      {type: 'strikethrough', children: [text('gone')]},
      text(' '),
      {type: 'inlineCode', code: 'a && b'},
      text(' '),
      {
        type: 'link',
        target: {kind: 'web', href: href('https://example.com/?a=1&b=2')},
        title: null,
        children: [text('docs')],
      },
      {type: 'break'},
      {type: 'keyboard', children: [text('Ctrl')]},
    ),
  ];
  expect(toHtml(nodes)).toBe(
    '<p><strong>bold</strong> and <em>&lt;i&gt;</em> <del>gone</del> <code>a &amp;&amp; b</code> <a href="https://example.com/?a=1&amp;b=2">docs</a><br />\n<kbd>Ctrl</kbd></p>\n',
  );
});

test("Elanor's own nodes: formulas, diagrams and an open code block", () => {
  const nodes: BlockNode[] = [
    paragraph(text('Area '), {type: 'math', tex: '\\pi r^2', layout: 'inline'}),
    {type: 'math', tex: 'E = mc^2', layout: 'display'},
    {type: 'diagram', source: 'graph TD; A-->B'},
    {type: 'codeBlock', code: 'const a = 1;', language: 'ts', open: true},
  ];
  expect(toHtml(nodes)).toBe(
    '<p>Area <span data-math="inline">\\pi r^2</span></p>\n<div data-math="display">E = mc^2</div>\n<div data-diagram>graph TD; A--&gt;B</div>\n<pre data-open><code class="language-ts">const a = 1;\n</code></pre>\n',
  );
});
