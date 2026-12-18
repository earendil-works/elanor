// @vitest-environment jsdom
// The default components: Elanor's, as Markdown's spec has them. Each case checks what a reader or
// the app sees: elements, roles, names, links' targets and the attributes Markdown documents, not
// the markup Elanor's components write around them.
import type {ReactElement, ReactNode} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {expect, test, vi} from 'vitest';

import {githubTags} from '../../src/core/index.ts';
import {Markdown, imageLinks} from '../../src/react/index.ts';
import {html} from './support.tsx';

/** `element` as the server renders it, parsed into a page. */
function page(element: ReactElement) {
  const root = document.createElement('div');
  root.innerHTML = html(element);
  return root;
}

const render = (text: string) => page(<Markdown text={text} />);

/** A link's address and how it opens. */
const opens = (link: Element | null) => ({
  href: link?.getAttribute('href'),
  target: link?.getAttribute('target'),
  rel: link?.getAttribute('rel'),
});

test('headings take their depth as level; web links open in a new tab; local ones are text', () => {
  const shown = render('## Title\n\nSee [docs](https://example.com "Docs") or [notes](notes.md).');
  expect(shown.querySelector('h2')?.textContent).toBe('Title');
  expect(shown.querySelector('p')?.textContent).toBe('See docs or notes.');
  const links = shown.querySelectorAll('a');
  expect(links).toHaveLength(1);
  expect(opens(links[0] ?? null)).toEqual({
    href: 'https://example.com',
    target: '_blank',
    rel: 'noreferrer noopener',
  });
  expect(links[0]?.getAttribute('title')).toBe('Docs');
  expect(links[0]?.getAttribute('data-reveal')).toBe('whole');
});

test('paragraphs, headings and task items each take the direction of their own text', () => {
  const shown = render('## Title\n\nText\n\n- [ ] open');
  expect(['h2', 'p', 'li'].map((name) => shown.querySelector(name)?.getAttribute('dir'))).toEqual([
    'auto',
    'auto',
    'auto',
  ]);
});

test('a mail address opens the mail app, not a tab', () => {
  expect(opens(render('[Write](mailto:a@example.com)').querySelector('a'))).toEqual({
    href: 'mailto:a@example.com',
    target: null,
    rel: null,
  });
});

test('lists keep their start, and each item its marker’s reveal and its own direction', () => {
  const shown = render('3. three\n4. four\n\n- x');
  expect(shown.querySelector('ol')?.getAttribute('start')).toBe('3');
  expect([...shown.querySelectorAll('ol > li')].map((item) => item.textContent)).toEqual([
    'three',
    'four',
  ]);
  expect(shown.querySelector('ul > li')?.textContent).toBe('x');
  for (const item of shown.querySelectorAll('li')) {
    expect([item.getAttribute('dir'), item.getAttribute('data-reveal')]).toEqual([
      'auto',
      'with-next',
    ]);
  }
});

// A reveal hides text by its color: what an element draws itself, a background or a line, would
// show ahead of the text, so it comes in with the text after it, or a key whole.
test.each([
  ['inline code', '`npm install`', 'code', 'with-next'],
  ['highlighted text', 'a <mark>key</mark> point', 'mark', 'with-next'],
  ['struck text', 'not ~~this~~', 'del', 'with-next'],
  ['underlined text', 'an <u>underlined</u> word', 'u', 'with-next'],
  ['a key', 'press <kbd>Enter</kbd>', 'kbd', 'whole'],
])('%s comes in as the reveal says', (_, text, name, reveal) => {
  expect(render(text).querySelector(name)?.getAttribute('data-reveal')).toBe(reveal);
});

test.each([
  ['| a | b |\n|:-|-:|\n| 1 | 2 |'],
  [
    '<table><thead><tr><th align="left">a</th><th align="right">b</th></tr></thead><tr><td align="left">1</td><td align="RIGHT">2</td></tr></table>',
    githubTags,
  ],
] as const)('tables keep their head and their columns’ alignment: %j', (text, allowedTags?) => {
  const shown = page(<Markdown text={text} allowedTags={allowedTags} />);
  expect(
    [...shown.querySelectorAll('th')].map((cell) => [
      cell.textContent,
      cell.getAttribute('scope'),
      cell.getAttribute('data-align'),
    ]),
  ).toEqual([
    ['a', 'col', 'start'],
    ['b', 'col', 'end'],
  ]);
  expect(
    [...shown.querySelectorAll('td')].map((cell) => [
      cell.textContent,
      cell.getAttribute('data-align'),
    ]),
  ).toEqual([
    ['1', 'start'],
    ['2', 'end'],
  ]);
});

