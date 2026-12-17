import type {ReactNode} from 'react';
import {afterEach, describe, expect, inject, test, vi} from 'vitest';
import {cdp, page, userEvent} from 'vitest/browser';

import {IconButton} from '../src/icon-button/icon-button.tsx';
import type {ImageViewerHandle, ImageViewerItem} from '../src/image-viewer/handle.ts';
import * as ImageViewer from '../src/image-viewer/index.ts';
import type {ImageViewerZoomOption} from '../src/image-viewer/zoom.ts';
import {nextFrames, render} from './render.tsx';

/** A picture 800 × 500 px: smaller than the stage, so its fitted width is its own, 800 px. */
function drawing(fill: string): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="500"><rect width="800" height="500" fill="${fill}"/></svg>`;
}

const ridge: ImageViewerItem = {
  src: `data:image/svg+xml,${encodeURIComponent(drawing('#4f6a78'))}`,
  alt: 'The ridge',
  filename: 'ridge.svg',
  width: 800,
  height: 500,
};

const lake: ImageViewerItem = {...ridge, alt: 'The lake'};

const flowSource = 'flowchart LR\n  a --> b';

const flow: ImageViewerItem = {
  ...ridge,
  alt: 'A flow from a to b',
  filename: 'flow.svg',
  source: {text: flowSource, filename: 'flow.mmd'},
};

interface ViewerProps {
  readonly zoom?: ImageViewerZoomOption | undefined;
  /** Leaves out the Zoom group. */
  readonly zoomBar?: false | undefined;
  readonly renderItem?: (item: ImageViewerItem) => ReactNode;
  readonly actions?: ReactNode;
  /** ZoomLevel's formatter. */
  readonly level?: (percent: number) => string;
}

/** A viewer with every part. */
function viewer(handle: ImageViewerHandle, props: ViewerProps) {
  return (
    <ImageViewer.Root handle={handle}>
      <ImageViewer.Popup zoom={props.zoom}>
        <ImageViewer.Picture renderItem={props.renderItem} />
        <ImageViewer.Actions>{props.actions}</ImageViewer.Actions>
        <ImageViewer.Close />
        <ImageViewer.Previous />
        <ImageViewer.Next />
        {props.zoomBar === false ? null : (
          <ImageViewer.Zoom>
            <ImageViewer.ZoomOut />
            <ImageViewer.ZoomLevel>{props.level}</ImageViewer.ZoomLevel>
            <ImageViewer.ZoomIn />
            <ImageViewer.ZoomReset />
          </ImageViewer.Zoom>
        )}
      </ImageViewer.Popup>
    </ImageViewer.Root>
  );
}

/** Opens a viewer on `pictures`, the first one shown; `rerender` gives it other props. */
async function open(pictures: readonly ImageViewerItem[], props: ViewerProps = {}) {
  const handle = ImageViewer.createHandle();
  const {rerender} = render(viewer(handle, props));
  // Rendered: the handle reaches the Root once it has committed.
  await vi.waitUntil(() => document.body.childElementCount > 0);
  await vi.waitUntil(() => {
    handle.open({pictures, index: 0});
    return handle.isOpen;
  });
  await expect.element(page.getByRole('dialog')).toBeVisible();
  return {rerender: (next: ViewerProps) => rerender(viewer(handle, next))};
}

/** The current picture as shown: its `img`, or what `renderItem` drew. */
function shown(): HTMLElement {
  const element = document.querySelector<HTMLElement>('[data-current] [data-image-viewer-picture]');
  if (!element) throw new Error('No current picture.');
  return element;
}

const width = () => Math.round(shown().getBoundingClientRect().width);
const level = () => page.getByRole('group', {name: 'Zoom'}).getByRole('status');
/** ZoomLevel's percentage as shown, which screen readers skip. */
const shownLevel = () =>
  document.querySelector('[role="group"][aria-label="Zoom"] span[aria-hidden="true"]')?.textContent;
const button = (name: string) => page.getByRole('button', {name, exact: true});

/** A wheel's turn over the stage at a point, as a mouse or a trackpad sends it. */
function wheel(x: number, y: number, init: WheelEventInit) {
  const target = document.elementFromPoint(x, y);
  if (!target) throw new Error('Nothing at the point.');
  target.dispatchEvent(
    new WheelEvent('wheel', {clientX: x, clientY: y, bubbles: true, cancelable: true, ...init}),
  );
}

/** Longer than the wheel takes to settle, and than a double click or a double tap. */
const settled = () => new Promise((resolve) => setTimeout(resolve, 400));

/** A finger's pointer event on the picture, as a touch screen sends it. */
function touch(type: string, pointerId: number, x: number, y: number) {
  shown().dispatchEvent(
    new PointerEvent(type, {
      pointerId,
      pointerType: 'touch',
      isPrimary: pointerId === 1,
      clientX: x,
      clientY: y,
      bubbles: true,
      cancelable: true,
    }),
  );
}

/** Two fingers on the picture's center, spread to `times` their distance, and lifted. */
function pinch(times: number) {
  const x = innerWidth / 2;
  const y = innerHeight / 2;
  touch('pointerdown', 1, x - 20, y);
  touch('pointerdown', 2, x + 20, y);
  for (let step = 1; step <= 10; step++) {
    const spread = 20 * (1 + ((times - 1) * step) / 10);
    touch('pointermove', 1, x - spread, y);
    touch('pointermove', 2, x + spread, y);
  }
  touch('pointerup', 1, x - 20 * times, y);
  touch('pointerup', 2, x + 20 * times, y);
}

/** Two short taps on the picture's center. */
function doubleTap() {
  const x = innerWidth / 2;
  const y = innerHeight / 2;
  for (const pointerId of [1, 2]) {
    touch('pointerdown', pointerId, x, y);
    touch('pointerup', pointerId, x, y);
  }
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('ImageViewer zoom', () => {
  test('is off by default: no zoom parts, and the mouse, the wheel and the keys leave the picture at fit', async () => {
    await open([ridge]);
    expect(width()).toBe(800);
    expect(document.querySelector('[role="group"][aria-label="Zoom"]')).toBeNull();
    expect(document.querySelector('[aria-label="Zoom in"]')).toBeNull();

    const {left, top} = shown().getBoundingClientRect();
    wheel(left + 100, top + 100, {deltaY: -100, ctrlKey: true});
    await settled();
    expect(width()).toBe(800);
    await userEvent.keyboard('+');
    await settled();
    expect(width()).toBe(800);
    await userEvent.dblClick(shown());
    await settled();
    expect(width()).toBe(800);
  });

  test('is off by default: a pinch stops at 4 times, as before there was a zoom option', async () => {
    await open([ridge]);
    pinch(10);
    await expect.poll(width).toBe(3200);
  });

  test('is off by default: a double tap zooms to twice the size, as before there was a zoom option', async () => {
    await open([ridge]);
    doubleTap();
    await expect.poll(width).toBe(1600);
  });

  test('with zoom on, a pinch goes past 4 times and a double tap to 250%', async () => {
    await open([ridge], {zoom: {}});
    pinch(10);
    await expect.poll(width).toBe(4800);
    await userEvent.click(button('Reset zoom'));
    await expect.poll(width).toBe(800);
    doubleTap();
    await expect.poll(width).toBe(2000);
  });

  test('Zoom in, Zoom out and Reset zoom step through the levels and show them', async () => {
    await open([ridge], {zoom: {}});
    await expect.element(level()).toHaveTextContent('100%');
    await expect.element(button('Reset zoom')).toHaveAttribute('aria-disabled', 'true');

    await userEvent.click(button('Zoom in'));
    await expect.element(level()).toHaveTextContent('150%');
    expect(width()).toBe(1200);
    await userEvent.click(button('Zoom in'));
    await expect.element(level()).toHaveTextContent('200%');
    await userEvent.click(button('Zoom out'));
    await expect.element(level()).toHaveTextContent('150%');
    await userEvent.click(button('Reset zoom'));
    await expect.element(level()).toHaveTextContent('100%');
    expect(width()).toBe(800);

    await userEvent.click(button('Zoom out'));
    await expect.element(level()).toHaveTextContent('75%');
    expect(width()).toBe(600);
    await userEvent.click(button('Zoom out'));
    await expect.element(level()).toHaveTextContent('50%');
    await expect.element(button('Zoom out')).toHaveAttribute('aria-disabled', 'true');
  });

  test('Zoom in stops at `max`, and keeps the focus there', async () => {
    await open([ridge], {zoom: {max: 2}});
    await userEvent.click(button('Zoom in'));
    await userEvent.click(button('Zoom in'));
    await expect.element(level()).toHaveTextContent('200%');
    await expect.element(button('Zoom in')).toHaveAttribute('aria-disabled', 'true');
    await expect.element(button('Zoom in')).toHaveFocus();
    await userEvent.keyboard('{Enter}');
    await expect.element(level()).toHaveTextContent('200%');
  });

  test('+ and − zoom a step, and 0 zooms back to fit', async () => {
    await open([ridge], {zoom: {}});
    await userEvent.keyboard('+');
    await expect.element(level()).toHaveTextContent('150%');
    await userEvent.keyboard('-');
    await userEvent.keyboard('-');
    await expect.element(level()).toHaveTextContent('75%');
    await userEvent.keyboard('0');
    await expect.element(level()).toHaveTextContent('100%');
    expect(width()).toBe(800);
  });

  test.each([
    {controls: 'above and below', zoomBar: undefined},
    // So the picture's place at rest is off the stage's center.
    {controls: 'only above', zoomBar: false},
  ] as const)(
    'Ctrl with the wheel zooms at the pointer, keeping the point under it, with controls $controls',
    async ({zoomBar}) => {
      await open([ridge], {zoom: {}, zoomBar});
      // Zoomed in first, so the picture's edges stay outside the stage's and don't hold it back.
      await userEvent.keyboard('++');
      await expect.poll(width).toBe(1600);
      const before = shown().getBoundingClientRect();
      const x = innerWidth / 2 + 100;
      const y = innerHeight / 2 + 50;
      for (let turn = 0; turn < 3; turn++) wheel(x, y, {deltaY: -10, ctrlKey: true});
      await expect.poll(width).toBeGreaterThan(1600);

      const after = shown().getBoundingClientRect();
      expect((x - after.left) / after.width).toBeCloseTo((x - before.left) / before.width, 3);
      expect((y - after.top) / after.height).toBeCloseTo((y - before.top) / before.height, 3);
    },
  );

  test('ZoomLevel says the zoom once the wheel has settled', async () => {
    await open([ridge], {zoom: {}});
    wheel(innerWidth / 2, innerHeight / 2, {deltaY: -30, ctrlKey: true});
    await expect.poll(width).toBeGreaterThan(800);
    await expect.element(level()).toHaveTextContent(`${Math.round(width() / 8)}%`);
  });

  test('ZoomLevel shows the zoom in every frame of a wheel, and its status says it once it settles', async () => {
    await open([ridge], {zoom: {}});
    expect(shownLevel()).toBe('100%');
    wheel(innerWidth / 2, innerHeight / 2, {deltaY: -30, ctrlKey: true});
    await nextFrames();
    const zoomed = `${Math.round(width() / 8)}%`;
    expect(zoomed).not.toBe('100%');
    expect(shownLevel()).toBe(zoomed);
    // Read once, not in every frame.
    await expect.element(level()).toHaveTextContent('100%');
    await expect.element(level()).toHaveTextContent(zoomed);
  });

  test('ZoomLevel shows a new formatter at once, also without a zoom', async () => {
    const {rerender} = await open([ridge], {zoom: {}});
    rerender({zoom: {}, level: (percent) => `Zoom ${percent}%`});
    await expect.element(level()).toHaveTextContent('Zoom 100%');
    await nextFrames();
    expect(shownLevel()).toBe('Zoom 100%');
  });

  test.each([
    {controls: 'above and below', zoomBar: undefined},
    // So the picture's place at rest is off the stage's center.
    {controls: 'only above', zoomBar: false},
  ] as const)(
    'the wheel pans a zoomed picture to the edges of the stage and no further, with controls $controls',
    async ({zoomBar}) => {
      await open([ridge], {zoom: {}, zoomBar});
      await userEvent.keyboard('+++');
      await expect.poll(width).toBe(2400);
      const x = innerWidth / 2;
      const y = innerHeight / 2;
      wheel(x, y, {deltaX: -5000, deltaY: -5000});
      await expect.poll(() => shown().getBoundingClientRect().top).toBe(0);
      expect(shown().getBoundingClientRect().left).toBe(0);
      wheel(x, y, {deltaX: 5000, deltaY: 5000});
      await expect.poll(() => shown().getBoundingClientRect().bottom).toBe(innerHeight);
      expect(shown().getBoundingClientRect().right).toBe(innerWidth);
    },
  );

  test('a zoomed picture just short of the stage stays inside it, with controls only above', async () => {
    // 511 px high at fit: 767 at 150%, a pixel short of the stage's 768.
    await open([{...ridge, height: 511}], {zoom: {}, zoomBar: false});
    await userEvent.keyboard('+');
    await expect.poll(width).toBe(1200);
    const {top, bottom} = shown().getBoundingClientRect();
    expect(top).toBeGreaterThanOrEqual(0);
    expect(bottom).toBeLessThanOrEqual(innerHeight);
  });

  test('the wheel alone never zooms, and pans a zoomed picture', async () => {
    await open([ridge], {zoom: {}});
    const fit = shown().getBoundingClientRect();
    wheel(fit.left + 10, fit.top + 10, {deltaY: 100});
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(shown().getBoundingClientRect().toJSON()).toEqual(fit.toJSON());

    await userEvent.keyboard('++');
    await expect.element(level()).toHaveTextContent('200%');
    const zoomed = shown().getBoundingClientRect();
    wheel(zoomed.left + 500, zoomed.top + 500, {deltaY: 100});
    await expect.poll(() => shown().getBoundingClientRect().top).toBe(zoomed.top - 100);
    expect(width()).toBe(1600);
  });

  test('a double click zooms to 250%, and another back to fit', async () => {
    await open([ridge], {zoom: {}});
    await userEvent.dblClick(shown());
    await expect.element(level()).toHaveTextContent('250%');
    expect(width()).toBe(2000);
    await userEvent.dblClick(shown());
    await expect.element(level()).toHaveTextContent('100%');
    expect(width()).toBe(800);
  });

  test('the arrow keys step at fit, and pan a zoomed picture', async () => {
    await open([ridge, lake], {zoom: {}});
    await userEvent.keyboard('{ArrowRight}');
    await expect.element(page.getByRole('dialog', {name: 'The lake'})).toBeVisible();

    await userEvent.keyboard('++');
    await expect.element(level()).toHaveTextContent('200%');
    const zoomed = shown().getBoundingClientRect();
    await userEvent.keyboard('{ArrowRight}');
    await expect.poll(() => shown().getBoundingClientRect().left).toBeLessThan(zoomed.left);
    await userEvent.keyboard('{ArrowDown}');
    await expect.poll(() => shown().getBoundingClientRect().top).toBeLessThan(zoomed.top);
    await expect.element(page.getByRole('dialog', {name: 'The lake'})).toBeVisible();
  });

  test('a mouse drags a zoomed picture without closing the viewer', async () => {
    await open([ridge], {zoom: {}});
    await userEvent.keyboard('++');
    await expect.element(level()).toHaveTextContent('200%');
    expect(getComputedStyle(shown()).cursor).toBe('grab');
    const zoomed = shown().getBoundingClientRect();
    const x = Math.round(innerWidth / 2);
    const y = Math.round(innerHeight / 2);
    // The picture follows the whole drag, from the press, also the first moves before it's a drag.
    await userEvent.pointer([
      {coords: {x, y}, keys: '[MouseLeft>]'},
      {coords: {x: x - 10, y}},
      {coords: {x: x - 130, y: y - 80}},
      {keys: '[/MouseLeft]'},
    ]);
    await expect.poll(() => shown().getBoundingClientRect().left).toBeCloseTo(zoomed.left - 130, 0);
    expect(shown().getBoundingClientRect().top).toBeCloseTo(zoomed.top - 80, 0);
    await expect.element(page.getByRole('dialog')).toBeVisible();
  });

  test("a double click zooms only after a mouse press, not after a touch screen's taps", async () => {
    await open([ridge], {zoom: {}});
    const x = innerWidth / 2;
    const y = innerHeight / 2;
    touch('pointerdown', 1, x, y);
    touch('pointerup', 1, x, y);
    shown().dispatchEvent(new MouseEvent('dblclick', {clientX: x, clientY: y, bubbles: true}));
    await settled();
    expect(width()).toBe(800);
  });

  test('on a touch screen, Previous and Next stay visually hidden with zoom on', async () => {
    await cdp().send('Emulation.setTouchEmulationEnabled', {enabled: true, maxTouchPoints: 1});
    try {
      expect(matchMedia('(pointer: coarse)').matches).toBe(true);
      await open([ridge, lake], {zoom: {}});
      for (const name of ['Previous image', 'Next image']) {
        const {width: size} = button(name).element().getBoundingClientRect();
        expect(size).toBeLessThanOrEqual(1);
      }
      // The zoom buttons get the touch screen's 48 px.
      expect(button('Zoom in').element().getBoundingClientRect().width).toBe(48);
    } finally {
      await cdp().send('Emulation.setTouchEmulationEnabled', {enabled: false});
    }
  });

  test('opens with the focus on Close, not on an action before it', async () => {
    await open([ridge], {zoom: {}, actions: <ImageViewer.Download />});
    await expect.element(button('Close')).toHaveFocus();
  });

  test("typing + or 0 in a field of yours in the viewer doesn't zoom", async () => {
    await open([ridge], {zoom: {}, actions: <input aria-label="Caption" />});
    await userEvent.type(page.getByRole('textbox', {name: 'Caption'}), '++0');
    await expect.element(page.getByRole('textbox', {name: 'Caption'})).toHaveValue('++0');
    await settled();
    await expect.element(level()).toHaveTextContent('100%');
    expect(width()).toBe(800);
  });

  test('the arrow keys in a field of yours in the viewer move its caret, not the pictures', async () => {
    await open([ridge, lake], {actions: <input aria-label="Caption" defaultValue="Ridge" />});
    const field = page.getByRole('textbox', {name: 'Caption'});
    await userEvent.click(field);
    const input = field.element();
    if (!(input instanceof HTMLInputElement)) throw new Error('No field.');
    input.setSelectionRange(0, 0);
    await userEvent.keyboard('{ArrowRight}');
    await settled();
    expect(input.selectionStart).toBe(1);
    await expect.element(page.getByRole('dialog', {name: 'The ridge'})).toBeVisible();
  });

  test('a zoomed picture shows the grab cursor only with zoom on, where a mouse drags it', async () => {
    await open([ridge]);
    pinch(2);
    await expect.poll(width).toBe(1600);
    expect(getComputedStyle(shown()).cursor).not.toBe('grab');
  });

  test('the next picture starts at fit', async () => {
    await open([ridge, lake], {zoom: {}});
    await userEvent.click(button('Zoom in'));
    await expect.element(level()).toHaveTextContent('150%');
    await userEvent.click(button('Next image'));
    await expect.element(page.getByRole('dialog', {name: 'The lake'})).toBeVisible();
    await expect.element(level()).toHaveTextContent('100%');
    expect(width()).toBe(800);
  });
});

describe('ImageViewer actions', () => {
  /** Catches the file a download saves, instead of saving it. */
  function catchDownloads() {
    const saved: {name: string; blob: Promise<Blob>}[] = [];
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      saved.push({name: this.download, blob: fetch(this.href).then((file) => file.blob())});
    });
    return saved;
  }

  test('Download saves the picture under its name', async () => {
    const saved = catchDownloads();
    await open([ridge], {actions: <ImageViewer.Download />});
    await userEvent.click(button('Download'));
    await expect.poll(() => saved.length).toBe(1);
    expect(saved[0]?.name).toBe('ridge.svg');
    expect(await (await saved[0]?.blob)?.text()).toBe(drawing('#4f6a78'));
  });

  test("Download corrects a filename whose extension isn't the file's type", async () => {
    const saved = catchDownloads();
    await open([{...ridge, filename: 'ridge.png'}], {actions: <ImageViewer.Download />});
    await userEvent.click(button('Download'));
    await expect.poll(() => saved.length).toBe(1);
    expect(saved[0]?.name).toBe('ridge.svg');
  });

  test('Download names a picture without a filename by its type', async () => {
    const saved = catchDownloads();
    const {filename: _, ...unnamed} = ridge;
    await open([unnamed], {actions: <ImageViewer.Download />});
    await userEvent.click(button('Download'));
    await expect.poll(() => saved.length).toBe(1);
    expect(saved[0]?.name).toBe('image.svg');
  });

  test('Download opens a picture the browser may not fetch, such as from another origin without CORS, in a new tab', async () => {
    const opened = vi.spyOn(window, 'open').mockReturnValue(null);
    vi.spyOn(window, 'fetch').mockRejectedValue(new TypeError('Failed to fetch'));
    const src = 'https://pictures.example/ridge.jpg';
    await open([{...ridge, src}], {actions: <ImageViewer.Download />});
    await userEvent.click(button('Download'));
    await expect.poll(() => opened.mock.calls).toEqual([[src, '_blank', 'noopener']]);
  });

  test('Download announces a picture it may not fetch when the click no longer lets it open a tab', async () => {
    const opened = vi.spyOn(window, 'open').mockReturnValue(null);
    vi.spyOn(window, 'fetch').mockRejectedValue(new TypeError('Failed to fetch'));
    // As after a slow server: the click's activation has run out.
    vi.spyOn(UserActivation.prototype, 'isActive', 'get').mockReturnValue(false);
    await open([{...ridge, src: 'https://pictures.example/ridge.jpg'}], {
      actions: <ImageViewer.Download />,
    });
    await userEvent.click(button('Download'));
    await expect.element(page.getByText('Could not download. Try again.')).toBeInTheDocument();
    expect(opened).not.toHaveBeenCalled();
  });

  test("Download announces a picture its server doesn't have, and opens no tab", async () => {
    const opened = vi.spyOn(window, 'open').mockReturnValue(null);
    vi.spyOn(window, 'fetch').mockImplementation(async () => new Response('', {status: 404}));
    await open([{...ridge, src: `${location.origin}/pictures/gone.svg`}], {
      actions: <ImageViewer.Download />,
    });
    await userEvent.click(button('Download'));
    await expect.element(page.getByText('Could not download. Try again.')).toBeInTheDocument();
    expect(opened).not.toHaveBeenCalled();
  });

  test('Download with several formats offers each file by name', async () => {
    const saved = catchDownloads();
    await open([flow], {
      actions: <ImageViewer.Download formats={['image', 'png', 'source']} />,
    });
    await userEvent.click(button('Download'));
    const names = page
      .getByRole('menuitem')
      .elements()
      .map((item) => item.textContent);
    expect(names).toEqual(['flow.svg', 'flow.png', 'flow.mmd']);

    await userEvent.click(page.getByRole('menuitem', {name: 'flow.mmd'}));
    await expect.poll(() => saved.length).toBe(1);
    expect(await (await saved[0]?.blob)?.text()).toBe(flowSource);

    await userEvent.click(button('Download'));
    await userEvent.click(page.getByRole('menuitem', {name: 'flow.png'}));
    await expect.poll(() => saved.length).toBe(2);
    expect(saved[1]?.name).toBe('flow.png');
    expect((await saved[1]?.blob)?.type).toBe('image/png');
  });

  test('Download shows for a picture whose URL has a malformed escape, named by its path as is', async () => {
    const saved = catchDownloads();
    const src = `${location.origin}/photos/a%E0.svg`;
    // A new response for each fetch: the test reads the saved file through `fetch` too.
    vi.spyOn(window, 'fetch').mockImplementation(
      async () => new Response(drawing('#4f6a78'), {headers: {'Content-Type': 'image/svg+xml'}}),
    );
    await open([{src, alt: 'A photo', width: 800, height: 500}], {
      actions: <ImageViewer.Download />,
    });
    await userEvent.click(button('Download'));
    await expect.poll(() => saved.length).toBe(1);
    expect(saved[0]?.name).toBe('a%E0.svg');
  });

  test('Escape closes the Download menu, not the viewer', async () => {
    await open([flow], {actions: <ImageViewer.Download formats={['image', 'source']} />});
    await userEvent.click(button('Download'));
    await expect.element(page.getByRole('menu')).toBeVisible();
    await userEvent.keyboard('{Escape}');
    await expect.element(page.getByRole('menu')).not.toBeInTheDocument();
    await expect.element(page.getByRole('dialog')).toBeVisible();
  });

  /** The size of the PNG the menu's `.png` file saves for `picture`. */
  async function pngOf(picture: ImageViewerItem) {
    const saved = catchDownloads();
    await open([picture], {actions: <ImageViewer.Download formats={['image', 'png']} />});
    await userEvent.click(button('Download'));
    await userEvent.click(page.getByRole('menuitem', {name: /\.png$/u}));
    await expect.poll(() => saved.length, {timeout: 20_000}).toBe(1);
    const blob = await saved[0]?.blob;
    if (!blob) throw new Error('No PNG.');
    expect(blob.type).toBe('image/png');
    const {width: pngWidth, height: pngHeight} = await createImageBitmap(blob);
    return {width: pngWidth, height: pngHeight};
  }

  test('a PNG of a photo has its own pixels', async () => {
    const canvas = document.createElement('canvas');
    canvas.width = 300;
    canvas.height = 200;
    const photo = {...ridge, filename: 'photo.jpg', src: canvas.toDataURL('image/jpeg')};
    expect(await pngOf(photo)).toEqual({width: 300, height: 200});
  });

  test('a PNG of a photo from another origin that allows it (CORS) has its own pixels', async () => {
    const photo = {...ridge, filename: 'photo.jpg', src: `${inject('otherOrigin')}/photo.png`};
    expect(await pngOf(photo)).toEqual({width: 30, height: 20});
  });

  test('a PNG of an SVG is twice its size', async () => {
    expect(await pngOf(ridge)).toEqual({width: 1600, height: 1000});
  });

  test('a PNG of an SVG whose type has a charset, with only a viewBox, is twice its size', async () => {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 240"><rect width="640" height="240"/></svg>`;
    const diagram = {
      ...ridge,
      src: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`,
      width: 640,
      height: 240,
    };
    expect(await pngOf(diagram)).toEqual({width: 1280, height: 480});
  });

  test('a PNG stays within 16,384 px a side and 16.7 megapixels', async () => {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="12000" height="6000"><rect width="12000" height="6000"/></svg>`;
    const wide = {
      ...ridge,
      src: `data:image/svg+xml,${encodeURIComponent(svg)}`,
      width: 12_000,
      height: 6000,
    };
    const size = await pngOf(wide);
    expect(Math.max(size.width, size.height)).toBeLessThanOrEqual(16_384);
    expect(size.width * size.height).toBeLessThanOrEqual(16_777_216);
    expect(size.width / size.height).toBeCloseTo(2, 2);
  });

  test('Download leaves out the source of a picture without one', async () => {
    await open([ridge], {actions: <ImageViewer.Download formats={['image', 'source']} />});
    await userEvent.click(button('Download'));
    // One format left: a button, no menu.
    await expect.element(page.getByRole('menu')).not.toBeInTheDocument();
  });

  test('CopySource copies the source, and shows only with one', async () => {
    const writeText = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue();
    await open([flow, ridge], {actions: <ImageViewer.CopySource />});
    await userEvent.click(button('Copy source'));
    expect(writeText).toHaveBeenCalledWith(flowSource);

    await userEvent.click(button('Next image'));
    await expect.element(page.getByRole('dialog', {name: 'The ridge'})).toBeVisible();
    await expect.element(button('Copy source')).not.toBeInTheDocument();
  });

  test.each(['information', 'negative', 'positive'] as const)(
    'the viewer keeps its on-media color for %s actions',
    async (semantic) => {
      await open([ridge], {
        actions: (
          <>
            <ImageViewer.Download semantic={semantic} />
            <IconButton aria-label="Share" hierarchy="secondary" semantic={semantic} />
          </>
        ),
      });
      const onMedia = 'rgb(240, 245, 250)';
      page
        .getByRole('dialog')
        .element()
        .style.setProperty('--semantic-color-text-on-media', onMedia);
      for (const name of ['Download', 'Share']) {
        expect(getComputedStyle(button(name).element()).color).toBe(onMedia);
      }
    },
  );

  test('buttons of your own in Actions are in its group', async () => {
    await open([ridge], {actions: <button type="button">Share</button>});
    await expect
      .element(page.getByRole('group', {name: 'Actions'}).getByRole('button', {name: 'Share'}))
      .toBeVisible();
  });
});

