// @vitest-environment happy-dom
// A text the server rendered, hydrated in the page: the same text and the same ids, no mismatch,
// also for diagrams and formulas the engines draw at once and for task items.
import {act} from 'react';
import {hydrateRoot, type HydrationOptions} from 'react-dom/client';
import {renderToString} from 'react-dom/server';
import {expect, test, vi} from 'vitest';

import {diagramEngine, mathEngine} from '../../src/engines/index.ts';
import {
  Diagram,
  Formula,
  Markdown,
  type MarkdownDiagramProps,
  type MarkdownMathProps,
} from '../../src/react/index.ts';
import './client.tsx';

const formulas = mathEngine(async () => (tex) => `<b>${tex}</b>`);
const diagrams = diagramEngine(
  async () => '<svg id="m" aria-labelledby="t"><title id="t">Flow</title></svg>',
);
const components = {
  math: (props: MarkdownMathProps) => <Formula {...props} engine={formulas} />,
  diagram: (props: MarkdownDiagramProps) => <Diagram {...props} engine={diagrams} />,
};

const text = [
  '# Steps',
  '- [ ] open\n- [x] done',
  'An area of $\\pi r^2$.',
  '```mermaid\ngraph TD\n```',
  '| a | b |\n|-|-|\n| 1 | 2 |',
].join('\n\n');

test('a text the server rendered hydrates without a mismatch, the same text and ids', async () => {
  // Drawn before, as an engine the server shares with the page has them at once.
  await formulas.draw('\\pi r^2', 'inline');
  await diagrams.draw('graph TD');
  const element = <Markdown text={text} components={components} />;
  const served = renderToString(element);

  const page = document.createElement('div');
  page.innerHTML = served;
  document.body.append(page);
  const ids = () => [...page.querySelectorAll('[id]')].map((part) => part.id);
  const before = {text: page.textContent, ids: ids()};
  const recovered = vi.fn<NonNullable<HydrationOptions['onRecoverableError']>>();
  const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
  const root = await act(async () => hydrateRoot(page, element, {onRecoverableError: recovered}));
  expect(recovered).not.toHaveBeenCalled();
  expect(logged).not.toHaveBeenCalled();
  expect({text: page.textContent, ids: ids()}).toEqual(before);
  expect(page.querySelector('figure')?.getAttribute('data-state')).toBe('drawn');
  expect(page.querySelector('[data-tex]')?.getAttribute('data-state')).toBe('drawn');
  logged.mockRestore();
  await act(async () => root.unmount());
  page.remove();
});
