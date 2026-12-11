import {DirectionProvider} from '@base-ui/react/direction-provider';
import {renderToStaticMarkup} from 'react-dom/server';
import {describe, expect, test, vi} from 'vitest';
import {page} from 'vitest/browser';

import * as ScrollArea from '../src/scroll-area/index.ts';
import {createScrollArea} from '../src/scroll-area/scroll-area.behavior.ts';
import {nextFrames, render, renderHtml} from './render.tsx';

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
      await expect.poll(read).toEqual({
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

  test.each<Direction>(['ltr', 'rtl'])(
    'moves the horizontal thumb from the start of its track to the end (%s)',
    async (dir) => {
      const {root, room, scrollTo} = mountStatic({dir});
      createScrollArea(root);
      const scrollbar = root.querySelector<HTMLElement>('[data-orientation="horizontal"]');
      const thumb = scrollbar?.firstElementChild;
      if (!scrollbar || !thumb) throw new Error('No horizontal scrollbar.');
      /** Where the thumb sits in its track: 0 at the left, 1 at the right. */
      const position = () => {
        const track = scrollbar.getBoundingClientRect();
        const style = getComputedStyle(scrollbar);
        const left = track.left + Number.parseFloat(style.paddingLeft);
        const right = track.right - Number.parseFloat(style.paddingRight);
        const box = thumb.getBoundingClientRect();
        expect(box.width).toBeLessThan(right - left);
        return Math.round(((box.left - left) / (right - left - box.width)) * 100) / 100;
      };
      const [start, end] = dir === 'ltr' ? [0, 1] : [1, 0];
      await expect.poll(position).toBe(start);
      await scrollTo(dir === 'ltr' ? room().x : -room().x, 0);
      await expect.poll(position).toBe(end);
    },
  );

  test('works again once a removed root is put back', async () => {
    const {root, viewport, read, room} = mountStatic();
    createScrollArea(root);
    const parent = root.parentElement;
    root.remove();
    await nextFrames();
    parent?.append(root);
    expect(viewport.hasAttribute('data-native-scrollbar-hidden')).toBe(true);
    viewport.scrollTo({left: 40});
    await expect.poll(() => read().distances[1]).toBe(`${room().x - 40}px`);
    expect(read().edges).toContain('data-overflow-x-start');
  });

  test('drops an update pending from a resize when destroyed', async () => {
    const {root, viewport, read} = mountStatic();
    const behavior = createScrollArea(root);
    // Reports the resize after the behavior's own observer, which then waits for the next frame.
    const destroyed = new Promise<void>((resolve) => {
      const observer = new ResizeObserver(() => {
        observer.disconnect();
        behavior.destroy();
        resolve();
      });
      observer.observe(viewport);
    });
    await nextFrames();
    root.style.inlineSize = '80px';
    await destroyed;
    await nextFrames();
    expect(read()).toEqual({edges: [], distances: ['', '', '', '']});
    expect(viewport.hasAttribute('data-native-scrollbar-hidden')).toBe(false);
  });

  test.each([
    {at: 'start', width: 100, from: 0, deltaX: 120, scrolled: 120, passedOn: false},
    {at: 'end', width: 100, from: 200, deltaX: 40, scrolled: 200, passedOn: true},
    {at: 'fractional end', width: 100.5, from: 300, deltaX: 40, scrolled: 199, passedOn: true},
  ])(
    'a wheel over the horizontal scrollbar scrolls the viewport, and at an edge passes on to the page (from the $at)',
    async ({width, from, deltaX, scrolled, passedOn}) => {
      const {root, viewport, scrollTo} = mountStatic();
      root.style.inlineSize = `${width}px`;
      createScrollArea(root);
      await scrollTo(from, 0);
      const scrollbar = root.querySelector('[data-orientation="horizontal"]');
      if (!scrollbar) throw new Error('No horizontal scrollbar.');
      await expect.poll(() => getComputedStyle(scrollbar).display).not.toBe('none');
      const wheel = new WheelEvent('wheel', {deltaX, bubbles: true, cancelable: true});
      expect(scrollbar.dispatchEvent(wheel)).toBe(passedOn);
      expect(viewport.scrollLeft).toBe(scrolled);
    },
  );

  test('a second binding to a root shares the first, so the area works until both are destroyed', async () => {
    const {root, viewport, read} = mountStatic();
    const first = createScrollArea(root);
    const second = createScrollArea(root);
    first.destroy();
    const line = viewport.firstElementChild?.firstElementChild;
    if (!(line instanceof HTMLElement)) throw new Error('No content.');
    line.style.inlineSize = '400px';
    await expect.poll(() => read().distances[1]).toBe('300px');
    expect(viewport.hasAttribute('data-native-scrollbar-hidden')).toBe(true);
    second.destroy();
    expect(read()).toEqual({edges: [], distances: ['', '', '', '']});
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

/**
 * How a scroll area's black content shows 2 pixels inside its left and right edges, halfway down,
 * in a screenshot: `solid` black, `faded` to the white page behind it, or how dark in between.
 */
async function edgeLooks(area: HTMLElement) {
  const png = await page.screenshot({element: area, save: false});
  const image = new Image();
  image.src = `data:image/png;base64,${png}`;
  await image.decode();
  const canvas = document.createElement('canvas');
  canvas.width = image.naturalWidth;
  canvas.height = image.naturalHeight;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('No canvas.');
  context.drawImage(image, 0, 0);
  const look = (x: number) => {
    const [red = 0] = context.getImageData(x, canvas.height / 2, 1, 1).data;
    const darkness = 1 - red / 255;
    if (darkness > 0.9) return 'solid';
    return darkness < 0.2 ? 'faded' : darkness;
  };
  return {left: look(2), right: look(canvas.width - 3)};
}

describe('fade', () => {
  /** A scroll area 200 by 40 pixels on a white page, its content a black strip 600 wide. */
  function FadingArea(props: {readonly dir: Direction; readonly fade: boolean}) {
    return (
      <div style={{background: 'white', inlineSize: 200}}>
        <DirectionProvider direction={props.dir}>
          <ScrollArea.Root dir={props.dir}>
            <ScrollArea.Viewport fade={props.fade} style={{blockSize: 40}}>
              <ScrollArea.Content style={{padding: 0}}>
                <div style={{inlineSize: 600, blockSize: 40, background: 'black'}} />
              </ScrollArea.Content>
            </ScrollArea.Viewport>
          </ScrollArea.Root>
        </DirectionProvider>
      </div>
    );
  }

  test.each([
    {dir: 'ltr', fade: true, scrolled: false, left: 'solid', right: 'faded'},
    {dir: 'ltr', fade: true, scrolled: true, left: 'faded', right: 'solid'},
    {dir: 'rtl', fade: true, scrolled: false, left: 'faded', right: 'solid'},
    {dir: 'ltr', fade: false, scrolled: false, left: 'solid', right: 'solid'},
  ] as const)(
    'fades only an edge with more to scroll to ($dir, fade $fade, scrolled $scrolled)',
    async ({dir, fade, scrolled, left, right}) => {
      const {container} = render(<FadingArea dir={dir} fade={fade} />);
      // The Root carries the overflow attributes too, before its Viewport.
      const area = await vi.waitUntil(() =>
        container.querySelector<HTMLElement>('[data-has-overflow-x]'),
      );
      const viewport = area.firstElementChild;
      if (!(viewport instanceof HTMLElement)) throw new Error('No viewport.');
      if (scrolled) {
        viewport.scrollTo({left: viewport.scrollWidth});
        await expect.poll(() => viewport.hasAttribute('data-overflow-x-end')).toBe(false);
      }
      await expect.poll(() => edgeLooks(area)).toEqual({left, right});
    },
  );

  test('fades a static scroll area once its behavior runs', async () => {
    const container = renderHtml(
      renderToStaticMarkup(
        <div style={{background: 'white', inlineSize: 200}}>
          <ScrollArea.StaticRoot>
            <ScrollArea.StaticViewport fade style={{blockSize: 40}}>
              <ScrollArea.StaticContent style={{padding: 0}}>
                <div style={{inlineSize: 600, blockSize: 40, background: 'black'}} />
              </ScrollArea.StaticContent>
            </ScrollArea.StaticViewport>
          </ScrollArea.StaticRoot>
        </div>,
      ),
    );
    const area = container.querySelector<HTMLElement>('[data-elanor="scroll-area"]');
    if (!area) throw new Error('No scroll area.');
    await expect.poll(() => edgeLooks(area)).toEqual({left: 'solid', right: 'solid'});
    createScrollArea(area);
    await expect.poll(() => edgeLooks(area)).toEqual({left: 'solid', right: 'faded'});
  });
});
