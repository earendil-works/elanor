// @vitest-environment happy-dom
// Formulas and diagrams drawn by engines: the source until the engine answers, then the drawing; a
// drawing kept by the engine shows at once on the next mount.
import {afterEach, expect, test, vi} from 'vitest';

import type {DiagramEngine, MathEngine} from '../../src/engines/index.ts';
import {Diagram, Formula} from '../../src/react/index.ts';
import {mount, settle} from './client.tsx';

afterEach(() => {
  vi.unstubAllGlobals();
});

const stateOf = (container: HTMLElement) =>
  container.querySelector('[data-state]')?.getAttribute('data-state');

test('a formula shows its TeX until the engine draws it, and at once the next time', async () => {
  const render = vi.fn<Awaited<ReturnType<MathEngine>>>((tex, layout) => `<b>${layout}:${tex}</b>`);
  const load = vi.fn<MathEngine>(async () => render);
  const engine: MathEngine = load;

  const first = await mount(<Formula tex="x^2" layout="inline" engine={engine} />);
  await settle();
  expect(first.container.innerHTML).toBe(
    '<span data-tex="$x^2$" data-state="drawn" data-reveal="whole"><b>inline:x^2</b></span>',
  );
  await first.unmount();

  const second = await mount(<Formula tex="x^2" layout="inline" engine={engine} />);
  expect(stateOf(second.container)).toBe('drawn');
  await second.unmount();
  expect(load).toHaveBeenCalledTimes(1);
  expect(render).toHaveBeenCalledTimes(1);
});

test('while the engine loads, the TeX shows as inline code', async () => {
  let resolve: (renderer: () => string) => void = () => {};
  const engine: MathEngine = () =>
    new Promise((done) => {
      resolve = done;
    });
  const mounted = await mount(<Formula tex="y" layout="display" engine={engine} />);
  expect(mounted.container.innerHTML).toMatch(
    /^<span class="[^"]*" data-tex="\$\$y\$\$" data-state="loading" data-reveal="whole"><code[^>]*>y<\/code><\/span>$/,
  );
  resolve(() => '<i>y</i>');
  await settle();
  expect(stateOf(mounted.container)).toBe('drawn');
  await mounted.unmount();
});

test('TeX the engine can’t draw stays as written', async () => {
  const engine: MathEngine = async () => () => null;
  const mounted = await mount(<Formula tex="\bad" layout="inline" engine={engine} />);
  await settle();
  expect(stateOf(mounted.container)).toBe('source');
  expect(mounted.container.textContent).toBe('\\bad');
  await mounted.unmount();
});

test('a failed engine keeps the source and reports the error', async () => {
  const reported = vi.fn<typeof reportError>();
  vi.stubGlobal('reportError', reported);
  const failure = new Error('offline');
  const engine: MathEngine = () => Promise.reject(failure);
  const mounted = await mount(<Formula tex="z" layout="inline" engine={engine} />);
  await settle();
  expect(stateOf(mounted.container)).toBe('source');
  expect(reported).toHaveBeenCalledWith(failure);
  await mounted.unmount();
});

test('a diagram shows its source as a code block until drawn, and when it can’t be', async () => {
  const resolvers = new Map<string, (svg: string | null) => void>();
  const engine: DiagramEngine = (source) =>
    new Promise((resolve) => {
      resolvers.set(source, resolve);
    });
  const drawn = await mount(<Diagram source="graph TD" engine={engine} />);
  expect(drawn.container.querySelector('pre')?.getAttribute('data-state')).toBe('loading');
  resolvers.get('graph TD')?.('<svg></svg>');
  await settle();
  expect(drawn.container.innerHTML).toMatch(
    /^<figure class="[^"]*" data-state="drawn" data-reveal="whole"><svg><\/svg><\/figure>$/,
  );
  await drawn.unmount();

  const notDrawn = await mount(<Diagram source="nonsense" engine={engine} />);
  resolvers.get('nonsense')?.(null);
  await settle();
  expect(notDrawn.container.querySelector('pre')?.getAttribute('data-state')).toBe('source');
  expect(notDrawn.container.querySelector('code')?.textContent).toBe('nonsense');
  await notDrawn.unmount();
});

test('a drawing that arrives after its source changed is dropped', async () => {
  const resolvers = new Map<string, (svg: string) => void>();
  const engine: DiagramEngine = (source) =>
    new Promise((resolve) => {
      resolvers.set(source, resolve);
    });
  const mounted = await mount(<Diagram source="a" engine={engine} />);
  await mounted.render(<Diagram source="b" engine={engine} />);
  resolvers.get('b')?.('<svg data-b=""></svg>');
  await settle();
  resolvers.get('a')?.('<svg data-a=""></svg>');
  await settle();
  expect(mounted.container.querySelector('svg')?.hasAttribute('data-b')).toBe(true);
  await mounted.unmount();
});
