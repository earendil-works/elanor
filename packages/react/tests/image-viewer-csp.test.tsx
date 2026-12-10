// A page whose CSP loads images only from itself and `data:` URLs and connects only to itself, as a
// strict header would make it (`default-src 'self'` gives the same for both). Download still saves
// every format of a picture in a `data:` URL, and the page refuses nothing.
import {beforeAll, expect, test, vi} from 'vitest';
import {page, userEvent} from 'vitest/browser';

import type {ImageViewerItem} from '../src/image-viewer/handle.ts';
import * as ImageViewer from '../src/image-viewer/index.ts';
import {render} from './render.tsx';

/** What the page's CSP refused: the directive and the URL. */
const violations: string[] = [];

beforeAll(() => {
  document.addEventListener('securitypolicyviolation', (event) =>
    violations.push(`${event.violatedDirective}: ${event.blockedURI}`),
  );
  const policy = document.createElement('meta');
  policy.httpEquiv = 'Content-Security-Policy';
  policy.content = "img-src 'self' data:; connect-src 'self'";
  document.head.append(policy);
});

const svg =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 240"><rect width="640" height="240"/></svg>';

const diagram: ImageViewerItem = {
  src: `data:image/svg+xml,${encodeURIComponent(svg)}`,
  filename: 'diagram.svg',
  alt: 'A diagram',
  width: 640,
  height: 240,
  source: {text: 'flowchart LR\n  a --> b', filename: 'diagram.mmd'},
};

test('the page refuses a fetch of a data: URL', async () => {
  await expect(fetch(diagram.src)).rejects.toThrow();
  await expect.poll(() => violations).toEqual([`connect-src: data`]);
});

test('Download saves the SVG, a PNG and the source of a picture in a data: URL', async () => {
  violations.length = 0;
  // The files saved, caught where the viewer makes their URLs, as the page may not fetch those.
  const files = new Map<string, Blob>();
  const createObjectURL = URL.createObjectURL.bind(URL);
  vi.spyOn(URL, 'createObjectURL').mockImplementation((blob) => {
    const url = createObjectURL(blob);
    if (blob instanceof Blob) files.set(url, blob);
    return url;
  });
  const saved: {name: string; blob: Blob | undefined}[] = [];
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
    this: HTMLAnchorElement,
  ) {
    saved.push({name: this.download, blob: files.get(this.href)});
  });
  const opened = vi.spyOn(window, 'open').mockReturnValue(null);

  const handle = ImageViewer.createHandle();
  render(
    <ImageViewer.Root handle={handle}>
      <ImageViewer.Popup>
        <ImageViewer.Picture />
        <ImageViewer.Actions>
          <ImageViewer.Download formats={['image', 'png', 'source']} />
        </ImageViewer.Actions>
      </ImageViewer.Popup>
    </ImageViewer.Root>,
  );
  await vi.waitUntil(() => {
    handle.open({pictures: [diagram], index: 0});
    return handle.isOpen;
  });
  const download = page.getByRole('button', {name: 'Download'});
  for (const file of ['diagram.svg', 'diagram.png', 'diagram.mmd']) {
    await userEvent.click(download);
    await userEvent.click(page.getByRole('menuitem', {name: file}));
  }
  await expect.poll(() => saved.length).toBe(3);

  expect(saved.map(({name, blob}) => [name, blob?.type])).toEqual([
    ['diagram.svg', 'image/svg+xml'],
    ['diagram.png', 'image/png'],
    ['diagram.mmd', 'text/plain'],
  ]);
  expect(await saved[0]?.blob?.text()).toBe(svg);
  const png = saved[1]?.blob;
  if (!png) throw new Error('No PNG.');
  const {width, height} = await createImageBitmap(png);
  expect({width, height}).toEqual({width: 1280, height: 480});
  expect(opened).not.toHaveBeenCalled();
  expect(violations).toEqual([]);
});
