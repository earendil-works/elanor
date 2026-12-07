// @vitest-environment happy-dom
// A refusal at the page's guard, thrown as nothing, for a drawing the engine has at once, in
// StrictMode, which runs a mounting component's effects twice in development: reported once, as
// an error. A file of its own, as the page's policy is made once, when the page first draws.
import {StrictMode} from 'react';
import {afterEach, expect, test, vi} from 'vitest';

import {diagramEngine} from '../../src/engines/index.ts';
import {Diagram} from '../../src/react/index.ts';
import {mount, settle} from './client.tsx';

afterEach(() => {
  vi.unstubAllGlobals();
});

test('a refusal is reported once, in StrictMode too, also one thrown as nothing', async () => {
  vi.stubGlobal('trustedTypes', {
    createPolicy: () => ({
      createHTML: () => {
        // A page's policy may throw anything.
        throw undefined;
      },
    }),
  });
  const reported = vi.fn<typeof reportError>();
  vi.stubGlobal('reportError', reported);
  const engine = diagramEngine(async () => '<svg><g/></svg>');
  // Drawn before, so the drawing shows, and the guard refuses it, as the diagram mounts.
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