describe('ImageViewer renderItem', () => {
  test('draws an item in place of its img, named by its alt, filling its box, and zooms it', async () => {
    await open([flow], {
      zoom: {},
      renderItem: () => (
        <svg viewBox="0 0 800 500">
          <rect width="800" height="500" />
        </svg>
      ),
    });
    const drawn = page.getByRole('img', {name: 'A flow from a to b'});
    await expect.element(drawn).toBeVisible();
    expect(document.querySelector('[data-current] img')).toBeNull();
    const drawing = () => drawn.element().querySelector('svg')?.getBoundingClientRect().width;
    expect(drawing()).toBe(800);

    await userEvent.click(button('Zoom in'));
    await expect.element(level()).toHaveTextContent('150%');
    expect(drawing()).toBe(1200);
  });

  test.each([undefined, null])('returning %s keeps the img', async (drawn) => {
    await open([ridge], {renderItem: () => drawn});
    await expect.element(page.getByRole('img', {name: 'The ridge'})).toBeVisible();
    expect(shown().tagName).toBe('IMG');
  });
});

describe('ImageViewer flight', () => {
  /** Opens the viewer from a Trigger that shows `children`, 160 × 100 px, and lets it run. */
  async function openFrom(children: ReactNode) {
    const handle = ImageViewer.createHandle();
    render(
      <>
        <ImageViewer.Trigger
          handle={handle}
          pictures={[ridge]}
          index={0}
          aria-label="Open the ridge"
          style={{display: 'block', inlineSize: 160, blockSize: 100, padding: 0, border: 0}}
        >
          {children}
        </ImageViewer.Trigger>
        {viewer(handle, {})}
      </>,
    );
    // Taken before it opens: the modal viewer hides the rest of the page from locators.
    const locator = page.getByRole('button', {name: 'Open the ridge'});
    await expect.element(locator).toBeVisible();
    const trigger = locator.element();
    await userEvent.click(trigger);
    return trigger.getBoundingClientRect();
  }

  /** The picture's box at the start of its opening flight, or `undefined` without a flight. */
  async function start() {
    await expect.element(page.getByRole('dialog')).toBeInTheDocument();
    const flight = shown().parentElement;
    if (!flight) throw new Error('No flight.');
    await nextFrames();
    const moves = flight
      .getAnimations()
      .filter(
        (animation) =>
          animation instanceof CSSTransition && animation.transitionProperty === 'transform',
      );
    if (moves.length === 0) return undefined;
    for (const move of moves) {
      move.pause();
      move.currentTime = 0;
    }
    return flight.getBoundingClientRect();
  }

  test('grows from a Trigger that shows no img, such as a diagram button with an SVG', async () => {
    await cdp().send('Emulation.setEmulatedMedia', {
      features: [{name: 'prefers-reduced-motion', value: 'no-preference'}],
    });
    try {
      const from = await openFrom(
        <svg viewBox="0 0 160 100" aria-hidden="true">
          <rect width="160" height="100" />
        </svg>,
      );
      const box = await start();
      expect(box?.left).toBeCloseTo(from.left, 0);
      expect(box?.top).toBeCloseTo(from.top, 0);
      expect(box?.width).toBeCloseTo(from.width, 0);
      expect(box?.height).toBeCloseTo(from.height, 0);
    } finally {
      await cdp().send('Emulation.setEmulatedMedia', {
        features: [{name: 'prefers-reduced-motion', value: 'reduce'}],
      });
    }
  });

  test('only fades with reduced motion', async () => {
    await openFrom(
      <svg viewBox="0 0 160 100" aria-hidden="true">
        <rect width="160" height="100" />
      </svg>,
    );
    expect(await start()).toBeUndefined();
  });
});

