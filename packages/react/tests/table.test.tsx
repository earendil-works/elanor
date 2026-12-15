import {createRef, type CSSProperties} from 'react';
import {beforeAll, expect, test} from 'vitest';
import {page} from 'vitest/browser';

import * as Table from '../src/table/index.ts';
import {nextFrames, render} from './render.tsx';

const sentence = 'Rebuild the marketing pages on the new design system with updated copy';

/**
 * A typeface whose bold `0` is wider than its regular one on every system: one of Elanor's fonts,
 * Niphra Mono, with the bold face drawn 10% larger.
 */
const typeface = 'Measure Test';

beforeAll(async () => {
  const file = new URL('../../fonts/files/NiphraMono-latin.woff2', import.meta.url).href;
  const style = document.createElement('style');
  style.textContent = `
    @font-face { font-family: "${typeface}"; src: url(${file}); font-weight: 400; }
    @font-face { font-family: "${typeface}"; src: url(${file}); font-weight: 700; size-adjust: 110%; }
  `;
  document.head.append(style);
  await Promise.all(
    ['400', '700'].map((weight) => document.fonts.load(`${weight} 16px "${typeface}"`)),
  );
});

/** The table's text in that typeface, regular in the body and bold in the header. */
const inTypeface: CSSProperties & Record<'--semantic-typography-primary', string> = {
  '--semantic-typography-primary': `400 16px/1.5 "${typeface}"`,
};

/** A table in a container 80 pixels wide, far narrower than its columns' measures. */
async function renderNarrow() {
  const {container} = render(
    <div style={{inlineSize: 80, ...inTypeface}}>
      <Table.Container>
        <Table.Root aria-label="Projects">
          <Table.Head>
            <Table.Row>
              <Table.HeaderCell scope="col" measure="nowrap">
                Project name
              </Table.HeaderCell>
              <Table.HeaderCell scope="col" measure={16}>
                Description
              </Table.HeaderCell>
            </Table.Row>
          </Table.Head>
          <Table.Body>
            <Table.Row>
              <Table.Cell measure="nowrap">Website redesign</Table.Cell>
              <Table.Cell measure={16}>{sentence}</Table.Cell>
            </Table.Row>
          </Table.Body>
        </Table.Root>
      </Table.Container>
    </div>,
  );
  await expect.element(page.getByRole('cell', {name: 'Website redesign'})).toBeInTheDocument();
  const [name, description] = container.querySelectorAll('td');
  const header = container.querySelectorAll('th')[1];
  if (!name || !description || !header) throw new Error('No cells.');
  return {name, description, header};
}

/** The width of `count` characters (`ch`) of a cell's own text: the body text in a body cell. */
function characters(count: number, cell: HTMLElement): number {
  const ruler = document.createElement('span');
  ruler.style.cssText = `display: inline-block; inline-size: ${count}ch`;
  cell.append(ruler);
  const width = ruler.getBoundingClientRect().width;
  ruler.remove();
  return width;
}

/** How many lines a cell's text takes. */
function lines(cell: HTMLElement): number {
  const range = document.createRange();
  range.selectNodeContents(cell);
  return new Set([...range.getClientRects()].map((rect) => Math.round(rect.top))).size;
}

test('keeps a column with a numeric measure as wide as that many ch of body text, under a bold header', async () => {
  const {description, header} = await renderNarrow();
  // The header's own 16ch is wider, so only the body text's measure gives this width.
  expect(characters(16, header)).toBeGreaterThan(characters(16, description) + 1);
  const style = getComputedStyle(description);
  const content =
    description.getBoundingClientRect().width -
    Number.parseFloat(style.paddingInlineStart) -
    Number.parseFloat(style.paddingInlineEnd);
  expect(lines(description)).toBeGreaterThan(1);
  expect(content).toBeCloseTo(characters(16, description), 0);
});

test('keeps a nowrap column on one line', async () => {
  const {name} = await renderNarrow();
  expect(lines(name)).toBe(1);
});

