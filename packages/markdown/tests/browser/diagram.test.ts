// `Diagram` with Mermaid in a page, through React's own ids: Mermaid's drawing, with its style,
// shows, passing the check and the guard at the page.
import mermaid from 'mermaid';
import {createElement, StrictMode} from 'react';
import {flushSync} from 'react-dom';
import {createRoot} from 'react-dom/client';
import {expect, test, vi} from 'vitest';

import {mermaidDiagrams} from '../../src/engines/index.ts';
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