describe('ImageViewer layout', () => {
  /** Close's and Download's bottom edge. */
  const controlsAbove = () =>
    Math.max(
      ...['Close', 'Download'].map((name) => button(name).element().getBoundingClientRect().bottom),
    );

  test.each([
    {
      where: 'a desktop',
      size: [1024, 768],
      touch: false,
      zoom: {},
      label: 'on',
      below: 'the zoom bar',
    },
    {
      where: 'a desktop',
      size: [1024, 768],
      touch: false,
      zoom: 'off',
      label: 'off',
      below: 'a margin',
    },
    {
      where: 'a portrait phone',
      size: [390, 812],
      touch: true,
      zoom: {},
      label: 'on',
      below: 'the zoom bar',
    },
    {
      where: 'a portrait phone',
      size: [390, 812],
      touch: true,
      zoom: 'off',
      label: 'off',
      below: 'a margin',
    },
    // Too short to spare the zoom bar's room.
    {
      where: 'a landscape phone',
      size: [844, 390],
      touch: true,
      zoom: {},
      label: 'on',
      below: 'a margin',
    },
  ] as const)(
    'on $where with zoom $label, a picture that fits by its height keeps clear of the controls above it and keeps $below below it',
    async ({size: [width, height], touch, zoom, below}) => {
      await page.viewport(width, height);
      await cdp().send('Emulation.setTouchEmulationEnabled', {enabled: touch, maxTouchPoints: 1});
      try {
        await open([{...ridge, alt: 'A tall picture', width: 400, height: 1000}], {
          zoom,
          actions: <ImageViewer.Download />,
        });
        const picture = shown().getBoundingClientRect();
        expect(picture.top).toBeGreaterThanOrEqual(controlsAbove());
        if (below === 'the zoom bar') {
          const bar = page.getByRole('group', {name: 'Zoom'}).element().getBoundingClientRect();
          expect(picture.bottom).toBeLessThanOrEqual(bar.top);
        } else {
          // No room kept for a zoom bar: no more than the margin, less than a control's height.
          expect(innerHeight - picture.bottom).toBeLessThan(40);
        }
      } finally {
        await cdp().send('Emulation.setTouchEmulationEnabled', {enabled: false});
        await page.viewport(1024, 768);
      }
    },
  );
});
