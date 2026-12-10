// A formula on its own, with Elanor's tokens and KaTeX's style sheet on the page: Prose spaces it
// as a paragraph (the Math spec), without KaTeX's own margins of 1em above and below.
import '@earendil-works/design-tokens/elanor.css';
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

test('a formula on its own is a paragraph’s gap from the text above and below it', async () => {
  const page = document.createElement('div');
  document.body.append(page);
  const root = createRoot(page);
  const text =
    'The roots are\n\nwhere\n\n$$\nx=\\frac{-b\\pm\\sqrt{b^2-4ac}}{2a}\n$$\n\nfor any $a$.';
  flushSync(() => root.render(createElement(Markdown, {text, components})));
  await vi.waitFor(() => expect(page.querySelector('.katex-display')).not.toBeNull(), {
    timeout: 10_000,
  });
  const [first, above, below] = [...page.querySelectorAll('p')].map((paragraph) =>
    paragraph.getBoundingClientRect(),
  );
  const formula = page.querySelector('.katex-display')?.getBoundingClientRect();
  const gap = (above?.top ?? 0) - (first?.bottom ?? 0);
  expect(gap).toBeGreaterThan(0);
  expect({
    above: (formula?.top ?? 0) - (above?.bottom ?? 0),
    below: (below?.top ?? 0) - (formula?.bottom ?? 0),
  }).toEqual({above: gap, below: gap});
  root.unmount();
  page.remove();
});
