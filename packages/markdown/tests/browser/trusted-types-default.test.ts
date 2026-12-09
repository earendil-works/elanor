// A page that enforces Trusted Types with a default policy, which takes any string: formulas and
// diagrams draw without an engine's policy, Mermaid's too, and the default policy sees each markup
// as it's tried, before it goes in.
import {beforeAll, expect, test, vi} from 'vitest';

import {
  createPolicy,
  enforceTrustedTypes,
  mermaidEngine,
  shown,
  stubEngines,
} from './enforcing-page.ts';

const passed = vi.fn<(html: string) => string>((html) => html);

beforeAll(() => {
  enforceTrustedTypes();
  createPolicy('default', passed);
});

test('without an engine’s policy, a formula and a diagram draw through the default policy', async () => {
  expect(await shown(stubEngines())).toEqual({
    text: 'Text © 2025.',
    states: ['drawn', 'drawn'],
    drawn: 2,
  });
  // Each tried whole, then inserted.
  expect(passed.mock.calls.map(([html]) => html)).toEqual(
    expect.arrayContaining(['<b class="formula">x</b>']),
  );
  expect(
    passed.mock.calls.filter(([html]) => html === '<b class="formula">x</b>').length,
  ).toBeGreaterThanOrEqual(2);
});

test('Mermaid draws through the default policy', async () => {
  const {states} = await shown({diagrams: mermaidEngine()});
  expect(states.at(-1)).toBe('drawn');
});
