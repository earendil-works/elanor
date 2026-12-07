// @vitest-environment happy-dom
// On a page with Trusted Types, formulas and diagrams insert what their engines drew through one
// policy, `elanor-markdown`, made when the page first draws something.
import {afterEach, expect, test, vi} from 'vitest';

import {diagramEngine, mathEngine} from '../../src/engines/index.ts';
import {Diagram, Formula} from '../../src/react/index.ts';
import {mount, settle} from './client.tsx';

afterEach(() => {
  vi.unstubAllGlobals();
});

type Rules = {readonly createHTML: (markup: string) => string};

/** A page's TrustedHTML: markup the page's policy made. */
class Trusted {
  constructor(private readonly markup: string) {}
  toString() {
    return this.markup;
  }
}

/** Trusted Types as a browser has them, but for what the test reads. */
function trustedTypesFactory() {
  return {
    createPolicy: vi.fn<(name: string, rules: Rules) => {createHTML: (markup: string) => Trusted}>(
      (_, rules) => ({createHTML: (markup) => new Trusted(rules.createHTML(markup))}),
    ),
  };
}

test('formulas and diagrams insert their markup through one policy', async () => {
  const factory = trustedTypesFactory();
  vi.stubGlobal('trustedTypes', factory);
  const formulas = mathEngine(async () => (tex) => `<b>${tex}</b>`);
  const diagrams = diagramEngine(async () => '<svg><g id="a"/></svg>');
  const mounted = await mount(
    <>
      <Formula tex="x" layout="inline" engine={formulas} />
      <Formula tex="y" layout="inline" engine={formulas} />
      <Diagram source="graph TD" engine={diagrams} />
    </>,
  );
  await settle();
  expect(factory.createPolicy).toHaveBeenCalledOnce();
  expect(factory.createPolicy).toHaveBeenCalledWith('elanor-markdown', expect.anything());
  const drawn = [...mounted.container.querySelectorAll('[data-state="drawn"]')];
  expect(drawn.map((element) => element.innerHTML)).toEqual([
    '<b>x</b>',
    '<b>y</b>',
    expect.stringMatching(/^<svg><g id="[\w-]+-a"><\/g><\/svg>$/),
  ]);
  await mounted.unmount();
});

test('a page that refuses the policy gets the error once, and the markup as text', async () => {
  vi.resetModules();
  const reported = vi.fn<typeof reportError>();
  vi.stubGlobal('reportError', reported);
  vi.stubGlobal('trustedTypes', {
    createPolicy: () => {
      throw new TypeError('Policy "elanor-markdown" disallowed.');
    },
  });
  const {trustedHtml} = await import('../../src/react/trusted-html.ts');
  expect([trustedHtml('<b>x</b>'), trustedHtml('<b>y</b>')]).toEqual(['<b>x</b>', '<b>y</b>']);
  expect(reported).toHaveBeenCalledOnce();
});

test('without Trusted Types, the markup stays text', async () => {
  vi.resetModules();
  const {trustedHtml} = await import('../../src/react/trusted-html.ts');
  expect(trustedHtml('<b>x</b>')).toBe('<b>x</b>');
});