test('is one element that scrolls, with its ref, class, style, direction and name, a region while the table overflows', async () => {
  const ref = createRef<HTMLDivElement>();
  const {container} = render(
    <Table.Container
      ref={ref}
      aria-label="Releases"
      className="mine"
      style={{inlineSize: 100}}
      dir="rtl"
    >
      <Table.Root aria-label="Releases">
        <Table.Body>
          <Table.Row>
            <Table.Cell measure="nowrap">2.4.0, released on March 12, 2025</Table.Cell>
          </Table.Row>
        </Table.Body>
      </Table.Root>
    </Table.Container>,
  );
  const region = page.getByRole('region', {name: 'Releases'});
  await expect.element(region).toBeInTheDocument();
  expect(container.firstElementChild).toBe(region.element());
  expect(ref.current).toBe(region.element());
  expect(ref.current?.className).toContain('mine');
  expect(ref.current?.getAttribute('dir')).toBe('rtl');
  expect(ref.current?.getBoundingClientRect().width).toBe(100);
  expect(ref.current?.firstElementChild?.tagName).toBe('TABLE');
});

test.each([
  {attribute: 'aria-label', before: 'Report A', after: undefined},
  {attribute: 'aria-labelledby', before: 'report-a', after: undefined},
  {attribute: 'aria-label', before: undefined, after: 'Report B'},
  {attribute: 'aria-labelledby', before: undefined, after: 'report-b'},
])(
  'updates $attribute from $before to $after while the table fits',
  async ({attribute, before, after}) => {
    const ref = createRef<HTMLDivElement>();
    const view = (width: number, name: string | undefined, text: string, role?: string) => (
      <Table.Container ref={ref} {...{[attribute]: name}} role={role} style={{width: 100}}>
        <div style={{width}}>{text}</div>
      </Table.Container>
    );
    const {rerender} = render(view(50, before, 'Draft'));
    // Measured: it fits, so it isn't a tab stop.
    await expect.poll(() => ref.current?.getAttribute('tabindex')).toBe('-1');
    rerender(view(50, after, 'Final'));
    await expect.element(page.getByText('Final')).toBeInTheDocument();
    expect(ref.current?.getAttribute('role')).toBeNull();
    expect(ref.current?.getAttribute(attribute)).toBeNull();
    rerender(view(300, after, 'Final'));
    await expect.poll(() => ref.current?.hasAttribute('data-has-overflow-x')).toBe(true);
    expect(ref.current?.getAttribute('role')).toBe(after ? 'region' : null);
    expect(ref.current?.getAttribute(attribute)).toBe(after ?? null);
    rerender(view(50, 'events', 'Final', 'log'));
    await expect.poll(() => ref.current?.hasAttribute('data-has-overflow-x')).toBe(false);
    expect(ref.current?.getAttribute('role')).toBe('log');
    expect(ref.current?.getAttribute(attribute)).toBe('events');
  },
);

test.each([
  {before: undefined, after: -1, width: 50, tabStop: '-1'},
  {before: -1, after: undefined, width: 400, tabStop: '0'},
  {before: undefined, after: undefined, width: 50, tabStop: '-1'},
])(
  'stays focused as its tabIndex changes from $before to $after and its content to $width pixels',
  async ({before, after, width, tabStop}) => {
    const ref = createRef<HTMLDivElement>();
    const view = (width: number, tabIndex?: number) => (
      <Table.Container ref={ref} tabIndex={tabIndex} style={{width: 100}}>
        <div style={{width, height: 10}} />
      </Table.Container>
    );
    const {rerender} = render(view(300, before));
    await expect.poll(() => ref.current?.hasAttribute('data-has-overflow-x')).toBe(true);
    ref.current?.focus();
    rerender(view(width, after));
    await expect.poll(() => ref.current?.hasAttribute('data-has-overflow-x')).toBe(width > 100);
    // The browser moves focus off an element that can't take it in its next rendering.
    await nextFrames();
    expect(document.activeElement).toBe(ref.current);
    expect(ref.current?.getAttribute('tabindex')).toBe(tabStop);
  },
);

test('keeps what a person typed in its cells when it renders again', async () => {
  const view = (
    <Table.Container>
      <Table.Root aria-label="Releases">
        <Table.Body>
          <Table.Row>
            <Table.Cell>
              <input aria-label="Note" />
            </Table.Cell>
          </Table.Row>
        </Table.Body>
      </Table.Root>
    </Table.Container>
  );
  const {rerender} = render(view);
  const note = page.getByRole('textbox', {name: 'Note'});
  await note.fill('Ships on Monday');
  rerender(view);
  await expect.element(note).toHaveValue('Ships on Monday');
});
