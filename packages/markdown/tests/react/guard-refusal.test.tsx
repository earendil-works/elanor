// @vitest-environment happy-dom
// Markup the engine's policy refuses as it goes in, such as an app's policy that throws: the
// diagram or the formula shows its source and reports the refusal once, as an error, also in
// StrictMode, and the rest of the text stays.
import {StrictMode} from 'react';
import {afterEach, expect, test, vi} from 'vitest';

import {diagramEngine, mathEngine} from '../../src/engines/index.ts';
import {Diagram, Formula} from '../../src/react/index.ts';
import {mount, settle} from './client.tsx';

afterEach(() => {
  vi.unstubAllGlobals();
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
