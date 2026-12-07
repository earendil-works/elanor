import {renderToString} from 'react-dom/server';
import {describe, expect, test} from 'vitest';

import {CodeSnippet} from '../src/code-snippet/code-snippet.tsx';
import {HighlightedCode} from '../src/code-snippet/highlighted-code.tsx';
import {render, renderHtml} from './render.tsx';

const line = 'pnpm add @earendil-works/elanor-react @earendil-works/elanor-code-themes shiki';

/** The snippet's scroll area root, viewport and actions slot. */
function parts(container: Element) {
  const pre = container.querySelector('pre');
  const scrollArea = pre?.firstElementChild;
  const viewport = scrollArea?.firstElementChild;
  if (!(scrollArea instanceof HTMLElement) || !(viewport instanceof HTMLElement)) {
    throw new Error('No scroll area.');
  }
  return {scrollArea, viewport, actions: scrollArea.nextElementSibling};
}

describe('CodeSnippet', () => {
  test.each([
    {fade: undefined, fades: 0},
    {fade: false, fades: 0},
    {fade: true, fades: 1},
  ])(
    'renders the code in a static scroll area on the server, actions beside it (fade $fade)',
    ({fade, fades}) => {
      const container = renderHtml(
        renderToString(
          <CodeSnippet fade={fade} actions={<button type="button">Copy</button>}>
            {line}
          </CodeSnippet>,
        ),
      );
      const {scrollArea, viewport, actions} = parts(container);
      expect(scrollArea.getAttribute('data-elanor')).toBe('scroll-area');
      expect(scrollArea.getAttribute('dir')).toBe('ltr');
      expect(viewport.querySelector('code')?.textContent).toBe(line);
      expect(scrollArea.querySelector(':scope > [data-orientation="horizontal"]')).not.toBeNull();
      expect(actions?.textContent).toBe('Copy');
      expect(scrollArea.contains(actions)).toBe(false);
      expect(container.querySelectorAll('[data-fade]')).toHaveLength(fades);
      expect(container.querySelector('[fade]')).toBeNull();
    },
  );

  test('renders the React scroll area in the browser, with highlighted lines', async () => {
    const {container} = render(
      <CodeSnippet>
        <HighlightedCode lines={[[{content: 'const', color: 'red'}, {content: ' a = 1;'}]]} />
      </CodeSnippet>,
    );
    await expect.poll(() => container.querySelector('pre')).not.toBeNull();
    const {scrollArea, viewport, actions} = parts(container);
    expect(scrollArea.hasAttribute('data-elanor')).toBe(false);
    expect(scrollArea.getAttribute('dir')).toBe('ltr');
    expect(viewport.querySelector('code')?.textContent).toBe('const a = 1;');
    expect(actions).toBeNull();
  });
});
