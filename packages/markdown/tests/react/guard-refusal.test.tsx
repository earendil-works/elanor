// @vitest-environment happy-dom
// A drawing the guard at the page refuses as it goes in, such as a page whose Trusted Types policy
// throws: the diagram shows its source and reports the refusal, and the rest of the text stays.
// A file of its own, as the page's policy is made once, when the page first draws something.
import {afterEach, expect, test, vi} from 'vitest';

import {diagramEngine} from '../../src/engines/index.ts';
import {Diagram} from '../../src/react/index.ts';
import {mount, settle} from './client.tsx';

afterEach(() => {
  vi.unstubAllGlobals();
});

test('a drawing the guard refuses shows its source, and the refusal is reported once', async () => {
  const refusal = new TypeError('The page refused the markup.');
  vi.stubGlobal('trustedTypes', {
    createPolicy: () => ({
      createHTML: () => {
        throw refusal;
      },
    }),
  });
  const reported = vi.fn<typeof reportError>();
  vi.stubGlobal('reportError', reported);
  const engine = diagramEngine(async () => '<svg><g/></svg>');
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
