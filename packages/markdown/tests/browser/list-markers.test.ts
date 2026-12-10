// A list's markers in a page's layout, in Chromium and WebKit, in Elanor's serif with its digits
// all as wide: a number, however many digits it has, sticks out of its list no further than a
// two-digit one does in Elanor's gutter, and a bullet not at all; on the item's own side, right to
// left too; the items' text stays aligned.
import '@earendil-works/design-tokens/elanor.css';
import '@earendil-works/elanor-fonts/niphra-serif.css';
import {createElement} from 'react';
import {flushSync} from 'react-dom';
import {createRoot} from 'react-dom/client';
import {beforeAll, expect, test} from 'vitest';

import {Markdown} from '../../src/react/index.ts';

/** Elanor's list gutter: 1.5rem. */
const gutter = 24;

beforeAll(async () => {
  await document.fonts.load('16px "Niphra Serif"');
});

/** `count` numbered items from `start`, each line led by `indent`, with `more` under each. */
function numbered(count: number, start = 1, indent = '', more = '') {
  return Array.from(
    {length: count},
    (_, index) => `${indent}${start + index}. Item ${start + index}${more}`,
  ).join('\n');
}

/** Three Hebrew items from `start`: right to left. */
const hebrew = (start: number) => numbered(3, start).replaceAll('Item', 'פריט');

/** Where an item's text is, on a line, or the item, where it starts with another block. */
function textOf(item: HTMLLIElement) {
  const text = item.firstChild instanceof Text ? item.firstChild : item.querySelector(':scope > p');
  if (text === null) return item.getBoundingClientRect();
  const range = document.createRange();
  range.selectNodeContents(text);
  return range.getBoundingClientRect();
}

/** A bullet's text, by its list's style. */
const bullets = new Map([
  ['disc', '• '],
  ['circle', '◦ '],
  ['square', '▪ '],
]);

/** How wide an item's marker is: its text, `number` and a period or its bullet, in its font. */
function markerWidth(item: HTMLLIElement, number: number) {
  const style = getComputedStyle(item, '::marker');
  const text = document.createElement('span');
  const bullet = bullets.get(getComputedStyle(item).listStyleType);
  text.textContent = bullet ?? `${number}. `;
  text.style.position = 'absolute';
  text.style.whiteSpace = 'pre';
  text.style.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
  text.style.fontVariantNumeric = style.fontVariantNumeric;
  item.append(text);
  const width = text.getBoundingClientRect().width;
  text.remove();
  return width;
}

test.each([
  ['9 items', numbered(9), 'ltr'],
  ['99 items', numbered(99), 'ltr'],
  ['100 items', numbered(100), 'ltr'],
  ['1000 items', numbered(1000), 'ltr'],
  ['items from 998', numbered(5, 998), 'ltr'],
  ['items from 98 in a bulleted item', `- outer\n\n${numbered(3, 98, '  ')}`, 'ltr'],
  ['items from 98 on a numbered item’s first line', `1. ${numbered(3, 98, '   ').trim()}`, 'ltr'],
  ['items from 99, each with a bulleted list', numbered(3, 99, '', '\n   - sub'), 'ltr'],
  ['Hebrew items from 97', hebrew(97), 'ltr'],
  ['Hebrew items from 98', hebrew(98), 'ltr'],
  ['Hebrew items from 98, on a right-to-left page', hebrew(98), 'rtl'],
  ['Hebrew bulleted items', '- פריט\n- פריט', 'ltr'],
])('%s: each marker is in its list’s gutter', (_, text, direction) => {
  const column = document.createElement('div');
  column.dir = direction;
  column.style.inlineSize = '480px';
  column.style.paddingInline = '40px';
  document.body.append(column);
  const root = createRoot(column);
  flushSync(() => root.render(createElement(Markdown, {text})));
  const lists = [...column.querySelectorAll<HTMLOListElement | HTMLUListElement>('ol, ul')];
  expect(lists).not.toHaveLength(0);
  for (const list of lists) {
    const box = list.getBoundingClientRect();
    const items = [...list.children].filter((item) => item instanceof HTMLLIElement);
    const first = list instanceof HTMLOListElement ? list.start : 1;
    // The most a two-digit marker sticks out: the widest of them, less the gutter. A bullet, none.
    const twoDigits = Array.from({length: 90}, (_, index) => markerWidth(items[0]!, 10 + index));
    const allowed = Math.max(0, ...twoDigits.map((width) => width - gutter));
    const placed = items.map((item, index) => {
      const number = first + index;
      const own = textOf(item);
      const rtl = getComputedStyle(item).direction === 'rtl';
      // From the list's start edge, on the item's side, to where the item's text starts.
      const start = rtl ? box.right - own.right : own.left - box.left;
      const out = markerWidth(item, number) - start;
      // Within a tenth of a pixel: `ch` is a proportional 0, 0.03px narrower than a marker's
      // tabular digit in Niphra Serif.
      return {number, start: Math.round(start), out: out <= allowed + 0.1 ? 'in' : out};
    });
    expect(placed).toEqual(
      placed.map(({number}) => ({number, start: placed[0]?.start, out: 'in'})),
    );
    if (first + items.length - 1 < 100) expect(placed[0]?.start).toBe(gutter);
  }
  root.unmount();
  column.remove();
});