test('a raw table’s rows tell Table the edges that cells spanning down from rows above take', () => {
  const shown = page(
    <Markdown
      text={
        '<table><tr><td rowspan="2">a</td><td>b</td><td rowspan="3">c</td></tr><tr><td>d</td></tr><tr><td>e</td><td>f</td></tr></table>'
      }
      allowedTags={githubTags}
    />,
  );
  expect(
    [...shown.querySelectorAll('tr')].map((row) => [
      row.textContent,
      row.getAttribute('data-spanned-edges'),
    ]),
  ).toEqual([
    ['abc', null],
    ['d', 'both'],
    ['ef', 'end'],
  ]);
});

test.each([
  ['<h2 align="center">Title</h2>', 'h2[dir="auto"][align="center"]'],
  ['<h1 align="center"><div>Title</div></h1>', 'h1[dir="auto"][align="center"] > div'],
  ['<p align="right">Text</p>', 'p[dir="auto"][align="right"]'],
  ['- <p align="right">Text</p>', 'li > p[dir="auto"][align="right"]'],
  ['<ol start="3"><li>c</li></ol>', 'ol[start="3"] > li[dir="auto"][data-reveal="with-next"]'],
  ['<blockquote>Quoted</blockquote>', 'blockquote[data-reveal="with-next"] > p[dir="auto"]'],
  ['<hr>', '[role="separator"][data-reveal="with-next"]'],
])('raw %j renders as the component of its Markdown construct', (text, selector) => {
  expect(
    page(<Markdown text={text} allowedTags={githubTags} />).querySelector(selector),
  ).not.toBeNull();
});

test('a raw <details> is the browser’s, open as written, its blocks in Prose', () => {
  const shown = page(
    <Markdown
      text={
        '<details>\n<summary>Log</summary>\n\nIt ran.\n\n</details>\n\n<details open><summary>Open</summary>Body</details>'
      }
      allowedTags={githubTags}
    />,
  );
  expect(
    [...shown.querySelectorAll('details')].map((details) => [
      details.querySelector(':scope > summary')?.textContent,
      details.open,
    ]),
  ).toEqual([
    ['Log', false],
    ['Open', true],
  ]);
  expect(
    shown.querySelector('details > summary + [data-text-context="prose"] > p')?.textContent,
  ).toBe('It ran.');
});

const columns = (cells: string) => `| a | b |\n|-|-|\n${cells}`;

test.each([
  [columns(`| ${'x'.repeat(24)} | ${'y'.repeat(16)} |`), ['nowrap', 'nowrap', 'nowrap', 'nowrap']],
  [columns(`| ${'x'.repeat(25)} | ${'y'.repeat(17)} |`), ['24', '16', '24', '16']],
  // A wide character counts as two.
  [columns(`| ${'名'.repeat(12)} | ${'名'.repeat(9)} |`), ['nowrap', '16', 'nowrap', '16']],
  // A mention counts as written, in a raw table too.
  [`| a |\n|-|\n| @${'m'.repeat(30)} |`, ['24', '24']],
  [
    `<table>\n<tr><td>a</td></tr>\n<tr><td>\n\n@${'m'.repeat(30)}\n\n</td></tr>\n</table>`,
    ['24', '24'],
  ],
])(
  'a table column stays on one line up to 24 characters in the first column, 16 in the others: %j',
  (text, measures) => {
    expect(
      [...page(<Markdown text={text} allowedTags={githubTags} />).querySelectorAll('th, td')].map(
        (cell) => cell.getAttribute('data-measure'),
      ),
    ).toEqual(measures);
  },
);

test('quotes, rules and keys', () => {
  const shown = render('> q\n\n---\n\n<kbd>Ctrl</kbd>');
  expect(shown.querySelector('blockquote p')?.textContent).toBe('q');
  expect(shown.querySelector('[role="separator"]')).not.toBeNull();
  expect(shown.querySelector('kbd')?.textContent).toBe('Ctrl');
});

test('raw HTML an allowlist draws renders as itself, its attributes as React names them, or as Elanor’s components', () => {
  const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
  const allowlist = {...githubTags, div: [...githubTags.div, 'class', 'hidden', 'autofocus']};
  const text = [
    '<table>\n<tr>\n<td colspan="2" rowspan="3">x</td>\n</tr>\n<tr></tr>\n<tr></tr>\n</table>',
    'At <time datetime="2026-01-01">New Year</time>.',
    '<div class="note" hidden autofocus>x</div>',
    '<ol start="3"><li>c</li></ol>',
    '<picture><source media="(prefers-color-scheme: dark)" srcset="https://e.com/d.png"><source srcset="https://e.com/d.png"><img src="https://e.com/l.png" alt="Logo" width="200" height="80"></picture>',
  ].join('\n\n');
  // Not `page`, which leaves classes out.
  const shown = document.createElement('div');
  shown.innerHTML = renderToStaticMarkup(<Markdown text={text} allowedTags={allowlist} />);
  expect([shown.querySelector('td')?.colSpan, shown.querySelector('td')?.rowSpan]).toEqual([2, 3]);
  expect(shown.querySelector('time')?.dateTime).toBe('2026-01-01');
  expect(shown.querySelector<HTMLElement>('div.note')?.hidden).toBe(true);
  expect(shown.querySelector('div.note')?.hasAttribute('autofocus')).toBe(true);
  expect(shown.querySelector('ol')?.start).toBe(3);
  const sources = [...shown.querySelectorAll('picture > source')];
  expect(
    sources.map((source) => [source.getAttribute('media'), source.getAttribute('srcset')]),
  ).toEqual([
    ['(prefers-color-scheme: dark)', 'https://e.com/d.png'],
    [null, 'https://e.com/d.png'],
  ]);
  const image = shown.querySelector('picture > img');
  expect([image?.getAttribute('width'), image?.getAttribute('height')]).toEqual(['200', '80']);
  expect(logged).not.toHaveBeenCalled();
  logged.mockRestore();
});

