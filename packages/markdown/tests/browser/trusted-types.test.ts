// A page that enforces Trusted Types, without a default policy: Markdown's text renders, also its
// character references; a formula and a diagram insert their markup through the engine's policy,
// and without one, or with one that gives a string, show their source, reported once each.
import {beforeAll, expect, test, vi} from 'vitest';

import {createPolicy, enforceTrustedTypes, shown, stubEngines} from './enforcing-page.ts';

beforeAll(enforceTrustedTypes);

test('the page takes no string as HTML', () => {
  expect(() => {
    document.createElement('div').innerHTML = '<b>x</b>';
  }).toThrow(TypeError);
});

test('without a policy, the text renders, and a formula and a diagram show their source, reported once each', async () => {
  const reported = vi.spyOn(globalThis, 'reportError').mockImplementation(() => {});
  // What the page is tried with: without a default policy, nothing but whether it takes a string.
  const tried = vi.spyOn(HTMLTemplateElement.prototype, 'innerHTML', 'set');
  expect(await shown(stubEngines())).toEqual({
    text: 'Text © 2025.',
    states: ['source', 'source'],
    drawn: 0,
  });
  expect(reported).toHaveBeenCalledTimes(2);
  expect(tried.mock.calls).toEqual([[''], ['']]);
  vi.restoreAllMocks();
});

test('with the app’s policy, a formula and a diagram show drawn', async () => {
  const policy = createPolicy('test#markdown', (html) => html);
  expect(await shown(stubEngines(policy))).toEqual({
    text: 'Text © 2025.',
    states: ['drawn', 'drawn'],
    drawn: 2,
  });
});

test('a policy that gives a string is refused as a string: the source shows, reported once each', async () => {
  const reported = vi.spyOn(globalThis, 'reportError').mockImplementation(() => {});
  expect(await shown(stubEngines({createHTML: (html) => html}))).toEqual({
    text: 'Text © 2025.',
    states: ['source', 'source'],
    drawn: 0,
  });
  expect(reported).toHaveBeenCalledTimes(2);
  vi.restoreAllMocks();
});
