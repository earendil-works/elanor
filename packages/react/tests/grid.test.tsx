import {expect, test} from 'vitest';
import {page} from 'vitest/browser';

import * as Grid from '../src/grid/index.ts';
import type {GridColumns, GridResponsiveSpan, GridResponsiveStart} from '../src/index.ts';
import {render} from './render.tsx';

/** The first and last track, counted from 1, that `item` covers in `grid`'s columns. */
function tracksOf(grid: HTMLElement, item: HTMLElement): [number, number] {
  const style = getComputedStyle(grid);
  const widths = style.gridTemplateColumns.split(' ').map(Number.parseFloat);
  const gap = Number.parseFloat(style.columnGap);
  const box = item.getBoundingClientRect();
  let left = grid.getBoundingClientRect().left;
  let first = 0;
  let last = 0;
  for (const [index, width] of widths.entries()) {
    if (Math.abs(left - box.left) < 1) first = index + 1;
    if (Math.abs(left + width - box.right) < 1) last = index + 1;
    left += width + gap;
  }
  return [first, last];
}

test.each<{
  readonly case: string;
  readonly width: number;
  readonly columns?: GridColumns;
  readonly span: GridResponsiveSpan;
  readonly start?: GridResponsiveStart;
  readonly tracks: [number, number];
}>([
  {case: 'spans from its start', width: 600, span: 4, start: 3, tracks: [3, 6]},
  {case: 'moves back a start that would overflow', width: 600, span: 4, start: 11, tracks: [9, 12]},
  {case: 'ends on the last track', width: 600, span: 3, start: 'end', tracks: [10, 12]},
  {case: 'ignores the start of a full row', width: 600, span: 'full', start: 5, tracks: [1, 12]},
  {case: 'takes the base span', width: 600, span: {base: 'full', small: 6}, tracks: [1, 12]},
  {
    case: 'takes a wider breakpoint’s span',
    width: 800,
    span: {base: 'full', small: 6},
    tracks: [1, 6],
  },
  {
    case: 'keeps a start until the next key',
    width: 800,
    span: 4,
    start: {base: 3, medium: 7},
    tracks: [3, 6],
  },
  {
    case: 'takes a wider breakpoint’s start',
    width: 1100,
    span: 4,
    start: {base: 3, medium: 7},
    tracks: [7, 10],
  },
  {case: 'clamps a span to the tracks', width: 600, columns: 4, span: 6, tracks: [1, 4]},
  {
    case: 'moves back a start in fewer tracks',
    width: 600,
    columns: 4,
    span: 2,
    start: 4,
    tracks: [3, 4],
  },
])(
  'places an item that $case, $width px wide',
  async ({width, columns = 12, span, start = 'auto', tracks}) => {
    render(
      <Grid.Root aria-label="Grid" role="group" columns={columns} style={{inlineSize: width}}>
        <Grid.Item span={span} start={start}>
          Item
        </Grid.Item>
      </Grid.Root>,
    );
    const grid = page.getByRole('group', {name: 'Grid'});
    await expect.element(grid).toBeInTheDocument();
    const item = page.getByText('Item').element() as HTMLElement;
    expect(tracksOf(grid.element() as HTMLElement, item)).toEqual(tracks);
  },
);
