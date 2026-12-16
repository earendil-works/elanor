import type {ReactNode} from 'react';
import {expect, test} from 'vitest';

import * as Chip from '../src/chip/index.ts';
import {KeyboardKey} from '../src/keyboard-shortcut/keyboard-shortcut.tsx';
import {Mention} from '../src/mention/mention.tsx';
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
  const {container} = render(<p>Text {element()} text</p>);
  await expect.poll(() => container.querySelector('[data-capital]')).toBeTruthy();
  const {above, below, height: actual} = room(container.querySelector<HTMLElement>('p > *')!);
  expect(actual).toBeCloseTo(height, 0);
  expect(Math.abs(above - below)).toBeLessThan(0.5);
});
