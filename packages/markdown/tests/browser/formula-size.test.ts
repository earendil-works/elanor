// A drawn formula's size, with KaTeX's style sheet on the page: 1.15 times the text's (the Math
// spec), where KaTeX's own is 1.21 times.
import 'katex/dist/katex.min.css';
import katex from 'katex';
import {createElement} from 'react';
import {flushSync} from 'react-dom';
import {createRoot} from 'react-dom/client';
import {expect, test, vi} from 'vitest';

import {katexMath} from '../../src/engines/index.ts';
import {Formula} from '../../src/react/index.ts';

test.each([
  ['in a line of text', 'inline'],
  ['on a line of its own', 'display'],
] as const)('a formula %s is 1.15 times as large as the text', async (_, layout) => {
  const page = document.createElement('p');
  page.style.fontSize = '20px';
  document.body.append(page);
  const root = createRoot(page);
  const engine = katexMath(async () => katex);
  flushSync(() => root.render(createElement(Formula, {tex: 'x^2', layout, engine})));
  await vi.waitFor(() => expect(page.querySelector('.katex')).not.toBeNull(), {timeout: 10_000});
  const katexText = page.querySelector('.katex');
  expect(
    katexText === null ? 0 : Number.parseFloat(getComputedStyle(katexText).fontSize),
  ).toBeCloseTo(23, 1);
  root.unmount();
  page.remove();
});
