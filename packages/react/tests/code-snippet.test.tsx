import {createRef} from 'react';
import type {HydrationOptions} from 'react-dom/client';
import {renderToString} from 'react-dom/server';
import {beforeAll, describe, expect, onTestFinished, test, vi} from 'vitest';
import {page} from 'vitest/browser';

import '../../fonts/niphra-mono.css';
import {CodeSnippet} from '../src/code-snippet/code-snippet.tsx';
import {HighlightedCode} from '../src/code-snippet/highlighted-code.tsx';
import {CopyButton} from '../src/copy-button/copy-button.tsx';
import {hydrate, render, renderHtml} from './render.tsx';

const line = 'pnpm add @earendil-works/elanor-react @earendil-works/elanor-code-themes shiki';

const blocks = 'div, p, ul, ol, table, section, pre';

function parts(container: Element) {
  const snippet = container.querySelector<HTMLElement>('[data-code-snippet]');
  const code = snippet?.querySelector('pre > code');
  const viewport = [...(snippet?.children ?? [])].find((child) => child.contains(code ?? null));
  if (!snippet || !code || !viewport) throw new Error('No code snippet.');
  return {snippet, code, viewport};
}

describe('CodeSnippet', () => {
  // The same command wraps to different line counts in system fallback fonts.
  beforeAll(async () => {
    await document.fonts.load('1rem "Niphra Mono"');
  });

  test.each([
    {fade: undefined, fades: 0, languageName: undefined, text: `${line}Copy`},
    {fade: false, fades: 0, languageName: '', text: `${line}Copy`},
    {fade: false, fades: 0, languageName: '   ', text: `${line}Copy`},
    {fade: true, fades: 1, languageName: undefined, text: `${line}Copy`},
    {fade: true, fades: 1, languageName: 'TypeScript', text: `TypeScriptCopy${line}`},
    {fade: false, fades: 0, languageName: 'Unknown', text: `UnknownCopy${line}`},
  ])(
    'renders code and actions in reading order on the server (language "$languageName", fade $fade)',
    ({fade, fades, languageName, text}) => {
      const container = renderHtml(
        renderToString(
          <CodeSnippet
            id="install"
            fade={fade}
            languageName={languageName}
            actions={<button type="button">Copy</button>}
          >
            {line}
          </CodeSnippet>,
        ),
      );
      const {snippet, code, viewport} = parts(container);
      expect(snippet.tagName).toBe('DIV');
      expect(snippet.id).toBe('install');
      expect(code.textContent).toBe(line);
      expect(snippet.querySelector('pre')?.querySelector(blocks)).toBeNull();
      expect(viewport.hasAttribute('data-elanor')).toBe(false);
      expect(viewport.getAttribute('dir')).toBe('ltr');
      expect(snippet.textContent).toBe(text);
      expect(container.querySelectorAll('[data-fade]')).toHaveLength(fades);
      expect(container.querySelector('[fade]')).toBeNull();
    },
  );

  test.each(['block', 'line'] as const)(
    'keeps Copy inside an empty %s snippet',
    async (variant) => {
      const container = renderHtml(
        renderToString(<CodeSnippet variant={variant} actions={<CopyButton value="" />} />),
      );
      const {snippet} = parts(container);
      const copy = snippet.querySelector('button')!;
      await expect
        .poll(() => copy.getBoundingClientRect().bottom - snippet.getBoundingClientRect().bottom)
        .toBeLessThanOrEqual(0);
    },
  );

  test.each([
    {dir: 'ltr', actionEdge: 'right', languageName: undefined, clearance: 56, visible: false},
    {dir: 'rtl', actionEdge: 'left', languageName: undefined, clearance: 56, visible: false},
    {dir: 'ltr', actionEdge: 'right', languageName: '', clearance: 56, visible: false},
    {dir: 'ltr', actionEdge: 'right', languageName: 'TypeScript', clearance: 16, visible: true},
    {dir: 'rtl', actionEdge: 'left', languageName: 'TypeScript', clearance: 16, visible: true},
  ] as const)(
    'leaves $clearance px at the $actionEdge edge for a block with Copy (language "$languageName")',
    async ({dir, actionEdge, languageName, clearance, visible}) => {
      const container = renderHtml(
        renderToString(
          <CodeSnippet
            dir={dir}
            languageName={languageName}
            style={{inlineSize: 300}}
            actions={<CopyButton value={line} />}
          >
            {line}
          </CodeSnippet>,
        ),
      );
      const {snippet, viewport, code} = parts(container);
      viewport.scrollLeft = actionEdge === 'right' ? viewport.scrollWidth : 0;
      const range = document.createRange();
      range.selectNodeContents(code);
      await expect
        .poll(() => {
          const box = snippet.getBoundingClientRect();
          const text = range.getBoundingClientRect();
          return Math.round(actionEdge === 'right' ? box.right - text.right : text.left - box.left);
        })
        .toBe(clearance);
      const copy = snippet.querySelector('button')!;
      await expect.poll(() => copy.checkVisibility({opacityProperty: true})).toBe(visible);
    },
  );

  test.each([
    {dir: 'ltr', variant: 'block', inset: 8, labelInset: 16, headerHeight: 40},
    {dir: 'rtl', variant: 'block', inset: 8, labelInset: 16, headerHeight: 40},
    {dir: 'ltr', variant: 'line', inset: 4, labelInset: 8, headerHeight: 32},
    {dir: 'rtl', variant: 'line', inset: 4, labelInset: 8, headerHeight: 32},
  ] as const)(
    'keeps C# legible and aligns Copy in the $variant header ($dir)',
    async ({dir, variant, inset, labelInset, headerHeight}) => {
      const {container} = render(
        <CodeSnippet
          dir={dir}
          variant={variant}
          languageName="C#"
          actions={<CopyButton value={line} aria-label="Copy code" />}
        >
          {line}
        </CodeSnippet>,
      );
      const label = page.getByText('C#', {exact: true});
      const copy = page.getByRole('button', {name: 'Copy code'});
      await expect.element(label).toBeVisible();
      await expect.element(copy).toBeVisible();
      const text = label.element().firstChild!;
      const glyph = document.createRange();
      glyph.setStart(text, 0);
      glyph.setEnd(text, 1);
      const c = glyph.getBoundingClientRect();
      glyph.setStart(text, 1);
      glyph.setEnd(text, 2);
      expect(c.left).toBeLessThan(glyph.getBoundingClientRect().left);

      const name = label.element().getBoundingClientRect();
      const button = copy.element().getBoundingClientRect();
      const {snippet, viewport} = parts(container);
      const box = snippet.getBoundingClientRect();
      const labelStart = dir === 'ltr' ? name.left - box.left : box.right - name.right;
      const buttonEnd = dir === 'ltr' ? box.right - button.right : button.left - box.left;
      expect({top: button.top - box.top, end: buttonEnd, labelStart}).toEqual({
        top: inset,
        end: inset,
        labelStart: labelInset,
      });
      const codeTop = viewport.getBoundingClientRect().top;
      expect(Math.max(name.bottom, button.bottom)).toBeLessThanOrEqual(codeTop);
      expect(codeTop - box.top).toBeCloseTo(headerHeight, 0);
    },
  );

  test.each([
    {lines: 30, languageName: 'TypeScript', wrap: false, shown: 30, overflow: {x: true, y: true}},
    {lines: 30, wrap: false, shown: 30, overflow: {x: true, y: true}},
    {lines: 1, wrap: false, shown: 1, overflow: {x: true, y: false}},
    {lines: 1, wrap: true, shown: 4, overflow: {x: false, y: false}},
  ])(
    'scrolls $lines lines within 10rem (wrap $wrap, language "$languageName")',
    ({lines, languageName, wrap, shown, overflow}) => {
      if (wrap) {
        const style = document.head.appendChild(document.createElement('style'));
        style.textContent = '[data-code-snippet] code { white-space: pre-wrap; }';
        onTestFinished(() => style.remove());
      }
      const container = renderHtml(
        renderToString(
          <div style={{inlineSize: 300}}>
            <CodeSnippet languageName={languageName} style={{maxBlockSize: '10rem'}}>
              {Array.from({length: lines}, () => line).join('\n')}
            </CodeSnippet>
          </div>,
        ),
      );
      const {snippet, viewport, code} = parts(container);
      const range = document.createRange();
      range.selectNodeContents(code);
      const tops = new Set([...range.getClientRects()].map((rect) => Math.round(rect.top)));
      expect(tops.size).toBe(shown);
      expect(getComputedStyle(viewport).overflow).toBe('auto');
      expect(viewport.scrollWidth > viewport.clientWidth).toBe(overflow.x);
      expect(viewport.scrollHeight > viewport.clientHeight).toBe(overflow.y);
      expect(viewport.hasAttribute('tabindex')).toBe(false);
      expect(viewport.getBoundingClientRect().bottom).toBeLessThanOrEqual(
        snippet.getBoundingClientRect().bottom,
      );
      if (languageName) {
        const label = page.getByText(languageName, {exact: true}).element();
        const before = label.getBoundingClientRect().toJSON();
        viewport.scrollTo(100, 100);
        expect([viewport.scrollLeft, viewport.scrollTop]).toEqual([100, 100]);
        expect(label.getBoundingClientRect().toJSON()).toEqual(before);
      }
    },
  );

  test('hydrates a server-rendered snippet in place: the same elements, where they were', async () => {
    const onRecoverableError = vi.fn<NonNullable<HydrationOptions['onRecoverableError']>>();
    const ref = createRef<HTMLDivElement>();
    const {container} = hydrate(
      <div style={{inlineSize: 300}}>
        <CodeSnippet ref={ref} fade>
          {line.repeat(3)}
        </CodeSnippet>
      </div>,
      {onRecoverableError},
    );
    // The server's markup: React hydrates it in a later task.
    const {viewport, code} = parts(container);
    expect(viewport.hasAttribute('tabindex')).toBe(false);
    viewport.scrollLeft = 32;
    const box = code.getBoundingClientRect().toJSON();
    await expect.poll(() => ref.current).not.toBeNull();
    expect(viewport.hasAttribute('tabindex')).toBe(false);
    expect(parts(container).viewport).toBe(viewport);
    expect(viewport.scrollLeft).toBe(32);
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
    const {snippet, code, viewport} = parts(container);
    expect(ref.current).toBe(snippet);
    expect(viewport.hasAttribute('data-elanor')).toBe(false);
    expect(viewport.getAttribute('dir')).toBe('ltr');
    expect(code.textContent).toBe('const a = 1;');
    expect(snippet.querySelector('pre')?.querySelector(blocks)).toBeNull();
    expect(snippet.children).toHaveLength(1);
  });
});
