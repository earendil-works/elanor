import {renderToString} from 'react-dom/server';
import {expect, test} from 'vitest';

import * as Table from '../src/table/index.ts';
import {renderHtml} from './render.tsx';

/** The widths of the fade at the left and at the right, from the scroller's mask. */
function fades(scroller: HTMLElement) {
  const sizes = getComputedStyle(scroller).maskSize.split(', ');
  return {left: sizes[1]?.split(' ')[0], right: sizes[2]?.split(' ')[0]};
}

test.each([
  {dir: undefined, width: 300, scrolled: 0, widened: false, left: '0px', right: '32px'},
  {dir: undefined, width: 300, scrolled: 100, widened: false, left: '32px', right: '32px'},
  {dir: undefined, width: 300, scrolled: 200, widened: false, left: '32px', right: '0px'},
  {dir: undefined, width: 300, scrolled: 190, widened: false, left: '32px', right: '10px'},
  {dir: 'rtl', width: 300, scrolled: 0, widened: false, left: '32px', right: '0px'},
  {dir: 'rtl', width: 300, scrolled: -100, widened: false, left: '32px', right: '32px'},
  {dir: 'rtl', width: 300, scrolled: -200, widened: false, left: '0px', right: '32px'},
  {dir: undefined, width: 50, scrolled: 0, widened: false, left: '0px', right: '0px'},
  {dir: undefined, width: 101, scrolled: 0, widened: false, left: '0px', right: '1px'},
  // Scrolled partway or to the end, then wide enough for the table.
  {dir: undefined, width: 300, scrolled: 100, widened: true, left: '0px', right: '0px'},
  {dir: undefined, width: 300, scrolled: 200, widened: true, left: '0px', right: '0px'},
] as const)(
  'fades $left at the left and $right at the right, scrolled to $scrolled ($dir, $width px, widened $widened)',
  async ({dir, width, scrolled, widened, left, right}) => {
    const container = renderHtml(
      renderToString(
        <Table.Container dir={dir} fade style={{inlineSize: 100}}>
          <div style={{inlineSize: width, blockSize: 10}} />
        </Table.Container>,
      ),
    );
    const scroller = container.firstElementChild;
    if (!(scroller instanceof HTMLDivElement)) throw new Error('No table container.');
    expect(scroller.hasAttribute('tabindex')).toBe(false);
    expect(scroller.hasAttribute('role')).toBe(false);
    scroller.scrollLeft = scrolled;
    expect(scroller.scrollLeft).toBe(scrolled);
    if (widened) {
      await expect.poll(() => fades(scroller).left).toBe('32px');
      scroller.style.inlineSize = '400px';
    }
    await expect.poll(() => fades(scroller)).toEqual({left, right});
  },
);
