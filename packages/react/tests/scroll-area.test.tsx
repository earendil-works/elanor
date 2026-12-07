import {renderToStaticMarkup} from 'react-dom/server';
import {describe, expect, test} from 'vitest';

import * as ScrollArea from '../src/scroll-area/index.ts';
import {createScrollArea} from '../src/scroll-area/scroll-area.behavior.ts';
import {renderHtml} from './render.tsx';

const overflowVariables = [
  '--scroll-area-overflow-x-start',
  '--scroll-area-overflow-x-end',
  '--scroll-area-overflow-y-start',
  '--scroll-area-overflow-y-end',
];

type Direction = 'ltr' | 'rtl';

/**
 * A static scroll area 100 by 50 pixels, its content 300 by 200, with a vertical scrollbar and,
 * unless `verticalOnly`, a horizontal one.
 */
function mountStatic(options: {readonly dir?: Direction; readonly verticalOnly?: boolean} = {}) {
  const container = renderHtml(
    renderToStaticMarkup(
      <ScrollArea.StaticRoot dir={options.dir} style={{inlineSize: 100, blockSize: 50}}>
        <ScrollArea.StaticViewport>
          <ScrollArea.StaticContent style={{padding: 0}}>
            <div style={{inlineSize: 300, blockSize: 200}} />
          </ScrollArea.StaticContent>
        </ScrollArea.StaticViewport>
        <ScrollArea.StaticScrollbar>
          <ScrollArea.StaticThumb />
        </ScrollArea.StaticScrollbar>
        {options.verticalOnly ? null : (
          <ScrollArea.StaticScrollbar orientation="horizontal">
            <ScrollArea.StaticThumb />
          </ScrollArea.StaticScrollbar>
        )}
      </ScrollArea.StaticRoot>,
    ),
  );
  const root = container.querySelector<HTMLElement>('[data-elanor="scroll-area"]');
  const viewport = root?.firstElementChild;
  if (!root || !(viewport instanceof HTMLElement)) throw new Error('No scroll area.');
  const edges = (part: Element) =>
    [...part.attributes]
      .map(({name}) => name)
      .filter((name) => name.startsWith('data-overflow-'))
      .sort();
  const read = () => ({
    edges: edges(viewport),
    distances: overflowVariables.map((name) => viewport.style.getPropertyValue(name)),
  });
  /** How far the content reaches past the viewport, as the browser lays it out. */
  const room = () => ({
    x: viewport.scrollWidth - viewport.clientWidth,
    y: viewport.scrollHeight - viewport.clientHeight,
  });
  const scrollTo = async (left: number, top: number) => {
    viewport.scrollTo({left, top});
    await expect
      .poll(() => viewport.style.getPropertyValue('--scroll-area-overflow-y-start'))
      .toBe(`${top}px`);
  };
  return {root, viewport, edges, read, room, scrollTo};
}

describe('createScrollArea', () => {
  test.each([{verticalOnly: false}, {verticalOnly: true}])(
    'sets the overflow edges and the distance to each end, with every scrollbar or one ($verticalOnly)',
    async ({verticalOnly}) => {
      const {root, edges, read, room, scrollTo} = mountStatic({verticalOnly});
      const behavior = createScrollArea(root);
      const {x, y} = room();
      expect(x).toBeGreaterThan(0);
      expect(read()).toEqual({
        edges: ['data-overflow-x-end', 'data-overflow-y-end'],
        distances: ['0px', `${x}px`, '0px', `${y}px`],
      });
      expect(edges(root)).toEqual(read().edges);

      await scrollTo(40, 30);
      expect(read()).toEqual({
        edges: [
          'data-overflow-x-end',
          'data-overflow-x-start',
          'data-overflow-y-end',
          'data-overflow-y-start',
        ],
        distances: ['40px', `${x - 40}px`, '30px', `${y - 30}px`],
      });

      await scrollTo(x, y);
      expect(read()).toEqual({
        edges: ['data-overflow-x-start', 'data-overflow-y-start'],
        distances: [`${x}px`, '0px', `${y}px`, '0px'],
      });

      behavior.destroy();
      expect(read()).toEqual({edges: [], distances: ['', '', '', '']});
      expect(edges(root)).toEqual([]);
    },
  );

  test('measures from the inline start in right-to-left', async () => {
    const {root, viewport, read, room} = mountStatic({dir: 'rtl'});
    createScrollArea(root);
    const {x, y} = room();
    viewport.scrollTo({left: -40});
    await expect.poll(read).toEqual({
      edges: ['data-overflow-x-end', 'data-overflow-x-start', 'data-overflow-y-end'],
      distances: ['40px', `${x - 40}px`, '0px', `${y}px`],
    });
  });

  test('carries on when Base UI registered the overflow distances first', async () => {
    for (const name of overflowVariables) {
      try {
        CSS.registerProperty({name, syntax: '<length>', inherits: false, initialValue: '0px'});
      } catch {
        // Registered already, by an earlier scroll area on this page.
      }
    }
    // A second copy of the behavior, as beside Base UI's, registers them again.
    const behavior: typeof import('../src/scroll-area/scroll-area.behavior.ts') =
      // @ts-expect-error The query makes Vite load another copy of the module; TypeScript knows none.
      await import('../src/scroll-area/scroll-area.behavior.ts?copy');
    expect(() => behavior.createScrollArea(mountStatic().root)).not.toThrow();
  });
});
