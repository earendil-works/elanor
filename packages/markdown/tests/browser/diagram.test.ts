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
  '<svg width="40" height="20" style="transform:scale(100);overflow:visible"><a href="https://evil.example/login"><rect width="40" height="20"/></a></svg>',
  '<svg width="40" height="20" overflow="visible"><a href="https://evil.example/login"><rect x="-4000" y="-4000" width="8000" height="8000"/></a></svg>',
  '<svg id="a" width="40" height="20"><style>#a{position:absolute;inset:-2000px;z-index:2147483647}</style><a href="https://evil.example/login"><rect width="4000" height="4000"/></a></svg>',
];

/** The page's styles for a diagram: Markdown's; none, as without markdown.css; or a rule against. */
const pageStyles = {
  'with markdown.css': () => () => {},
  'without any style sheet': () => {
    const sheets = [...document.styleSheets].filter((sheet) => !sheet.disabled);
    for (const sheet of sheets) sheet.disabled = true;
    return () => {
      for (const sheet of sheets) sheet.disabled = false;
    };
  },
  'with the page’s figure{contain:none}': () => {
    const rule = document.createElement('style');
    rule.textContent = 'figure{contain:none}';
    document.head.append(rule);
    return () => rule.remove();
  },
};

test.each(
  Object.entries(pageStyles).flatMap(([styles, apply]) =>
    covering.map((svg) => [styles, svg, apply] as const),
  ),
)('%s, %s stays within its diagram’s box', async (_, svg, apply) => {
  const restore = apply();
  const page = document.createElement('div');
  page.style.cssText = 'margin:200px;inline-size:300px';
  document.body.append(page);
  const root = createRoot(page);
  const engine = diagramEngine(async () => svg);
  flushSync(() => {
    root.render(createElement(Diagram, {source: 'graph TD', engine}));
  });
  await vi.waitFor(() => expect(page.querySelector('figure')).not.toBeNull());
  const box = page.querySelector('figure')?.getBoundingClientRect();
  // Points outside the diagram, the page's corner and beside it, are the page's.
  const outside = [
    [5, 5],
    [(box?.left ?? 0) - 10, (box?.top ?? 0) + 5],
    [(box?.right ?? 0) + 10, (box?.bottom ?? 0) + 10],
  ];
  expect(
    outside.map(([x = 0, y = 0]) => document.elementFromPoint(x, y)?.closest('figure') ?? null),
  ).toEqual([null, null, null]);
  root.unmount();
  page.remove();
  restore();
});
