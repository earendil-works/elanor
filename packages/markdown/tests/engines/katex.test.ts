// KaTeX through `katexMath`, against the KaTeX the package is tested with: what it draws, what it
// leaves as TeX, and what a formula can't reach.
import katex from 'katex';
import {afterEach, expect, test, vi} from 'vitest';

import {katexMath, type Katex} from '../../src/engines/index.ts';
import {katexMaxExpand, katexMaxSize} from '../../src/engines/katex.ts';

afterEach(() => {
  vi.restoreAllMocks();
});

const engine = () => katexMath(async () => katex);

test('a formula draws as KaTeX’s HTML and MathML', async () => {
  const markup = await engine().draw('x^2', 'inline');
  expect(markup).toMatch(/^<span class="katex"><span class="katex-mathml"><math /);
  expect(markup).toContain('<annotation encoding="application/x-tex">x^2</annotation>');
  expect(await engine().draw('x', 'display')).toMatch(/^<span class="katex-display">/);
});

test('TeX KaTeX can’t parse stays as written', async () => {
  expect(await engine().draw('\\frac{', 'inline')).toBeNull();
  expect(await engine().draw('\\notacommand', 'inline')).toBeNull();
});

test('a formula past the macro expansion cap stays as TeX', async () => {
  // Each macro doubles the one before: 2^20 expansions.
  const doubling = Array.from(
    {length: 20},
    (_, index) =>
      `\\def\\m${'a'.repeat(index + 1)}{\\m${'a'.repeat(index)}\\m${'a'.repeat(index)}}`,
  ).join('');
  expect(katexMaxExpand).toBe(1000);
  expect(await engine().draw(`\\def\\m{x}${doubling}\\m${'a'.repeat(20)}`, 'display')).toBeNull();
});

test('a size larger than the cap shrinks to it', async () => {
  const markup = (await engine().draw('\\rule{1000em}{1000em}', 'inline')) ?? '';
  const sizes = [
    ...markup.matchAll(/(?:width|height|border-right-width|border-top-width):\s*([\d.]+)em/g),
  ].map(([, size]) => Number(size));
  expect(sizes.length).toBeGreaterThan(0);
  expect(Math.max(...sizes)).toBeLessThanOrEqual(katexMaxSize);
});

test.each([
  '\\href{javascript:alert(1)}{x}',
  '\\href{https://example.com}{x}',
  '\\url{https://example.com}',
  '\\includegraphics{https://example.com/a.png}',
  '\\htmlClass{x}{y}',
  '\\htmlStyle{color:red}{y}',
  '\\htmlData{a=b}{y}',
  '\\htmlId{root}{y}',
])('a formula with a command that reaches outside it stays as TeX: %s', async (tex) => {
  expect(await engine().draw(tex, 'inline')).toBeNull();
});

test('an error that isn’t a parse error is thrown', async () => {
  const failure = new Error('broken');
  const broken: Katex = {
    version: katex.version,
    ParseError: katex.ParseError,
    renderToString: () => {
      throw failure;
    },
  };
  await expect(katexMath(async () => broken).draw('x', 'inline')).rejects.toBe(failure);
});

test('in development, another KaTeX version warns once', async () => {
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  await engine().draw('x', 'inline');
  expect(warn).not.toHaveBeenCalled();

  const other = katexMath(async () => ({...katex, version: '0.12.0'}));
  await Promise.all([other.draw('x', 'inline'), other.draw('y', 'inline')]);
  expect(warn).toHaveBeenCalledOnce();
  expect(warn.mock.calls[0]?.[0]).toContain('KaTeX 0.19, not 0.12.0');
});
