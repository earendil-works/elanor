// Pele through `peleDiagrams`, against the Pele the package is tested with: what it draws, what it
// leaves as source, and what a diagram can't reach.
import * as pele from 'pele/lazy';
import {afterEach, expect, test, vi} from 'vitest';

import {peleDiagrams, type Pele} from '../../src/engines/index.ts';

afterEach(() => {
  vi.restoreAllMocks();
});

const engine = () => peleDiagrams(async () => pele);

test('a diagram draws as Pele’s SVG, its text at 14 pixels', async () => {
  const svg = await engine().draw('flowchart LR\n  A[Ask] --> B[Answer]');
  expect(svg).toMatch(/^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" class="pele pele-flowchart"/);
  expect(svg).toContain('font:14px');
  expect(svg).toContain('>Answer<');
});

test('a source Pele can’t draw stays as written', async () => {
  expect(await engine().draw('flowchart LR\n  A -->')).toBeNull();
  expect(await engine().draw('not a diagram')).toBeNull();
});

test('links go to web and mail addresses only, and pictures load from nowhere', async () => {
  const svg =
    (await engine().draw(`flowchart LR
  A --> B --> C --> D
  click A "https://example.com"
  click B "javascript:alert(1)"
  click C "data:text/html,x"
  click D "tel:123"`)) ?? '';
  expect([...svg.matchAll(/href="([^"]*)"/g)].map(([, href]) => href)).toEqual([
    'https://example.com/',
  ]);
  const picture = await engine().draw(
    'flowchart LR\n  A@{ img: "https://example.com/a.png", label: "x" }',
  );
  expect(picture ?? '').not.toMatch(/<image|https:\/\/example\.com\/a\.png/);
});

test('an error that isn’t Pele’s is thrown', async () => {
  const failure = new Error('broken');
  const broken: Pele = {
    PeleError: pele.PeleError,
    renderAsync: async (source) => {
      if (source === 'info') return {svg: '<svg>Pele v1.13.0</svg>'};
      throw failure;
    },
  };
  await expect(peleDiagrams(async () => broken).draw('graph TD')).rejects.toBe(failure);
});

test('in development, another Pele version warns once', async () => {
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  await engine().draw('flowchart LR\n  A --> B');
  expect(warn).not.toHaveBeenCalled();

  const older: Pele = {
    PeleError: pele.PeleError,
    renderAsync: async (source) => ({svg: source === 'info' ? '<svg>Pele v0.9.2</svg>' : '<svg/>'}),
  };
  const other = peleDiagrams(async () => older);
  await Promise.all([other.draw('a'), other.draw('b')]);
  expect(warn).toHaveBeenCalledOnce();
  expect(warn.mock.calls[0]?.[0]).toContain('Pele 1, not 0.9.2');
});
