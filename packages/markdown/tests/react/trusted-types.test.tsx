// @vitest-environment happy-dom
// On a page with Trusted Types, formulas and diagrams insert what their engines drew through one
// policy, `elanor-markdown`, made when the page first draws something. Its rule is the guard that
// checks a drawing as it goes in, with or without Trusted Types.
import {afterEach, expect, test, vi} from 'vitest';

import {diagramEngine, mathEngine} from '../../src/engines/index.ts';
import {Diagram, Formula} from '../../src/react/index.ts';
import {mount, settle} from './client.tsx';

afterEach(() => {
  vi.unstubAllGlobals();
});

type CreateHtml = (markup: string, drawn: 'drawing' | 'formula') => string;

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
    createPolicy: vi.fn<
      (
        name: string,
        rules: {createHTML: CreateHtml},
      ) => {createHTML: (...args: Parameters<CreateHtml>) => Trusted}
    >((_, rules) => ({
      createHTML: (markup, drawn) => new Trusted(rules.createHTML(markup, drawn)),
    })),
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

  // The policy's rule checks a drawing as it goes in; a formula is the renderer's.
  const rule = factory.createPolicy.mock.calls[0]?.[1].createHTML;
  expect(() => rule?.('<svg onload="alert(1)"></svg>', 'drawing')).toThrow(TypeError);
  expect(() => rule?.('<svg><foreignObject/></svg>', 'drawing')).toThrow(TypeError);
  expect(rule?.('<b>x</b>', 'formula')).toBe('<b>x</b>');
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
  const {trustedFormula} = await import('../../src/react/trusted-html.ts');
  expect([trustedFormula('<b>x</b>'), trustedFormula('<b>y</b>')]).toEqual([
    '<b>x</b>',
    '<b>y</b>',
  ]);
  expect(reported).toHaveBeenCalledOnce();
});

test('without Trusted Types, the markup stays text, and the guard still checks a drawing', async () => {
  vi.resetModules();
  const {trustedDrawing, trustedFormula} = await import('../../src/react/trusted-html.ts');
  expect(trustedFormula('<b>x</b>')).toBe('<b>x</b>');
  expect(trustedDrawing('<svg><g id="a"/></svg>')).toBe('<svg><g id="a"/></svg>');
  expect(() => trustedDrawing('<svg><script>alert(1)</script></svg>')).toThrow(TypeError);
});
