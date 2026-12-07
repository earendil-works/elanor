// @vitest-environment happy-dom
// What a reader does with a text, and what MarkdownRoot warns about in development.
import type {ImageViewerHandle} from '@earendil-works/elanor-react';
import {act} from 'react';
import {afterEach, expect, test, vi} from 'vitest';

import {Markdown, type MarkdownTasks} from '../../src/react/index.ts';
import {mount} from './client.tsx';
import {plainComponents} from './support.tsx';

afterEach(() => {
  vi.restoreAllMocks();
});

const checkboxes = (container: HTMLElement) =>
  [...container.querySelectorAll('[role="checkbox"]')].map((box) =>
    box.getAttribute('aria-checked'),
  );

const click = (element: Element | null | undefined) =>
  act(async () => {
    element?.dispatchEvent(new MouseEvent('click', {bubbles: true}));
  });

test('a reader ticks a task item; the text stays as written', async () => {
  const text = '- [ ] one\n- [x] two';
  const mounted = await mount(<Markdown text={text} />);
  expect(checkboxes(mounted.container)).toEqual(['false', 'true']);
  await click(mounted.container.querySelector('[role="checkbox"]'));
  expect(checkboxes(mounted.container)).toEqual(['true', 'true']);
  // Settled blocks of a text that grows keep the tick.
  await mounted.render(<Markdown text={`${text}\n\nMore.`} />);
  expect(checkboxes(mounted.container)).toEqual(['true', 'true']);
  await mounted.unmount();
});

test('with `tasks`, a tick goes to its owner', async () => {
  const onChange = vi.fn<MarkdownTasks['onChange']>();
  const tasks: MarkdownTasks = {ticked: new Map(), onChange};
  const mounted = await mount(<Markdown text={'- [ ] one\n- [x] two'} tasks={tasks} />);
  await click(mounted.container.querySelectorAll('[role="checkbox"]')[1]);
  expect(onChange).toHaveBeenCalledWith(1, false);
  // The owner hasn't changed the ticks, so the item shows as written.
  expect(checkboxes(mounted.container)).toEqual(['false', 'true']);
  await mounted.unmount();
});

test('a press on a picture opens the viewer with the text’s pictures', async () => {
  const open = vi.fn<ImageViewerHandle['open']>();
  const viewer: ImageViewerHandle = {open, close: () => {}, isOpen: false};
  const mounted = await mount(
    <Markdown
      text={
        '![a](https://e.com/a.png)\n\nText.\n\n![b](https://e.com/b.png) ![c](https://e.com/c.png)'
      }
      viewer={viewer}
    />,
  );
  const buttons = mounted.container.querySelectorAll('button[data-image-grid-item]');
  await click(buttons[1]);
  expect(open).toHaveBeenCalledWith(
    {
      pictures: ['a', 'b', 'c'].map((name) => ({
        src: `https://e.com/${name}.png`,
        alt: name,
        width: 1,
        height: 1,
      })),
      index: 1,
    },
    buttons[1],
  );
  await mounted.unmount();
});

test('a new `components` object each render is warned about', async () => {
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  const mounted = await mount(<Markdown text="a" components={{...plainComponents}} />);
  await mounted.render(<Markdown text="a" components={plainComponents} />);
  await mounted.render(<Markdown text="b" components={plainComponents} />);
  expect(warn).toHaveBeenCalledTimes(1);
  expect(warn.mock.calls[0]?.[0]).toMatch(/`components` changed/);
  await mounted.unmount();
});

test('a new `tasks` object without a new tick is warned about, one with a new tick isn’t', async () => {
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  const onChange = () => {};
  const ticked = new Map<number, boolean>();
  const mounted = await mount(<Markdown text="- [ ] a" tasks={{ticked, onChange}} />);
  await mounted.render(
    <Markdown text="- [ ] a" tasks={{ticked: new Map([[0, true]]), onChange}} />,
  );
  expect(warn).not.toHaveBeenCalled();
  await mounted.render(<Markdown text="- [ ] a" tasks={{ticked, onChange}} />);
  await mounted.render(<Markdown text="- [ ] a" tasks={{ticked, onChange}} />);
  expect(warn).toHaveBeenCalledTimes(1);
  expect(warn.mock.calls[0]?.[0]).toMatch(/`tasks` changed/);
  await mounted.unmount();
});

test('a text without a viewer opens its own', async () => {
  const mounted = await mount(<Markdown text="![a](https://e.com/a.png)" />);
  await click(mounted.container.querySelector('button[data-image-grid-item]'));
  expect(document.querySelector('[role="dialog"]')?.getAttribute('aria-label')).toBe('a');
  await mounted.unmount();
});

test('a copied formula gives its TeX with its delimiters', async () => {
  const mounted = await mount(<Markdown text={'Area $\\pi r^2$ here.'} />);
  const inFormula = mounted.container.querySelector('[data-tex] code')?.firstChild;
  const after = mounted.container.querySelector('p')?.lastChild;
  if (!inFormula || !after) throw new Error('The text rendered no formula.');
  // From inside the formula: the whole formula is copied.
  const range = document.createRange();
  range.setStart(inFormula, 2);
  range.setEnd(after, 5);
  getSelection()?.removeAllRanges();
  getSelection()?.addRange(range);
  const clipboardData = new DataTransfer();
  const event = new ClipboardEvent('copy', {bubbles: true, cancelable: true, clipboardData});
  inFormula.dispatchEvent(event);
  expect(clipboardData.getData('text/plain')).toBe('$\\pi r^2$ here');
  expect(event.defaultPrevented).toBe(true);
  await mounted.unmount();
});
