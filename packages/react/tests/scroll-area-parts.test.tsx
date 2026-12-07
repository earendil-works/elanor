import type {HydrationOptions} from 'react-dom/client';
import {renderToString} from 'react-dom/server';
import {expect, test, vi} from 'vitest';

import {useScrollAreaParts} from '../src/scroll-area/scroll-area-parts.ts';
import {hydrate, renderHtml} from './render.tsx';

/** A line wider than its 100 pixels, with both scrollbars and the corner. */
function Line() {
  const ScrollArea = useScrollAreaParts();
  return (
    <ScrollArea.Root style={{inlineSize: 100}}>
      <ScrollArea.Viewport fade>
        <ScrollArea.Content style={{padding: 0}}>
          <div style={{inlineSize: 300, blockSize: 10}} />
        </ScrollArea.Content>
      </ScrollArea.Viewport>
      <ScrollArea.Scrollbar>
        <ScrollArea.Thumb />
      </ScrollArea.Scrollbar>
      <ScrollArea.Scrollbar orientation="horizontal">
        <ScrollArea.Thumb />
      </ScrollArea.Scrollbar>
      <ScrollArea.Corner />
    </ScrollArea.Root>
  );
}

test('renders the static parts on the server, which scroll natively', () => {
  const root = renderHtml(renderToString(<Line />)).firstElementChild;
  const viewport = root?.firstElementChild;
  expect(root?.getAttribute('data-elanor')).toBe('scroll-area');
  expect(root?.querySelector(':scope > [data-elanor-scroll-area-corner]')).not.toBeNull();
  expect(viewport instanceof HTMLElement && getComputedStyle(viewport).overflowX).toBe('auto');
  expect(viewport?.hasAttribute('data-fade')).toBe(true);
});

test('hydrates the static parts without a mismatch, then remounts them once as the React parts', async () => {
  const onRecoverableError = vi.fn<NonNullable<HydrationOptions['onRecoverableError']>>();
  const {container} = hydrate(<Line />, {onRecoverableError});
  const serverRoot = container.firstElementChild;
  await expect.poll(() => serverRoot?.isConnected).toBe(false);
  const root = container.firstElementChild;
  expect(root?.hasAttribute('data-elanor')).toBe(false);
  await expect.poll(() => root?.firstElementChild?.hasAttribute('data-has-overflow-x')).toBe(true);
  expect(onRecoverableError).not.toHaveBeenCalled();
});
