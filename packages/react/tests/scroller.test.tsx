// What `CodeSnippet` and `Table.Container` scroll in. The file runs in WebKit too for the tab-stop
// rows: WebKit's scrollers aren't keyboard-focusable on their own, so the binding makes them so.
import type {ReactNode} from 'react';
import {renderToString} from 'react-dom/server';
import {expect, onTestFinished, test} from 'vitest';
import {page, userEvent} from 'vitest/browser';

import {CodeSnippet} from '../src/code-snippet/code-snippet.tsx';
import {createScroller} from '../src/scroller/scroller.behavior.ts';
import * as Table from '../src/table/index.ts';
import {enhance} from '../src/utils/enhance.ts';
import {nextFrames, render, renderHtml} from './render.tsx';

/** One line of text `width` pixels wide. */
const line = (width: number) => (
  <span style={{display: 'inline-block', inlineSize: width, blockSize: 10}} />
);

const components = {
  table: (width: number, dir?: 'rtl') => (
    <Table.Container aria-label="Releases" dir={dir} fade style={{inlineSize: 100}}>
      <div style={{inlineSize: width, blockSize: 10}} />
    </Table.Container>
  ),
  snippet: (width: number) => (
    <div style={{inlineSize: 200}}>
      <CodeSnippet fade>{line(width)}</CodeSnippet>
    </div>
  ),
};

/** The element that scrolls in `container`, once React has rendered it. */
async function scrollerIn(container: HTMLElement): Promise<HTMLElement> {
  const find = () => container.querySelector<HTMLElement>('[data-elanor~="scroller"]');
  await expect.poll(find).not.toBeNull();
  const scroller = find();
  if (!scroller) throw new Error('No scroller.');
  return scroller;
}

/** Renders `node` between two buttons. */
function renderBetween(node: ReactNode) {
  return render(
    <>
      <button type="button">Before</button>
      {node}
      <button type="button">After</button>
    </>,
  );
}

test.each([
  {component: 'table', width: 300, overflows: true},
  {component: 'table', width: 50, overflows: false},
  {component: 'snippet', width: 600, overflows: true},
  {component: 'snippet', width: 50, overflows: false},
] as const)(
  'is a tab stop, and named a region, only while its content overflows ($component, $width px)',
  async ({component, width, overflows}) => {
    const {container} = renderBetween(components[component](width));
    const scroller = await scrollerIn(container);
    /** Where Tab from the first button goes, and whether the region is there. */
    const state = async () => {
      page.getByRole('button', {name: 'Before'}).element().focus();
      await userEvent.tab();
      return {
        tab: document.activeElement === scroller ? 'scroller' : document.activeElement?.textContent,
        region: page.getByRole('region', {name: 'Releases'}).query() !== null,
      };
    };
    const states = [
      {tab: 'After', region: false},
      {tab: 'scroller', region: component === 'table'},
    ];
    await expect.poll(state).toEqual(states[Number(overflows)]);
    if (component !== 'table') return;
    // Resized to the other state and back, it takes the state again, with the same name.
    scroller.style.inlineSize = overflows ? '400px' : '20px';
    await expect.poll(state).toEqual(states[Number(!overflows)]);
    scroller.style.inlineSize = '100px';
    await expect.poll(state).toEqual(states[Number(overflows)]);
  },
);

test('counts content that grows in a scroller of a fixed size', async () => {
  const {container, rerender} = render(components.table(50));
  const scroller = await scrollerIn(container);
  await expect.poll(() => scroller.getAttribute('tabindex')).toBe('-1');
  rerender(components.table(300));
  await expect.poll(() => scroller.getAttribute('tabindex')).toBe('0');
  expect(scroller.getAttribute('role')).toBe('region');
});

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
  // Scrolled to the end, then wide enough for the table.
  {dir: undefined, width: 300, scrolled: 200, widened: true, left: '0px', right: '0px'},
] as const)(
  'fades $left at the left and $right at the right, scrolled to $scrolled ($dir, $width px, widened $widened)',
  async ({dir, width, scrolled, widened, left, right}) => {
    const {container} = render(components.table(width, dir));
    const scroller = await scrollerIn(container);
    await expect.poll(() => scroller.getAttribute('tabindex')).toBe(width > 100 ? '0' : '-1');
    scroller.scrollLeft = scrolled;
    expect(scroller.scrollLeft).toBe(scrolled);
    if (widened) {
      scroller.style.inlineSize = '400px';
      await expect.poll(() => scroller.getAttribute('tabindex')).toBe('-1');
    }
    // The scroll timeline takes the new position in the next frame.
    await nextFrames();
    expect(fades(scroller)).toEqual({left, right});
  },
);

test.each([{role: 'group', label: 'Final', tabIndex: '-1'}])(
  'binds static markup again with the attributes it has then: $role, $label, $tabIndex',
  async ({role, label, tabIndex}) => {
    const container = renderHtml(renderToString(components.table(300)));
    const scroller = await scrollerIn(container);
    const attributes = () =>
      ['role', 'aria-label', 'tabindex'].map((name) => scroller.getAttribute(name));
    for (const behavior of enhance({scroller: createScroller}, container)) behavior.destroy();
    scroller.setAttribute('role', role);
    scroller.setAttribute('aria-label', label);
    scroller.setAttribute('tabindex', tabIndex);
    for (const behavior of enhance({scroller: createScroller}, container)) {
      onTestFinished(behavior.destroy);
    }
    await expect.poll(() => scroller.hasAttribute('data-has-overflow-x')).toBe(true);
    expect(attributes()).toEqual([role, label, tabIndex]);
  },
);

test.each([
  // Elanor's own: an 8px `::-webkit-scrollbar`, which any standard scrollbar style turns off.
  {component: 'table', rule: null, width: 'auto', color: 'auto'},
  {
    component: 'table',
    rule: '* { scrollbar-width: thin; scrollbar-color: red transparent; }',
    width: 'thin',
    color: 'rgb(255, 0, 0) rgba(0, 0, 0, 0)',
  },
  {
    component: 'snippet',
    rule: '* { scrollbar-width: thin; scrollbar-color: red transparent; }',
    width: 'thin',
    color: 'rgb(255, 0, 0) rgba(0, 0, 0, 0)',
  },
  // A page's color, which inherits, isn't aimed at the scroller: Elanor's own stays.
  {
    component: 'snippet',
    rule: 'html { scrollbar-color: red transparent; }',
    width: 'auto',
    color: 'auto',
  },
] as const)(
  'takes your unlayered scrollbar style over its own, with one scrollbar ($component, $rule)',
  async ({component, rule, width, color}) => {
    if (rule) {
      const style = document.head.appendChild(document.createElement('style'));
      style.textContent = rule;
      onTestFinished(() => style.remove());
    }
    const {container} = render(components[component](600));
    const scroller = await scrollerIn(container);
    expect(getComputedStyle(scroller).scrollbarWidth).toBe(width);
    expect(getComputedStyle(scroller).scrollbarColor).toBe(color);
    const scrolling = [...container.querySelectorAll('*')].filter(
      (element) =>
        element.scrollWidth > element.clientWidth &&
        getComputedStyle(element).overflowX !== 'visible',
    );
    expect(scrolling).toEqual([scroller]);
    expect(container.querySelector('[data-orientation]')).toBeNull();
  },
);
