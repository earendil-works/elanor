import {createRef} from 'react';
import {renderToString} from 'react-dom/server';
import {describe, expect, test} from 'vitest';

import {CodeSnippet} from '../src/code-snippet/code-snippet.tsx';
import {HighlightedCode} from '../src/code-snippet/highlighted-code.tsx';
import {CopyButton} from '../src/copy-button/copy-button.tsx';
import {createScrollArea} from '../src/scroll-area/scroll-area.behavior.ts';
import {render, renderHtml} from './render.tsx';

const line = 'pnpm add @earendil-works/elanor-react @earendil-works/elanor-code-themes shiki';

/** Block elements that can't go inside `pre`, whose content is phrasing content. */
const blocks = 'div, p, ul, ol, table, section, pre';

/** The snippet, its code, the scroll area that holds the code, and the actions beside it. */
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
    'renders valid markup on the server: the code in pre, in a static scroll area, actions beside it (fade $fade)',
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
      expect(scrollArea.getAttribute('data-elanor')).toBe('scroll-area');
      expect(scrollArea.getAttribute('dir')).toBe('ltr');
      expect(actions.map((action) => action.textContent)).toEqual(['Copy']);
      expect(container.querySelectorAll('[data-fade]')).toHaveLength(fades);
      expect(container.querySelector('[fade]')).toBeNull();
    },
  );

  test.each(['ltr', 'rtl'] as const)(
    'keeps the code clear of Copy and its fade at the action edge (%s)',
    async (dir) => {
      const container = renderHtml(
        renderToString(
          <CodeSnippet dir={dir} style={{inlineSize: 300}} actions={<CopyButton value={line} />}>
            {line}
          </CodeSnippet>,
        ),
      );
      const {snippet, scrollArea, code} = parts(container);
      const viewport = scrollArea.firstElementChild;
      if (!viewport) throw new Error('No viewport.');
      // Code always scrolls left to right. In RTL the action covers the start of the line.
      if (dir === 'ltr') viewport.scrollLeft = viewport.scrollWidth;
      const range = document.createRange();
      range.selectNodeContents(code);
      await expect
        .poll(() => {
          const box = snippet.getBoundingClientRect();
          const text = range.getBoundingClientRect();
          return Math.round(dir === 'ltr' ? box.right - text.right : text.left - box.left);
        })
        .toBe(56);
    },
  );

  test.each([
    {lines: 30, vertical: true, corner: true},
    {lines: 1, vertical: false, corner: false},
  ])(
    'scrolls a snippet capped at 10rem sideways, and down too when its $lines lines are taller',
    async ({lines, vertical, corner}) => {
      const container = renderHtml(
        renderToString(
          <div style={{inlineSize: 300}}>
            <CodeSnippet style={{maxBlockSize: '10rem'}}>
              {Array.from({length: lines}, () => line).join('\n')}
            </CodeSnippet>
          </div>,
        ),
      );
      const scrollArea = container.querySelector<HTMLElement>('[data-elanor="scroll-area"]');
      if (!scrollArea) throw new Error('No scroll area.');
      createScrollArea(scrollArea);
      const shown = (selector: string) => {
        const part = scrollArea.querySelector<HTMLElement>(`:scope > ${selector}`);
        return part !== null && getComputedStyle(part).display !== 'none';
      };
      await expect
        .poll(() => ({
          horizontal: shown('[data-orientation="horizontal"]'),
          vertical: shown('[data-orientation="vertical"]'),
          corner: shown('[data-elanor-scroll-area-corner]'),
        }))
        .toEqual({horizontal: true, vertical, corner});
    },
  );

  test('renders the React scroll area in the browser, with highlighted lines and its ref', async () => {
    const ref = createRef<HTMLDivElement>();
    const {container} = render(
      <CodeSnippet ref={ref}>
        <HighlightedCode lines={[[{content: 'const', color: 'red'}, {content: ' a = 1;'}]]} />
      </CodeSnippet>,
    );
    await expect.poll(() => container.querySelector('[data-code-snippet]')).not.toBeNull();
    const {snippet, code, scrollArea, actions} = parts(container);
    expect(ref.current).toBe(snippet);
    expect(scrollArea.hasAttribute('data-elanor')).toBe(false);
    expect(scrollArea.getAttribute('dir')).toBe('ltr');
    expect(code.textContent).toBe('const a = 1;');
    expect(snippet.querySelector('pre')?.querySelector(blocks)).toBeNull();
    expect(actions).toEqual([]);
  });
});
