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
  ['a key', () => <KeyboardKey>H{capital}</KeyboardKey>, 23],
  [
    'a serif chip',
    () => (
      <Chip.Root variant="soft">
        <Chip.Label style={{fontFamily: 'Niphra Serif'}}>Hx{capital}</Chip.Label>
      </Chip.Root>
    ),
    24,
  ],
  [
    'a serif mention',
    () => <Mention style={{fontFamily: 'Niphra Serif'}}>Hx{capital}</Mention>,
    20,
  ],
  [
    'a serif key',
    () => <KeyboardKey style={{fontFamily: 'Niphra Serif'}}>H{capital}</KeyboardKey>,
    23,
  ],
])('%s keeps its height and centres its capitals', async (_, element, height) => {
  const {container} = render(<Text>Text {element()} text</Text>);
  await expect.poll(() => container.querySelector('[data-capital]')).toBeTruthy();
  await document.fonts.ready;
  const {above, below, height: actual} = room(container.querySelector<HTMLElement>('p > *')!);
  expect(actual).toBeCloseTo(height, 0);
  expect(Math.abs(above - below)).toBeLessThan(0.5);
});

/** Where the text paints, independent of how the browser encodes the PNG. */
async function ink(element: HTMLElement) {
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
  const rows = new Set<number>();
  const columns = new Set<number>();
  for (let i = 0; i < data.length; i += 4) {
    // Black on white: ignore near-white antialiasing at the edge of a mark (less than 10% ink).
    if ((data[i] ?? 255) / 255 >= 0.9) continue;
    rows.add(Math.floor(i / 4 / canvas.width));
    columns.add((i / 4) % canvas.width);
  }
  return {rows, columns};
}

/** Keep the backgrounds and edges out of the picture, with room for ink outside the line. */
async function renderLabel(kind: 'mention' | 'chip', name: string, fontFamily?: string) {
  const plain = {color: 'black', background: 'transparent', boxShadow: 'none'};
  const {container} = render(
    <Text style={{inlineSize: '9rem', paddingBlock: '1em', background: 'white'}}>
      {kind === 'mention' ? (
        <Mention style={{...plain, fontFamily}}>{name}</Mention>
      ) : (
        <Chip.Root density="compact" style={plain}>
          <Chip.Label style={{fontFamily}}>{name}</Chip.Label>
        </Chip.Root>
      )}
    </Text>,
  );
  const label = page.getByText(name, {exact: true});
  await expect.element(label).toBeVisible();
  await document.fonts.ready;
  return {container, label: label.element()};
}

test.each([
  {kind: 'mention', name: '@Hạnh', font: 'Niphra Serif'},
  {kind: 'mention', name: '@दिलीप', font: 'Niphra Sans'},
  {kind: 'mention', name: '@Ắn', font: 'Niphra Serif'},
  {kind: 'mention', name: '@عَلِيّ', font: 'Niphra Sans'},
  {kind: 'chip', name: 'علي.pdf', font: 'Niphra Serif'},
  {kind: 'chip', name: 'Ắn.txt', font: 'Niphra Sans'},
] as const)('a $kind shows all the marks in $name', async ({kind, name, font}) => {
  const {container, label} = await renderLabel(kind, name, font);
  // Removing the clip for long names must reveal no more ink above or below the line.
  const {rows} = await ink(container);
  label.style.overflow = 'visible';
  expect(rows.size).toBeGreaterThan(0);
  expect(rows).toEqual((await ink(container)).rows);
});

test.each(['mention', 'chip'] as const)('a %s cuts a long name with an ellipsis', async (kind) => {
  const {container, label} = await renderLabel(kind, '@maximilian-alexander-blazek');
  // A hard cut paints a different ending. With no clipping at all, this change does nothing.
  const {columns} = await ink(container);
  label.style.textOverflow = 'clip';
  expect(columns).not.toEqual((await ink(container)).columns);
});
