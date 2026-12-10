import {createRef} from 'react';
import {renderToString} from 'react-dom/server';
import {describe, expect, test} from 'vitest';
import {page} from 'vitest/browser';

import {CodeSnippet} from '../src/code-snippet/code-snippet.tsx';
import {HighlightedCode} from '../src/code-snippet/highlighted-code.tsx';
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
      expect(snippet.textContent).toBe(`${line}Copy`);
      expect(snippet.querySelector('pre')?.querySelector(blocks)).toBeNull();
      expect(scrollArea.getAttribute('data-elanor')).toBe('scroll-area');
      expect(scrollArea.getAttribute('dir')).toBe('ltr');
      expect(actions.map((action) => action.textContent)).toEqual(['Copy']);
      expect(container.querySelectorAll('[data-fade]')).toHaveLength(fades);
      expect(container.querySelector('[fade]')).toBeNull();
    },
  );

  test.each([
    {lines: 30, languageName: undefined, vertical: true, corner: true},
    {lines: 1, languageName: undefined, vertical: false, corner: false},
    {lines: 30, languageName: 'TypeScript', vertical: true, corner: true},
  ])(
    'scrolls a snippet capped at 10rem sideways, and down too when its $lines lines are taller (language name "$languageName")',
    async ({lines, languageName, vertical, corner}) => {
      const container = renderHtml(
        renderToString(
          <div style={{inlineSize: 300}}>
            <CodeSnippet languageName={languageName} style={{maxBlockSize: '10rem'}}>
              {Array.from({length: lines}, () => line).join('\n')}
            </CodeSnippet>
          </div>,
        ),
      );
      const {snippet} = parts(container);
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
      // The code takes only the room inside the cap, and the header stays put while it scrolls.
      expect(scrollArea.getBoundingClientRect().bottom).toBeLessThanOrEqual(
        snippet.getBoundingClientRect().bottom,
      );
      const outside = [...snippet.children].filter((child) => child !== scrollArea);
      const places = () => outside.map((child) => child.getBoundingClientRect().toJSON());
      const before = places();
      const viewport = [...scrollArea.querySelectorAll<HTMLElement>('*')].find(
        (node) =>
          node.scrollWidth > node.clientWidth && getComputedStyle(node).overflowX !== 'visible',
      );
      viewport?.scrollTo({left: 100, top: 100});
      expect(viewport?.scrollLeft).toBe(100);
      expect(places()).toEqual(before);
    },
  );

  test.each([
    {languageName: '', text: `${line}Copy`},
    {languageName: 'TypeScript', text: `TypeScriptCopy${line}`},
    {languageName: 'Unknown', text: `UnknownCopy${line}`},
  ])(
    'shows the language name "$languageName" as text before the code, with the actions after it, on the server',
    ({languageName, text}) => {
      const container = renderHtml(
        renderToString(
          <CodeSnippet languageName={languageName} actions={<button type="button">Copy</button>}>
            {line}
          </CodeSnippet>,
        ),
      );
      const {snippet, code} = parts(container);
      expect(snippet.textContent).toBe(text);
      expect(code.textContent).toBe(line);
    },
  );

  test.each([{dir: 'ltr'}, {dir: 'rtl'}])(
    'puts the language name at the inline start of a header above the code, and the actions at its end ($dir)',
    async ({dir}) => {
      const {container} = render(
        <div dir={dir} style={{inlineSize: 400}}>
          <CodeSnippet languageName="TypeScript" actions={<button type="button">Copy</button>}>
            {line}
          </CodeSnippet>
        </div>,
      );
      const label = page.getByText('TypeScript', {exact: true});
      await expect.element(label).toBeInTheDocument();
      const {snippet, code} = parts(container);
      const box = snippet.getBoundingClientRect();
      const labelBox = label.element().getBoundingClientRect();
      const buttonBox = page.getByRole('button', {name: 'Copy'}).element().getBoundingClientRect();
      const codeBox = code.getBoundingClientRect();
      expect(labelBox.bottom).toBeLessThanOrEqual(codeBox.top);
      expect(buttonBox.bottom).toBeLessThanOrEqual(codeBox.top);
      if (dir === 'ltr') {
        expect(labelBox.left - box.left).toBeLessThan(box.right - labelBox.right);
        expect(box.right - buttonBox.right).toBeLessThan(buttonBox.left - box.left);
      } else {
        expect(box.right - labelBox.right).toBeLessThan(labelBox.left - box.left);
        expect(buttonBox.left - box.left).toBeLessThan(box.right - buttonBox.right);
      }
      // Code reads left to right on either page.
      expect(codeBox.left).toBeLessThan(box.left + box.width / 2);
    },
  );

  test.each([
    {languageName: undefined, shown: false},
    {languageName: 'TypeScript', shown: true},
  ])(
    'shows the actions without hover only in the header (language name "$languageName")',
    async ({languageName, shown}) => {
      expect(matchMedia('(hover: hover)').matches).toBe(true);
      render(
        <CodeSnippet languageName={languageName} actions={<button type="button">Copy</button>}>
          {line}
        </CodeSnippet>,
      );
      const button = page.getByRole('button', {name: 'Copy'});
      await expect.element(button).toBeInTheDocument();
      expect(button.element().checkVisibility({opacityProperty: true})).toBe(shown);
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
