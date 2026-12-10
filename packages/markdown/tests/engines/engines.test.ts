// Engines keep what they made in themselves: two engines share nothing, and each keeps a bounded
// number of results, the least recently used dropped first.
import {expect, test, vi} from 'vitest';

import {
  diagramEngine,
  highlighterEngine,
  mathEngine,
  type DiagramDrawer,
  type Highlighter,
  type MathRenderer,
} from '../../src/engines/index.ts';

const svgOf = vi.fn<DiagramDrawer>(async (source) => `<svg>${source}</svg>`);

test('a diagram engine draws a source once and keeps the drawing', async () => {
  const draw = vi.fn<DiagramDrawer>(async (source) => `<svg>${source}</svg>`);
  const engine = diagramEngine(draw);
  expect(engine.peek('a')).toBeUndefined();
  // Two diagrams asking at once share one drawing.
  const [first, second] = await Promise.all([engine.draw('a'), engine.draw('a')]);
  expect(first).toBe('<svg>a</svg>');
  expect(second).toBe('<svg>a</svg>');
  expect(engine.peek('a')).toBe('<svg>a</svg>');
  await engine.draw('a');
  expect(draw).toHaveBeenCalledTimes(1);
});

test('a source the engine can’t draw is kept as `null`', async () => {
  const engine = diagramEngine(async () => null);
  expect(await engine.draw('nonsense')).toBeNull();
  expect(engine.peek('nonsense')).toBeNull();
});

test('two engines share no drawings', async () => {
  const one = diagramEngine(svgOf);
  const other = diagramEngine(svgOf);
  await one.draw('a');
  expect(one.peek('a')).toBe('<svg>a</svg>');
  expect(other.peek('a')).toBeUndefined();
});

test('an engine keeps its last `size` drawings, the least recently used dropped first', async () => {
  const engine = diagramEngine(svgOf, {size: 2});
  await engine.draw('a');
  await engine.draw('b');
  // Peeking at `a` makes it the most recent, so `b` goes when `c` comes.
  engine.peek('a');
  await engine.draw('c');
  expect(engine.peek('a')).toBe('<svg>a</svg>');
  expect(engine.peek('b')).toBeUndefined();
  expect(engine.peek('c')).toBe('<svg>c</svg>');
});

/** An engine's way to make a result for a key, and to peek at it. */
interface Keeping {
  readonly make: (key: string) => Promise<unknown>;
  readonly peek: (key: string) => unknown;
}

function highlighting(): Keeping {
  const engine = highlighterEngine<string>(async (code) => code);
  return {make: (key) => engine.highlight(key, 'js'), peek: (key) => engine.peek(key, 'js')};
}

function drawing(): Keeping {
  const engine = diagramEngine(async (source) => `<svg>${source}</svg>`);
  return {make: (key) => engine.draw(key), peek: (key) => engine.peek(key)};
}

test.each([
  ['a highlighter engine', 64, highlighting],
  ['a diagram engine', 256, drawing],
])('%s keeps its last %i results by default', async (_, size, keeping) => {
  const {make, peek} = keeping();
  for (let index = 0; index <= size; index++) await make(`${index}`);
  // One more than it keeps: the first made goes, the second stays.
  expect(peek('0')).toBeUndefined();
  expect(peek('1')).not.toBeUndefined();
});

test.each([
  ['a column of 300 pixels', 300, {maxWidth: 240}],
  ['one just below the breakpoint', 639, {maxWidth: 560}],
  ['one at the breakpoint', 640, {maxWidth: 640}],
  ['one narrower than a step', 50, {maxWidth: 80}],
  ['none measured', 0, {}],
  ['none known', undefined, {}],
])('a diagram engine draws for %s in the step it reaches', async (_, maxWidth, fit) => {
  const drawer = vi.fn<DiagramDrawer>(async (source) => `<svg>${source}</svg>`);
  await diagramEngine(drawer).draw('a', {maxWidth});
  expect(drawer).toHaveBeenCalledWith('a', fit);
});

