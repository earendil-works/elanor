// A raw `<details>`, with `githubTags`, as the browser's in Chromium: while the text streams in, past
// its closing tag and into the block after it, the state a reader toggled it to stays, its element
// the same.
import {act, createElement} from 'react';
import {createRoot} from 'react-dom/client';
import {expect, test} from 'vitest';

import {githubTags} from '../../src/core/index.ts';
import {Markdown} from '../../src/react/index.ts';

Object.assign(globalThis, {IS_REACT_ACT_ENVIRONMENT: true});

test.each([
  ['<details>', 'opened', true],
  ['<details open>', 'closed', false],
])('%s %s while it streams in stays so, the same element', async (tag, _, open) => {
  const written = `${tag}\n<summary>Log</summary>\n\nIt ran.\n\nMore, ${'and more, '.repeat(40)}done.\n\n</details>\n\nAfter.`;
  const toggled = written.indexOf('It ran.') + 'It ran.'.length;
  const page = document.createElement('div');
  document.body.append(page);
  const root = createRoot(page);
  const render = (end: number) =>
    act(async () =>
      root.render(
        createElement(Markdown, {
          text: written.slice(0, end),
          writing: true,
          allowedTags: githubTags,
        }),
      ),
    );
  await render(toggled);
  const details = page.querySelector('details');
  await act(async () => details?.querySelector('summary')?.click());
  await expect.poll(() => details?.open).toBe(open);
  for (let end = toggled + 20; end < written.length + 20; end += 20) await render(end);
  expect(page.querySelector('details')).toBe(details);
  expect(details?.open).toBe(open);
  expect(page.querySelector('details + p')?.textContent).toBe('After.');
  await act(async () => root.unmount());
  page.remove();
});
