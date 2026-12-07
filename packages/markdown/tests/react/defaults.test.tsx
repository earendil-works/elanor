// The default components: Elanor's, as Markdown's spec has them. Each case's HTML is written by hand,
// without class names.
import {expect, test} from 'vitest';

import {Markdown, imageLinks} from '../../src/react/index.ts';
import {html} from './support.tsx';

const render = (text: string) => html(<Markdown text={text} />);

const prose = (content: string) => `<div data-text-context="prose">${content}</div>`;

test('headings take their depth as level and size; web links open in a new tab', () => {
  expect(render('## Title\n\nSee [docs](https://example.com "Docs") or [notes](notes.md).')).toBe(
    prose(
      '<h2 dir="auto">Title</h2><p dir="auto">See <a href="https://example.com" title="Docs" data-reveal="whole" target="_blank" rel="noreferrer noopener" data-variant="default">docs</a> or notes.</p>',
    ),
  );
});

test('a mail address opens the mail app, not a tab', () => {
  expect(render('[Write](mailto:a@example.com)')).toBe(
    prose(
      '<p dir="auto"><a href="mailto:a@example.com" data-reveal="whole" data-variant="default">Write</a></p>',
    ),
  );
});

test('lists', () => {
  expect(render('3. three\n4. four\n\n- x')).toBe(
    prose(
      '<ol start="3"><li dir="auto" data-reveal="with-next">three</li><li dir="auto" data-reveal="with-next">four</li></ol><ul><li dir="auto" data-reveal="with-next">x</li></ul>',
    ),
  );
});

test('tables keep their alignment, inside the container that scrolls sideways', () => {
  expect(render('| a | b |\n|:-|-:|\n| 1 | 2 |')).toBe(
    prose(
      '<div><table data-reveal="with-next"><thead><tr data-reveal="whole"><th scope="col" data-fit="line" data-align="start">a</th><th scope="col" data-fit="line" data-align="end">b</th></tr></thead><tbody><tr data-reveal="whole"><td data-fit="line" data-align="start">1</td><td data-fit="line" data-align="end">2</td></tr></tbody></table></div>',
    ),
  );
});

test('a table column stays on one line up to 24 characters in the first column, 16 in the others', () => {
  const fits = (rows: string) =>
    [
      ...render(`| a | b |\n|-|-|\n${rows}`).matchAll(
        /<td data-fit="(\w+)"[^>]*>(?:<span style="--markdown-column-line:(\d+)">)?/g,
      ),
    ].map(([, fit, least]) => `${fit}${least === undefined ? '' : `, at least ${least}ch`}`);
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
  expect(render('> q\n\n---\n\n<kbd>Ctrl</kbd>')).toBe(
    prose(
      '<blockquote data-reveal="with-next"><p dir="auto">q</p></blockquote><div data-orientation="horizontal" role="separator" aria-orientation="horizontal" data-reveal="with-next"></div><p dir="auto"><kbd>Ctrl</kbd></p>',
    ),
  );
});

test('pictures in a row are one image grid, each a button that opens the viewer', () => {
  expect(render('![a](https://e.com/a.png) ![b](https://e.com/b.png)')).toBe(
    prose(
      '<p dir="auto"><span><button aria-haspopup="dialog" data-reveal="whole" data-image-grid-item="" type="button" data-state="loading"><img decoding="async" draggable="false" src="https://e.com/a.png" loading="lazy" alt="a"/></button> <button aria-haspopup="dialog" data-reveal="whole" data-image-grid-item="" type="button" data-state="loading"><img decoding="async" draggable="false" src="https://e.com/b.png" loading="lazy" alt="b"/></button></span></p>',
    ),
  );
});

test('imageLinks: pictures as links in the line, named by their descriptions, else their addresses', () => {
  expect(
    html(
      <Markdown
        text="![a](https://e.com/a.png) ![](https://e.com/b.png)"
        components={imageLinks}
      />,
    ),
  ).toBe(
    prose(
      '<p dir="auto"><a href="https://e.com/a.png" data-reveal="whole" target="_blank" rel="noreferrer noopener" data-variant="default">a</a> <a href="https://e.com/b.png" data-reveal="whole" target="_blank" rel="noreferrer noopener" data-variant="default">https://e.com/b.png</a></p>',
    ),
  );
});

test('code, formulas and diagrams render as CodeBlock, Formula and Diagram', () => {
  const output = render('$x$\n\n```js\na\n```\n\n```mermaid\ngraph TD\n```');
  expect(output).toContain('<span data-tex="$x$" data-state="source" data-reveal="whole">');
  expect(output).toContain('<pre data-reveal="with-next"><code>a</code>');
  expect(output).toContain(
    '<pre data-reveal="with-next" data-state="source"><code>graph TD</code>',
  );
});

test('task items: a checkbox in the marker’s place, named by the item', () => {
  const output = render('- [ ] open\n- [x] done');
  const items = [
    ...output.matchAll(
      /<li id="([^"]+)" dir="auto">(\w+)<span[^>]* role="checkbox"[^>]* aria-checked="(\w+)" aria-labelledby="([^"]+)" data-reveal="with-next">/g,
    ),
  ];
  expect(items.map(([, id, text, checked, label]) => [text, checked, label === id])).toEqual([
    ['open', 'false', true],
    ['done', 'true', true],
  ]);
});

const ticks = {ticked: new Map([[0, true]]), onChange: () => {}};

test('task items show the ticks given', () => {
  const output = html(<Markdown text={'- [ ] open\n- [x] done'} tasks={ticks} />);
  expect([...output.matchAll(/aria-checked="(\w+)"/g)].map(([, checked]) => checked)).toEqual([
    'true',
    'true',
  ]);
});
