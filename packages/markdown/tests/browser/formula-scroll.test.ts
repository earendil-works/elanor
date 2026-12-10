// A formula on its own, with Elanor's tokens and KaTeX's style sheet on the page: it never scrolls
// up and down, and nothing of it is cut off (KaTeX's boxes reach past its line), while one wider than
// the text scrolls sideways in Elanor's ScrollArea, the browser's scrollbars never shown. Scrollbars
// here take room, as a Mac set to always show them draws them (classic-scrollbars.ts).
import '@earendil-works/design-tokens/elanor.css';
import './classic-scrollbars.ts';
import 'katex/dist/katex.min.css';
import katex from 'katex';
import {createElement} from 'react';
import {flushSync} from 'react-dom';
import {createRoot} from 'react-dom/client';
import {expect, test, vi} from 'vitest';

import {katexMath} from '../../src/engines/index.ts';
import {Formula, Markdown, type MarkdownMathProps} from '../../src/react/index.ts';

const engine = katexMath(async () => katex);
const components = {
  math: (props: MarkdownMathProps) => createElement(Formula, {...props, engine}),
};

/** `tex` on its own between two paragraphs, in a column `width` pixels wide, once drawn. */
async function shown(tex: string, width: number) {
  const page = document.createElement('div');
  page.style.inlineSize = `${width}px`;
  document.body.append(page);
  const root = createRoot(page);
  flushSync(() =>
    root.render(createElement(Markdown, {text: `Text\n\n$$\n${tex}\n$$\n\nMore`, components})),
  );
  await vi.waitFor(() => expect(page.querySelector('.katex-display')).not.toBeNull(), {
    timeout: 10_000,
  });
  const formula = page.querySelector('[data-tex]');
  if (formula === null) throw new Error('No formula');
  return {
    formula,
    remove: () => {
      root.unmount();
      page.remove();
    },
  };
}

/**
 * The formula and the elements Markdown puts around KaTeX's markup that clip or scroll what they
 * hold. Within its markup, KaTeX clips on purpose: its struts, the tail of a root sign, and its
 * MathML, a copy for assistive technology clipped to a pixel.
 */
const scrollers = (formula: Element) =>
  [formula, ...formula.querySelectorAll('*')].filter((element) => {
    if (element.closest('.katex-display') !== null) return false;
    const {overflowX, overflowY} = getComputedStyle(element);
    return overflowX !== 'visible' || overflowY !== 'visible';
  });

/** What of the formula shows: its text, its pictures and its fraction lines. */
function drawn(formula: Element): DOMRect[] {
  const rects: DOMRect[] = [];
  const html = formula.querySelector('.katex-html');
  if (html === null) return rects;
  const walker = document.createTreeWalker(html, NodeFilter.SHOW_TEXT);
  for (let text = walker.nextNode(); text !== null; text = walker.nextNode()) {
    const range = document.createRange();
    range.selectNodeContents(text);
    rects.push(...range.getClientRects());
  }
  for (const line of html.querySelectorAll('svg, .frac-line'))
    rects.push(line.getBoundingClientRect());
  return rects;
}

test.each([
  ['the quadratic formula', 'x=\\frac{-b\\pm\\sqrt{b^2-4ac}}{2a}'],
  ['a sum and an integral with limits', '\\sum_{i=0}^{n} i^2 = \\int_{0}^{1} x^2\\,dx'],
  ['a matrix', '\\begin{pmatrix} a & b \\\\ c & d \\end{pmatrix}'],
  ['braces over and under', '\\overbrace{a+b+c}^{\\text{sum}} = \\underbrace{d+e}_{\\text{two}}'],
  [
    'fractions in fractions',
    '\\frac{\\frac{1}{x^2}+\\sqrt{\\frac{a}{b}}}{\\prod_{k=1}^{\\infty} \\left(1-\\frac{1}{k^2}\\right)}',
  ],
])('%s neither scrolls up and down nor loses anything to its box', async (_, tex) => {
  const {formula, remove} = await shown(tex, 600);
  expect(scrollers(formula)).not.toEqual([]);
  // Nothing to scroll: the keyboard passes it by.
  expect(formula.querySelector<HTMLElement>('[tabindex]')?.tabIndex).toBe(-1);
  for (const scroller of scrollers(formula)) {
    expect(scroller.scrollHeight).toBeLessThanOrEqual(scroller.clientHeight);
    // No browser scrollbar takes room in it: one takes 8 pixels or more.
    const box = scroller.getBoundingClientRect();
    expect(box.width - scroller.clientWidth).toBeLessThan(1);
    expect(box.height - scroller.clientHeight).toBeLessThan(1);
    for (const ink of drawn(formula)) {
      expect(ink.top).toBeGreaterThanOrEqual(box.top - 0.5);
      expect(ink.bottom).toBeLessThanOrEqual(box.top + scroller.clientHeight + 0.5);
    }
  }
  remove();
});

test('a formula wider than the text scrolls sideways in a ScrollArea, and the page doesn’t', async () => {
  const terms = Array.from({length: 30}, (_, index) => `x_{${index}}^2`).join(' + ');
  const {formula, remove} = await shown(`\\sum_{i=0}^{n} ${terms}`, 240);
  const sideways = scrollers(formula).filter(
    (scroller) => scroller.scrollWidth > scroller.clientWidth,
  );
  expect(sideways).toHaveLength(1);
  const [viewport] = sideways;
  expect(viewport?.scrollHeight).toBeLessThanOrEqual(viewport?.clientHeight ?? 0);
  expect(
    (viewport?.getBoundingClientRect().height ?? 0) - (viewport?.clientHeight ?? 0),
  ).toBeLessThan(1);
  // Elanor's ScrollArea, with its own horizontal scrollbar (and thumb), once it has measured the
  // formula, and none up and down.
  await expect.poll(() => formula.querySelector('[data-orientation="horizontal"]')).not.toBeNull();
  expect(formula.querySelectorAll('[data-orientation="vertical"]')).toHaveLength(0);
  // It scrolls with the keyboard too.
  await expect.poll(() => formula.querySelector<HTMLElement>('[tabindex]')?.tabIndex).toBe(0);
  expect(document.scrollingElement?.scrollWidth).toBeLessThanOrEqual(window.innerWidth);
  remove();
});
