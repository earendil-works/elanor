// @vitest-environment jsdom
// The default components: Elanor's, as Markdown's spec has them. Each case checks what a reader or
// the app sees: elements, roles, names, links' targets and the attributes Markdown documents, not
// the markup Elanor's components write around them.
import type {ReactElement} from 'react';
import {expect, test} from 'vitest';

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

test('tables keep their head and their columns’ alignment', () => {
  const shown = render('| a | b |\n|:-|-:|\n| 1 | 2 |');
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

test('a table column stays on one line up to 24 characters in the first column, 16 in the others', () => {
  const fits = (rows: string) =>
    [...render(`| a | b |\n|-|-|\n${rows}`).querySelectorAll('td')].map((cell) => {
      const least = cell.getAttribute('style')?.match(/--markdown-column-line:\s*(\d+)/)?.[1];
      return `${cell.getAttribute('data-fit')}${least === undefined ? '' : `, at least ${least}ch`}`;
    });
  expect(fits(`| ${'x'.repeat(24)} | ${'y'.repeat(16)} |`)).toEqual(['line', 'line']);
  expect(fits(`| ${'x'.repeat(25)} | ${'y'.repeat(17)} |`)).toEqual([
    'wrap, at least 24ch',
    'wrap, at least 16ch',
  ]);
  // A wide character counts as two.
  expect(fits(`| ${'名'.repeat(12)} | ${'名'.repeat(9)} |`)).toEqual([
    'line',
    'wrap, at least 16ch',
  ]);
});

test('quotes, rules and keys', () => {
  const shown = render('> q\n\n---\n\n<kbd>Ctrl</kbd>');
  expect(shown.querySelector('blockquote p')?.textContent).toBe('q');
  expect(shown.querySelector('[role="separator"]')).not.toBeNull();
  expect(shown.querySelector('kbd')?.textContent).toBe('Ctrl');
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
