// A diagram, with Elanor's tokens on the page: it never scrolls up and down, and nothing of it is cut
// off, while one wider than the text fits it as Pele draws it (the Diagram spec: Pele, as it is,
// fits a narrow screen its own way). Scrollbars here take room, as a Mac set to always show them
// draws them (classic-scrollbars.ts).
import '@earendil-works/design-tokens/elanor.css';
import './classic-scrollbars.ts';
import * as pele from 'pele/lazy';
import {createElement} from 'react';
import {flushSync} from 'react-dom';
import {createRoot} from 'react-dom/client';
import {expect, test, vi} from 'vitest';

import {peleDiagrams} from '../../src/engines/index.ts';
import {Diagram, Markdown, type MarkdownDiagramProps} from '../../src/react/index.ts';

const engine = peleDiagrams(async () => pele);
const components = {
  diagram: (props: MarkdownDiagramProps) => createElement(Diagram, {...props, engine}),
};

const lines = (count: number, line: (index: number) => string) =>
  Array.from({length: count}, (_, index) => line(index)).join('\n');

test.each([
  [
    'a flowchart',
    'flowchart LR\n  A[Request] --> B{In the cache?}\n  B -->|yes| C[Serve]\n  B -->|no| D[Build] --> C',
    400,
  ],
  [
    'a tall sequence diagram',
    `sequenceDiagram\n${lines(14, (index) => `  A->>B: Message ${index}\n  B-->>A: Reply ${index}`)}`,
    400,
  ],
  [
    'a flowchart much wider than the text',
    `flowchart LR\n${lines(14, (index) => `  N${index}[Step ${index}] --> N${index + 1}[Step ${index + 1}]`)}`,
    300,
  ],
])('%s neither scrolls nor loses anything to its box', async (_, source, width) => {
  const page = document.createElement('div');
  page.style.inlineSize = `${width}px`;
  document.body.append(page);
  const root = createRoot(page);
  flushSync(() =>
    root.render(
      createElement(Markdown, {
        text: `Text\n\n\`\`\`mermaid\n${source}\n\`\`\`\n\nMore`,
        components,
      }),
    ),
  );
  await vi.waitFor(() => expect(page.querySelector('figure[data-state="drawn"]')).not.toBeNull(), {
    timeout: 15_000,
  });
  const figure = page.querySelector('figure');
  const drawing = figure?.querySelector('svg')?.getBoundingClientRect();
  // The figure and whatever Markdown puts around the drawing within it.
  for (const box of [figure, ...(figure?.querySelectorAll(':not(svg, svg *)') ?? [])]) {
    if (box === null) continue;
    const rect = box.getBoundingClientRect();
    expect(box.scrollHeight).toBeLessThanOrEqual(box.clientHeight);
    expect(box.scrollWidth).toBeLessThanOrEqual(box.clientWidth);
    // No browser scrollbar takes room in it: one takes 8 pixels or more.
    expect(rect.width - box.clientWidth).toBeLessThan(1);
    expect(rect.height - box.clientHeight).toBeLessThan(1);
    // The drawing whole within it.
    expect(drawing?.left).toBeGreaterThanOrEqual(rect.left - 0.5);
    expect(drawing?.right).toBeLessThanOrEqual(rect.left + box.clientWidth + 0.5);
    expect(drawing?.top).toBeGreaterThanOrEqual(rect.top - 0.5);
    expect(drawing?.bottom).toBeLessThanOrEqual(rect.top + box.clientHeight + 0.5);
  }
  expect(document.scrollingElement?.scrollWidth).toBeLessThanOrEqual(window.innerWidth);
  root.unmount();
  page.remove();
});