test('a diagram engine draws a source once for each step of width, at most', async () => {
  const drawer = vi.fn<DiagramDrawer>(async (source) => `<svg>${source}</svg>`);
  const engine = diagramEngine(drawer);
  // 200 widths, from 300 to 1295 pixels: 14 steps, from 240 to 1280.
  for (let width = 300; width < 1300; width += 5) await engine.draw('a', {maxWidth: width});
  expect(drawer).toHaveBeenCalledTimes(14);
  expect(engine.peek('a', {maxWidth: 1000})).toBe('<svg>a</svg>');
  expect(engine.peek('a')).toBeUndefined();
});

test('an engine of size 0 keeps nothing, and a size must be a whole number', async () => {
  const engine = diagramEngine(svgOf, {size: 0});
  await engine.draw('a');
  expect(engine.peek('a')).toBeUndefined();
  expect(() => diagramEngine(svgOf, {size: -1})).toThrow(RangeError);
  expect(() => diagramEngine(svgOf, {size: 1.5})).toThrow(RangeError);
});

test('a failed drawing isn’t kept: the next request draws again', async () => {
  const failure = new Error('offline');
  const draw = vi.fn<DiagramDrawer>().mockRejectedValueOnce(failure).mockResolvedValue('<svg/>');
  const engine = diagramEngine(draw);
  await expect(engine.draw('a')).rejects.toBe(failure);
  expect(engine.peek('a')).toBeUndefined();
  expect(await engine.draw('a')).toBe('<svg/>');
});

test('a drawer that throws at once gives a rejected drawing', async () => {
  const failure = new Error('broken');
  const engine = diagramEngine(() => {
    throw failure;
  });
  await expect(engine.draw('a')).rejects.toBe(failure);
});

test('a math engine loads its renderer once, then draws at once', async () => {
  const render = vi.fn<MathRenderer>((tex, layout) => `<b>${layout}:${tex}</b>`);
  const load = vi.fn<() => Promise<MathRenderer>>(async () => render);
  const engine = mathEngine(load);
  expect(engine.peek('x', 'inline')).toBeUndefined();
  expect(load).not.toHaveBeenCalled();
  const [first] = await Promise.all([engine.draw('x', 'inline'), engine.draw('y', 'display')]);
  expect(first).toBe('<b>inline:x</b>');
  expect(engine.peek('y', 'display')).toBe('<b>display:y</b>');
  expect(load).toHaveBeenCalledTimes(1);
  // It keeps the renderer, not the drawings.
  expect(mathEngine(load).peek('x', 'inline')).toBeUndefined();
});

test('a math engine whose load failed loads again for the next formula', async () => {
  const failure = new Error('offline');
  const load = vi
    .fn<() => Promise<MathRenderer>>()
    .mockRejectedValueOnce(failure)
    .mockResolvedValue(() => '<b/>');
  const engine = mathEngine(load);
  await expect(engine.draw('x', 'inline')).rejects.toBe(failure);
  expect(await engine.draw('x', 'inline')).toBe('<b/>');
  expect(load).toHaveBeenCalledTimes(2);
});

test('a highlighter engine keeps finished code’s lines, not drafts', async () => {
  const highlighter = vi.fn<Highlighter<string>>(async (code, language) => `${language}:${code}`);
  const engine = highlighterEngine(highlighter);
  expect(await engine.draft('a', 'js')).toBe('js:a');
  expect(engine.peek('a', 'js')).toBeUndefined();
  expect(await engine.highlight('a', 'js')).toBe('js:a');
  expect(engine.peek('a', 'js')).toBe('js:a');
  // Another language is other lines, even where the language and code run together the same.
  expect(engine.peek('a', 'j')).toBeUndefined();
  expect(engine.peek('sa', 'j')).toBeUndefined();
  await engine.highlight('a', 'js');
  expect(highlighter).toHaveBeenCalledTimes(2);
});
