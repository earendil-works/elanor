import type {ReactNode} from 'react';
import {expect, test} from 'vitest';
import {page} from 'vitest/browser';

import '../../fonts/niphra-mono.css';
import '../../fonts/niphra-sans.css';
import '../../fonts/niphra-serif.css';

import * as Chip from '../src/chip/index.ts';
import {KeyboardKey} from '../src/keyboard-shortcut/keyboard-shortcut.tsx';
import {Mention} from '../src/mention/mention.tsx';
import {Text} from '../src/text/text.tsx';
import {render} from './render.tsx';

/** Marks the baseline, an empty inline block on it, and is as tall as the font's capitals. */
const capital = (
  <span data-capital style={{display: 'inline-block', inlineSize: 0, blockSize: '1cap'}} />
);

/** The room above the capitals and below the baseline inside an element's padding box, in pixels. */
function room(box: HTMLElement) {
  const mark = box.querySelector<HTMLElement>('[data-capital]')!.getBoundingClientRect();
  const style = getComputedStyle(box);
  const rect = box.getBoundingClientRect();
  return {
    above: mark.top - (rect.top + parseFloat(style.borderTopWidth)),
    below: rect.bottom - parseFloat(style.borderBottomWidth) - mark.bottom,
    height: rect.height,
  };
}

test.each<[string, () => ReactNode, number]>([
  [
    'a chip',
    () => (
      <Chip.Root variant="soft">
        <Chip.Label>Hx{capital}</Chip.Label>
      </Chip.Root>
    ),
    24,
  ],
  [
    'a compact chip',
    () => (
      <Chip.Root variant="soft" density="compact">
        <Chip.Label>Hx{capital}</Chip.Label>
      </Chip.Root>
    ),
    20,
  ],
  ['a mention', () => <Mention>Hx{capital}</Mention>, 20],
  ['a key', () => <KeyboardKey>H{capital}</KeyboardKey>, 19],
])('%s keeps its height and centres its capitals', async (_, element, height) => {
  const {container} = render(<Text>Text {element()} text</Text>);
  await expect.poll(() => container.querySelector('[data-capital]')).toBeTruthy();
  await document.fonts.ready;
  const {above, below, height: actual} = room(container.querySelector<HTMLElement>('p > *')!);
  expect(actual).toBeCloseTo(height, 0);
  expect(Math.abs(above - below)).toBeLessThan(0.5);
});

/** Rows containing ink, independent of how the browser encodes the PNG. */
async function inkRows(element: HTMLElement) {
  const image = new Image();
  image.src = `data:image/png;base64,${await page.screenshot({element, save: false})}`;
  await image.decode();
  const canvas = document.createElement('canvas');
  canvas.width = image.naturalWidth;
  canvas.height = image.naturalHeight;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('No canvas.');
  context.drawImage(image, 0, 0);
  const {data} = context.getImageData(0, 0, canvas.width, canvas.height);
  const stride = canvas.width * 4;
  const rows: number[] = [];
  for (let y = 0; y < canvas.height; y++) {
    // Ignore near-white antialiasing at the edge of a mark (less than 10% ink).
    const pixels = data.subarray(y * stride, (y + 1) * stride);
    if (pixels.some((value) => value / 255 < 0.9)) rows.push(y);
  }
  return rows;
}

test.each([
  {name: '@Hạnh', font: 'Niphra Serif'},
  {name: '@दिलीप', font: 'Niphra Sans'},
  {name: '@Ắn', font: 'Niphra Serif'},
  {name: '@عَلِيّ', font: 'Niphra Sans'},
])('a mention shows all the marks in $name', async ({name, font}) => {
  const {container} = render(
    <Text style={{fontFamily: font, paddingBlock: '1em', background: 'white'}}>
      <Mention style={{color: 'black', background: 'transparent'}}>{name}</Mention>
    </Text>,
  );
  const label = page.getByText(name, {exact: true});
  await expect.element(label).toBeVisible();
  await document.fonts.ready;

  // Compare the same line on this device. Removing the clip for long names must reveal no more ink.
  const painted = await inkRows(container);
  label.element().style.overflow = 'visible';
  expect(painted.length).toBeGreaterThan(0);
  expect(painted).toEqual(await inkRows(container));
});
