import {createRef} from 'react';
import type {HydrationOptions} from 'react-dom/client';
import {renderToString} from 'react-dom/server';
import {describe, expect, onTestFinished, test, vi} from 'vitest';

import {CodeSnippet} from '../src/code-snippet/code-snippet.tsx';
import {HighlightedCode} from '../src/code-snippet/highlighted-code.tsx';
import {createScroller} from '../src/scroller/scroller.behavior.ts';
import {enhance} from '../src/utils/enhance.ts';
import {hydrate, render, renderHtml} from './render.tsx';

const line = 'pnpm add @earendil-works/elanor-react @earendil-works/elanor-code-themes shiki';

/** Block elements that can't go inside `pre`, whose content is phrasing content. */
const blocks = 'div, p, ul, ol, table, section, pre';

/** The snippet, its code, the scroller that holds the code, and the actions beside it. */
function parts(container: Element) {
  const snippet = container.querySelector<HTMLElement>('[data-code-snippet]');
  const code = snippet?.querySelector('pre > code');
  const scrollArea = [...(snippet?.children ?? [])].find((child) => child.contains(code ?? null));
  if (!snippet || !code || !scrollArea) throw new Error('No code snippet.');
  const actions = [...snippet.children].filter((child) => child !== scrollArea);
  return {snippet, code, scrollArea, actions};
}

describe('CodeSnippet', () => {
  test.each([
    {fade: undefined, fades: 0},
    {fade: false, fades: 0},
    {fade: true, fades: 1},
  ])(
    'renders valid markup on the server: the code in pre, in a scroller, actions beside it (fade $fade)',
    ({fade, fades}) => {
      const container = renderHtml(
        renderToString(
          <CodeSnippet id="install" fade={fade} actions={<button type="button">Copy</button>}>
            {line}
          </CodeSnippet>,
        ),
      );
      const {snippet, code, scrollArea, actions} = parts(container);
      expect(snippet.tagName).toBe('DIV');
      expect(snippet.id).toBe('install');
      expect(code.textContent).toBe(line);
      expect(snippet.querySelector('pre')?.querySelector(blocks)).toBeNull();
      expect(scrollArea.getAttribute('data-elanor')).toBe('scroller');
      expect(scrollArea.getAttribute('dir')).toBe('ltr');
      expect(actions.map((action) => action.textContent)).toEqual(['Copy']);
      expect(container.querySelectorAll('[data-fade]')).toHaveLength(fades);
      expect(container.querySelector('[fade]')).toBeNull();
    },
  );

  test.each([
    {lines: 30, wrap: false, shown: 30, overflow: {x: true, y: true}, tabIndex: '0'},
    {lines: 1, wrap: false, shown: 1, overflow: {x: true, y: false}, tabIndex: '0'},
    // Your CSS that wraps the code, such as `white-space: pre-wrap`, wraps it in the scroller.
    {lines: 1, wrap: true, shown: 3, overflow: {x: false, y: false}, tabIndex: '-1'},
  ])(
    'scrolls a static snippet capped at 10rem as its $lines lines need, wrapped ($wrap) on $shown lines, and createScroller makes it a tab stop while it overflows',
    async ({lines, wrap, shown, overflow, tabIndex}) => {
      if (wrap) {
        const style = document.head.appendChild(document.createElement('style'));
        style.textContent = '[data-code-snippet] code { white-space: pre-wrap; }';
        onTestFinished(() => style.remove());
      }
      const container = renderHtml(
        renderToString(
          <div style={{inlineSize: 300}}>
            <CodeSnippet style={{maxBlockSize: '10rem'}}>
              {Array.from({length: lines}, () => line).join('\n')}
            </CodeSnippet>
          </div>,
        ),
      );
      const {scrollArea, code} = parts(container);
      const range = document.createRange();
      range.selectNodeContents(code);
      const tops = new Set([...range.getClientRects()].map((rect) => Math.round(rect.top)));
      expect(tops.size).toBe(shown);
      // Natively, before any behavior.
      expect(scrollArea.scrollWidth > scrollArea.clientWidth).toBe(overflow.x);
      expect(scrollArea.scrollHeight > scrollArea.clientHeight).toBe(overflow.y);
      expect(scrollArea.hasAttribute('tabindex')).toBe(false);
      for (const behavior of enhance({scroller: createScroller}, container)) {
        onTestFinished(behavior.destroy);
      }
      await expect
        .poll(() => ({
          x: scrollArea.hasAttribute('data-has-overflow-x'),
          y: scrollArea.hasAttribute('data-has-overflow-y'),
          tabIndex: scrollArea.getAttribute('tabindex'),
        }))
        .toEqual({...overflow, tabIndex});
    },
  );

  test('hydrates a server-rendered snippet in place: the same elements, where they were', async () => {
    const onRecoverableError = vi.fn<NonNullable<HydrationOptions['onRecoverableError']>>();
    const {container} = hydrate(
      <div style={{inlineSize: 300}}>
        <CodeSnippet fade>{line.repeat(3)}</CodeSnippet>
      </div>,
      {onRecoverableError},
    );
    // The server's markup: React hydrates it in a later task.
    const {scrollArea, code} = parts(container);
    expect(scrollArea.hasAttribute('tabindex')).toBe(false);
    const box = code.getBoundingClientRect().toJSON();
    await expect.poll(() => scrollArea.getAttribute('tabindex')).toBe('0');
    expect(parts(container).scrollArea).toBe(scrollArea);
    expect(parts(container).code).toBe(code);
    expect(code.getBoundingClientRect().toJSON()).toEqual(box);
    expect(onRecoverableError).not.toHaveBeenCalled();
  });

  test('renders in the browser, with highlighted lines and its ref', async () => {
    const ref = createRef<HTMLDivElement>();
    const {container} = render(
      <CodeSnippet ref={ref}>
        <HighlightedCode lines={[[{content: 'const', color: 'red'}, {content: ' a = 1;'}]]} />
      </CodeSnippet>,
    );
    await expect.poll(() => container.querySelector('[data-code-snippet]')).not.toBeNull();
    const {snippet, code, scrollArea, actions} = parts(container);
    expect(ref.current).toBe(snippet);
    expect(scrollArea.getAttribute('data-elanor')).toBe('scroller');
    expect(scrollArea.getAttribute('dir')).toBe('ltr');
    expect(code.textContent).toBe('const a = 1;');
    expect(snippet.querySelector('pre')?.querySelector(blocks)).toBeNull();
    expect(actions).toEqual([]);
  });
});
