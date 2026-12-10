// A page whose CSP allows only its own style sheets (`style-src 'self'`, no `'unsafe-inline'`), as a
// header would make it: it drops the `style` attributes in markup, and reports each, and KaTeX's and
// Pele's markup draws with them. A formula keeps its height, and a diagram its fills, and neither
// sets off a report.
import 'katex/dist/katex.min.css';
import katex from 'katex';
import * as pele from 'pele/lazy';
import {createElement} from 'react';
import {flushSync} from 'react-dom';
import {createRoot} from 'react-dom/client';
import {beforeAll, expect, test, vi} from 'vitest';

import {katexMath, peleDiagrams} from '../../src/engines/index.ts';
import {Diagram, Formula} from '../../src/react/index.ts';

/** The page's reports of what its CSP refused, by what was refused: an attribute's sample. */
const violations: string[] = [];

beforeAll(() => {
  document.addEventListener('securitypolicyviolation', (event) =>
    violations.push(`${event.violatedDirective}: ${event.sample}`),
  );
  const policy = document.createElement('meta');
  policy.httpEquiv = 'Content-Security-Policy';
  // `'report-sample'`: a report names the start of what it refused.
  policy.content = "style-src 'self' 'report-sample'";
  document.head.append(policy);
});

/** `element` on the page, once nothing in it is loading; and a way to take it off. */
async function mounted(element: ReturnType<typeof createElement>) {
  const page = document.createElement('div');
  document.body.append(page);
  const root = createRoot(page);
  flushSync(() => root.render(element));
  await vi.waitFor(
    () =>
      expect(page.querySelector('[data-state]')?.getAttribute('data-state')).not.toBe('loading'),
    {timeout: 10_000},
  );
  return {
    page,
    remove: () => {
      root.unmount();
      page.remove();
    },
  };
}

test('the page drops a style attribute in markup', () => {
  const page = document.createElement('div');
  page.innerHTML = '<span style="display:block;height:40px"></span>';
  document.body.append(page);
  expect(page.getBoundingClientRect().height).toBe(0);
  page.remove();
});

test('a display formula keeps its height: its fraction stacks', async () => {
  const engine = katexMath(async () => katex);
  const {page, remove} = await mounted(
    createElement(Formula, {tex: 'x=\\frac{-b\\pm\\sqrt{b^2-4ac}}{2a}', layout: 'display', engine}),
  );
  expect(page.querySelector('[data-state]')?.getAttribute('data-state')).toBe('drawn');
  // Its numerator above its denominator: taller than two lines of 16px text.
  expect(page.querySelector('.katex-display')?.getBoundingClientRect().height).toBeGreaterThan(40);
  remove();
});

test('a diagram’s shapes keep their fills', async () => {
  const engine = peleDiagrams(async () => pele);
  const {page, remove} = await mounted(
    createElement(Diagram, {source: 'flowchart LR\n  A[Request] --> B{Cached?}', engine}),
  );
  expect(page.querySelector('figure')?.getAttribute('data-state')).toBe('drawn');
  const fills = [...page.querySelectorAll('figure rect, figure polygon, figure path')].map(
    (outline) => getComputedStyle(outline).fill,
  );
  expect(fills.length).toBeGreaterThan(0);
  // Without its style, a shape paints in SVG's default fill, black.
  expect(fills.filter((fill) => fill === 'rgb(0, 0, 0)')).toEqual([]);
  remove();
});

/** Has the page refuse a style of its own, and waits for its report: reports come in order. */
async function refusedStyle(color: string) {
  document.createElement('div').innerHTML = `<span style="color: ${color}"></span>`;
  await expect.poll(() => violations.at(-1)).toMatch(new RegExp(`color: ${color}`));
}

test('a formula and a diagram draw without a style the page refuses', async () => {
  // From here on, only this test's reports.
  await refusedStyle('blue');
  violations.length = 0;
  const formula = await mounted(
    createElement(Formula, {
      tex: 'x=\\frac{-b\\pm\\sqrt{b^2-4ac}}{2a}',
      layout: 'display',
      engine: katexMath(async () => katex),
    }),
  );
  const diagram = await mounted(
    createElement(Diagram, {
      source: 'flowchart LR\n  A[Request] --> B{Cached?}',
      engine: peleDiagrams(async () => pele),
    }),
  );
  expect(formula.page.querySelector('[data-state]')?.getAttribute('data-state')).toBe('drawn');
  expect(diagram.page.querySelector('figure')?.getAttribute('data-state')).toBe('drawn');
  // A style the page refuses after them: its report comes after any of theirs.
  await refusedStyle('red');
  expect(violations.slice(0, -1)).toEqual([]);
  formula.remove();
  diagram.remove();
});
