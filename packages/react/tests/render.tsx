import type {ReactNode} from 'react';
import {createRoot, hydrateRoot, type HydrationOptions, type Root} from 'react-dom/client';
import {renderToString} from 'react-dom/server';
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

/** Renders `node` on the server, puts it on the page and hydrates it, unmounted after the test. */
export function hydrate(node: ReactNode, options?: HydrationOptions) {
  const container = renderHtml(renderToString(node));
  const root = hydrateRoot(container, node, options);
  roots.add(root);
  return {container, rerender: (next: ReactNode) => root.render(next)};
}

/** Waits for the next two animation frames, after which a resize observer has reported. */
export async function nextFrames(): Promise<void> {
  for (let frame = 0; frame < 2; frame++) {
    await new Promise((resolve) => requestAnimationFrame(resolve));
  }
}
