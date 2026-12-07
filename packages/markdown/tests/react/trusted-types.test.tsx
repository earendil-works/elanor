// @vitest-environment happy-dom
// Trusted Types are the app's: an engine takes a `trustedTypesPolicy`, such as one the app made
// with `trustedTypes.createPolicy`, and formulas and diagrams insert what its `createHTML` makes of
// their markup. A drawing reaches it only checked, its ids prefixed; one that fails never does.
// Markup the policy refuses, such as with a policy that throws, shows its source and reports the
// refusal once, as an error, also in StrictMode, and the rest of the text stays.
import {StrictMode} from 'react';
import {afterEach, expect, test, vi} from 'vitest';

import {
  diagramEngine,
  katexMath,
  mathEngine,
  mermaidDiagrams,
  peleDiagrams,
} from '../../src/engines/index.ts';
import {Diagram, Formula} from '../../src/react/index.ts';
import {mount, settle} from './client.tsx';

afterEach(() => {
  vi.unstubAllGlobals();
});

/** A page's TrustedHTML: markup the app's policy made. */
class Trusted {
  constructor(private readonly markup: string) {}
  toString() {
    return this.markup;
  }
}

test('formulas and diagrams insert what the engine’s policy makes of their checked markup', async () => {
  const createHTML = vi.fn<(html: string) => Trusted>((html) => new Trusted(html));
  const trustedTypesPolicy = {createHTML};
  const formulas = mathEngine(async () => (tex) => `<b>${tex}</b>`, {trustedTypesPolicy});
  const diagrams = diagramEngine(async () => '<svg id="m"><g id="a"/></svg>', {
    trustedTypesPolicy,
  });
  const mounted = await mount(
    <>
      <Formula tex="x" layout="inline" engine={formulas} />
      <Diagram source="graph TD" engine={diagrams} />
    </>,
  );
  await settle();
  const drawn = [...mounted.container.querySelectorAll('[data-state="drawn"]')];
  expect(drawn.map((element) => element.innerHTML)).toEqual([
    '<b>x</b>',
    expect.stringMatching(/^<svg id="d[\w-]+-m"><g id="d[\w-]+-a"><\/g><\/svg>$/),
  ]);
  // The drawing as the check wrote it, its ids prefixed.
  expect(createHTML.mock.calls.map(([html]) => html)).toEqual([
    '<b>x</b>',
    expect.stringMatching(/^<svg id="d[\w-]+-m"><g id="d[\w-]+-a"\/><\/svg>$/),
  ]);
  await mounted.unmount();
});

test('a drawing that fails the check never reaches the engine’s policy', async () => {
  vi.stubGlobal('reportError', vi.fn<typeof reportError>());
  const createHTML = vi.fn<(html: string) => string>((html) => html);
  const diagrams = diagramEngine(async () => '<svg onload="alert(1)"/>', {
    trustedTypesPolicy: {createHTML},
  });
  const mounted = await mount(<Diagram source="graph TD" engine={diagrams} />);
  await settle();
  expect(mounted.container.querySelector('pre')?.getAttribute('data-state')).toBe('source');
  expect(createHTML).not.toHaveBeenCalled();
  await mounted.unmount();
});

test('the engines made with a library pass the policy on', () => {
  const trustedTypesPolicy = {createHTML: (html: string) => html};
  expect(
    [
      peleDiagrams(async () => Promise.reject(new Error('unused')), {trustedTypesPolicy}),
      katexMath(async () => Promise.reject(new Error('unused')), {trustedTypesPolicy}),
      mermaidDiagrams(async () => Promise.reject(new Error('unused')), {trustedTypesPolicy}).light,
      mermaidDiagrams(async () => Promise.reject(new Error('unused')), {trustedTypesPolicy}).dark,
    ].map((engine) => engine.trustedTypesPolicy),
  ).toEqual([trustedTypesPolicy, trustedTypesPolicy, trustedTypesPolicy, trustedTypesPolicy]);
});

test('a drawing the policy refuses shows its source, and the refusal is reported once', async () => {
  const refusal = new TypeError('The page refused the markup.');
  const reported = vi.fn<typeof reportError>();
  vi.stubGlobal('reportError', reported);
  const engine = diagramEngine(async () => '<svg><g/></svg>', {
    trustedTypesPolicy: {
      createHTML: () => {
        throw refusal;
      },
    },
  });
  const mounted = await mount(
    <>
      <p>Before</p>
      <Diagram source="graph TD" engine={engine} />
    </>,
  );
  await settle();
  expect(mounted.container.querySelector('p')?.textContent).toBe('Before');
  expect(mounted.container.querySelector('pre')?.getAttribute('data-state')).toBe('source');
  expect(mounted.container.querySelector('figure')).toBeNull();
  expect(reported.mock.calls).toEqual([[refusal]]);
  await mounted.unmount();
});

test('a refusal is reported once, in StrictMode too, also one thrown as nothing', async () => {
  const reported = vi.fn<typeof reportError>();
  vi.stubGlobal('reportError', reported);
  const engine = diagramEngine(async () => '<svg><g/></svg>', {
    trustedTypesPolicy: {
      createHTML: () => {
        // An app's policy may throw anything.
        throw undefined;
      },
    },
  });
  // Drawn before, so the drawing shows, and the policy refuses it, as the diagram mounts.
  await engine.draw('graph TD');
  const mounted = await mount(
    <StrictMode>
      <Diagram source="graph TD" engine={engine} />
    </StrictMode>,
  );
  await settle();
  expect(mounted.container.querySelector('pre')?.getAttribute('data-state')).toBe('source');
  expect(reported).toHaveBeenCalledOnce();
  expect(reported.mock.calls[0]?.[0]).toBeInstanceOf(Error);
  await mounted.unmount();
});

test('a formula the policy refuses shows its TeX, and the refusal is reported once, in StrictMode too', async () => {
  const reported = vi.fn<typeof reportError>();
  vi.stubGlobal('reportError', reported);
  const refusal = new TypeError('The page refused the markup.');
  const engine = mathEngine(async () => (tex) => `<b>${tex}</b>`, {
    trustedTypesPolicy: {
      createHTML: () => {
        throw refusal;
      },
    },
  });
  // Loaded before, so the formula draws, and the policy refuses it, as it mounts.
  await engine.draw('x', 'inline');
  const mounted = await mount(
    <StrictMode>
      <p>
        Before <Formula tex="x" layout="inline" engine={engine} />
      </p>
    </StrictMode>,
  );
  await settle();
  expect(mounted.container.querySelector('p')?.textContent).toBe('Before x');
  expect(mounted.container.querySelector('[data-tex]')?.getAttribute('data-state')).toBe('source');
  expect(mounted.container.querySelector('b')).toBeNull();
  expect(reported.mock.calls).toEqual([[refusal]]);
  await mounted.unmount();
});
