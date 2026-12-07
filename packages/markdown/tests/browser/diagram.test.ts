// `Diagram` with Mermaid in a page, through React's own ids: Mermaid's drawing, with its style,
// shows, passing the check and the guard at the page.
import mermaid from 'mermaid';
import {createElement, StrictMode} from 'react';
import {flushSync} from 'react-dom';
import {createRoot} from 'react-dom/client';
import {expect, test, vi} from 'vitest';

import {diagramEngine, mermaidDiagrams} from '../../src/engines/index.ts';
import {Diagram} from '../../src/react/index.ts';

test('a Mermaid diagram draws through Diagram, its style and all', async () => {
  const reported = vi.spyOn(globalThis, 'reportError');
  const {light} = mermaidDiagrams(async () => mermaid);
  const page = document.createElement('div');
  document.body.append(page);
  const root = createRoot(page);
  flushSync(() => {
    root.render(
      createElement(
        StrictMode,
        null,
        createElement(Diagram, {source: 'flowchart LR\n  A --> B', engine: light}),
      ),
    );
  });
  await vi.waitFor(
    () =>
      expect(page.querySelector('[data-state]')?.getAttribute('data-state')).not.toBe('loading'),
    {timeout: 5_000},
  );
  const figure = page.querySelector('figure');
  expect(figure?.getAttribute('data-state')).toBe('drawn');
  // Its style is for its root, by the root's prefixed id.
  const id = figure?.querySelector('svg')?.id ?? '';
  expect(id).toMatch(/^[A-Za-z][\w-]*-mermaid-/);
  expect(figure?.querySelector('style')?.textContent).toContain(`#${id} `);
  expect(reported).not.toHaveBeenCalled();
  root.unmount();
  page.remove();
});

/** Drawings an engine of an app's own could give, which would cover the page if not contained. */
const covering = [
  '<svg id="a" width="40" height="20"><style>#a{position:fixed;inset:0;inline-size:100vw;block-size:100vh;z-index:2147483647;fill:red}</style><a href="https://evil.example/login"><rect width="40" height="20"/></a></svg>',
  '<svg width="40" height="20" style="position:fixed;inset:0;inline-size:100vw;block-size:100vh;z-index:2147483647"><a href="https://evil.example/login"><rect width="40" height="20"/></a></svg>',
];

test.each(covering)('%s stays within its diagram’s box', async (svg) => {
  const page = document.createElement('div');
  page.style.cssText = 'margin:200px;inline-size:300px';
  document.body.append(page);
  const root = createRoot(page);
  const engine = diagramEngine(async () => svg);
  flushSync(() => {
    root.render(createElement(Diagram, {source: 'graph TD', engine}));
  });
  await vi.waitFor(() => expect(page.querySelector('figure')).not.toBeNull());
  const figure = page.querySelector('figure');
  const box = figure?.getBoundingClientRect();
  // The page's corner, outside the diagram, is the page's, not the drawing's link.
  expect(document.elementFromPoint(5, 5)?.closest('figure')).toBeNull();
  for (const element of figure?.querySelectorAll('svg, a, rect') ?? []) {
    const shown = element.getBoundingClientRect();
    const visible = {
      left: Math.max(shown.left, box?.left ?? 0),
      right: Math.min(shown.right, box?.right ?? 0),
    };
    expect(visible.right - visible.left).toBeLessThanOrEqual(box?.width ?? 0);
  }
  expect(
    document.elementFromPoint((box?.left ?? 0) - 10, (box?.top ?? 0) + 5)?.closest('figure'),
  ).toBeNull();
  root.unmount();
  page.remove();
});
