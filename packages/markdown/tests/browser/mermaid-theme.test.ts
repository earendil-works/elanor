// Where `elanorTheme` reads Elanor's tokens: a frame with copies of the page's style sheets, which
// keep no handlers, skip what styles nothing, and never block a diagram or leave a frame.
import mermaid from 'mermaid';
import {afterEach, expect, test, vi} from 'vitest';
import {commands} from 'vitest/browser';

import {mermaidDiagrams} from '../../src/engines/index.ts';
import {elanorTheme} from '../../src/engines/mermaid-theme.ts';

const added: Element[] = [];

/** Adds `markup` to the page's head, for this test. */
function inHead(markup: string) {
  const template = document.createElement('template');
  template.innerHTML = markup;
  const elements = [...template.content.children];
  document.head.append(...elements);
  added.push(...elements);
}

afterEach(() => {
  for (const element of added.splice(0)) element.remove();
  vi.restoreAllMocks();
});

test('copies style as the page does, without its handlers, and skips what styles nothing', async () => {
  inHead(
    [
      '<style media="screen" onload="parent.copiedHandler=1">:root{--semantic-font-family-ui:Georgia}</style>',
      // A disabled sheet, which would set another typeface, and links without an address, which
      // never load.
      '<link rel="stylesheet" disabled href="data:text/css,:root{--semantic-font-family-ui:Disabled}">',
      '<link rel="stylesheet">',
      '<link rel="stylesheet" href="">',
    ].join(''),
  );
  const started = performance.now();
  const theme = await elanorTheme('light');
  expect(theme?.fontFamily).toBe('Georgia');
  expect(performance.now() - started).toBeLessThan(1_000);
  expect('copiedHandler' in window).toBe(false);
  expect(document.querySelectorAll('iframe')).toHaveLength(0);
});

test('a style sheet that never loads leaves the theme unread after a second', async () => {
  await commands.holdRequests('**/held-tokens.css');
  inHead('<link rel="stylesheet" href="/held-tokens.css">');
  const started = performance.now();
  expect(await elanorTheme('dark')).toBeNull();
  expect(performance.now() - started).toBeGreaterThanOrEqual(1_000);
  expect(document.querySelectorAll('iframe')).toHaveLength(0);
});

test('a style sheet that never loads leaves the theme unread at each read, also after a frame went', async () => {
  await commands.holdRequests('**/held-tokens.css');
  inHead('<link rel="stylesheet" href="/held-tokens.css">');
  expect(await elanorTheme('light')).toBeNull();
  expect(await elanorTheme('light')).toBeNull();
  expect(await elanorTheme('dark')).toBeNull();
}, 10_000);

test('with a style sheet that never loads, both engines draw, one after the other, and no frame stays', async () => {
  await commands.holdRequests('**/held-tokens.css');
  inHead('<link rel="stylesheet" href="/held-tokens.css">');
  const {light, dark} = mermaidDiagrams(async () => mermaid);
  const drawn = await Promise.all([
    light.draw('flowchart LR\n  A --> B'),
    dark.draw('flowchart LR\n  C --> D'),
  ]);
  expect(drawn.map((svg) => svg?.startsWith('<svg'))).toEqual([true, true]);
  expect(document.querySelectorAll('iframe')).toHaveLength(0);
}, 10_000);
