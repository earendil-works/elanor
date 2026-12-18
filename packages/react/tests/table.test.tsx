import {createRef, type CSSProperties} from 'react';
import {beforeAll, expect, test} from 'vitest';
import {page} from 'vitest/browser';

import * as Table from '../src/table/index.ts';
import {render} from './render.tsx';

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

test('is one element that scrolls, with its ref, class, style, direction and explicit region name', async () => {
  const ref = createRef<HTMLDivElement>();
  const {container} = render(
    <Table.Container
      ref={ref}
      role="region"
      tabIndex={0}
      data-elanor="report"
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
  await expect.element(region).toHaveAttribute('data-elanor', 'report');
  await expect.element(region).toHaveAttribute('tabindex', '0');
  await expect.element(region).toHaveStyle({overflow: 'auto'});
  const viewport = region.element();
  viewport.scrollLeft = -50;
  expect(viewport.scrollLeft).toBe(-50);
});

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