test('pictures in a row are buttons that open the viewer, each its picture', () => {
  const buttons = [
    ...render('![a](https://e.com/a.png) ![b](https://e.com/b.png)').querySelectorAll('button'),
  ];
  expect(
    buttons.map((button) => [
      button.getAttribute('aria-haspopup'),
      button.getAttribute('data-reveal'),
      button.querySelector('img')?.getAttribute('src'),
      button.querySelector('img')?.getAttribute('alt'),
    ]),
  ).toEqual([
    ['dialog', 'whole', 'https://e.com/a.png', 'a'],
    ['dialog', 'whole', 'https://e.com/b.png', 'b'],
  ]);
});

test('a picture in a link is Image in the line, which the link makes pressable', () => {
  const shown = render(
    '[![build](https://e.com/b.svg)](https://ci.example) ![chart](https://e.com/c.png)',
  );
  expect(shown.querySelector('a > img')?.getAttribute('decoding')).toBe('async');
  expect(shown.querySelector('a button')).toBeNull();
  expect(shown.querySelectorAll('button img')).toHaveLength(1);
});

// An app of 0.1.0's that loads no pictures with a component of its own, which knows no `inLink`.
const noLoad = {
  image: ({alt}: {readonly alt: string}) => <span data-picture="">[{alt}]</span>,
  images: ({children}: {readonly children: ReactNode}) => children,
};

test.each([
  ['imageLinks', imageLinks, 'A badge: build and chart'],
  ['a component of the app’s', noLoad, 'A badge: [build] and [chart]'],
])('%s loads no picture, in a link either', (_, components, shows) => {
  const shown = page(
    <Markdown
      text="A badge: [![build](https://tracker.example/b.svg)](https://ci.example) and ![chart](https://tracker.example/c.png)"
      components={components}
    />,
  );
  expect(shown.querySelector('img')).toBeNull();
  expect(shown.textContent).toBe(shows);
});

test('imageLinks: pictures as links in the line, named by their descriptions, else their addresses', () => {
  const shown = page(
    <Markdown text="![a](https://e.com/a.png) ![](https://e.com/b.png)" components={imageLinks} />,
  );
  expect(shown.querySelector('img')).toBeNull();
  expect(
    [...shown.querySelectorAll('p > a')].map((link) => [link.textContent, opens(link)]),
  ).toEqual([
    ['a', {href: 'https://e.com/a.png', target: '_blank', rel: 'noreferrer noopener'}],
    [
      'https://e.com/b.png',
      {href: 'https://e.com/b.png', target: '_blank', rel: 'noreferrer noopener'},
    ],
  ]);
});

test('code, formulas and diagrams render as CodeBlock, Formula and Diagram', () => {
  const shown = render('$x$\n\n```js\na\n```\n\n```mermaid\ngraph TD\n```');
  const formula = shown.querySelector('[data-tex]');
  expect([formula?.getAttribute('data-tex'), formula?.getAttribute('data-state')]).toEqual([
    '$x$',
    'source',
  ]);
  expect(
    [...shown.querySelectorAll('[data-code-snippet]')].map((block) => [
      block.querySelector('code')?.textContent,
      block.getAttribute('data-state'),
    ]),
  ).toEqual([
    ['a', null],
    ['graph TD', 'source'],
  ]);
});

test('task items: a checkbox in the marker’s place, named by the item', () => {
  const shown = render('- [ ] open\n- [x] done');
  expect(
    [...shown.querySelectorAll('[role="checkbox"]')].map((box) => [
      // Its name: the element its `aria-labelledby` names.
      shown.querySelector(`[id="${box.getAttribute('aria-labelledby')}"]`)?.textContent,
      box.getAttribute('aria-checked'),
    ]),
  ).toEqual([
    ['open', 'false'],
    ['done', 'true'],
  ]);
});

const ticks = {ticked: new Map([[0, true]]), onChange: () => {}};

test('task items show the ticks given', () => {
  const shown = page(<Markdown text={'- [ ] open\n- [x] done'} tasks={ticks} />);
  expect(
    [...shown.querySelectorAll('[role="checkbox"]')].map((box) => box.getAttribute('aria-checked')),
  ).toEqual(['true', 'true']);
});
