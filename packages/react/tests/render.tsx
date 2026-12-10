import type {ReactNode} from 'react';
import {createRoot, type Root} from 'react-dom/client';
import {afterEach} from 'vitest';

const roots = new Set<Root>();

afterEach(() => {
  for (const root of roots) root.unmount();
  roots.clear();
  document.body.replaceChildren();
});

/**
 * Renders `node` in a new container on the page, unmounted after the test. React commits it in a
 * later task: wait for what it shows with `expect.element` or `expect.poll`.
 */
export function render(node: ReactNode) {
  const container = document.body.appendChild(document.createElement('div'));
  const root = createRoot(container);
  roots.add(root);
  root.render(node);
  return {container, rerender: (next: ReactNode) => root.render(next)};
}

/** Puts server-rendered `html` on the page, in a new container. */
export function renderHtml(html: string): HTMLElement {
  const container = document.body.appendChild(document.createElement('div'));
  container.innerHTML = html;
  return container;
}
