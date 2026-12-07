// The highlighters next to each theme, against the Shiki and Highlights the package is tested with:
// they color the languages they're given with the theme's tokens, and only those.
import {describe, expect, it, vi} from 'vitest';

import {highlightsHighlighter} from '../src/highlights.ts';
import {shikiHighlighter} from '../src/shiki.ts';

const code = 'const answer = 42; // the answer';

describe.each([
  ['Shiki', () => shikiHighlighter(() => import('shiki/bundle/web'), ['tsx', 'css'])],
  ['Highlights', () => highlightsHighlighter(() => import('@pierre/highlights'), ['tsx', 'css'])],
])('%s', (_, create) => {
  it('colors code in its languages with the code syntax tokens', async () => {
    const lines = (await create()(code, 'tsx')) ?? [];
    expect(
      lines
        .flat()
        .map((token) => token.content)
        .join(''),
    ).toBe(code);
    expect(lines.flat().map((token) => token.color)).toContain(
      'var(--semantic-color-text-code-keyword)',
    );
  });

  it('leaves code in other languages to show plain', async () => {
    expect(await create()(code, 'python')).toBeNull();
  });

  it('leaves a line past 1,000 characters plain', async () => {
    const long = `const x = "${'a'.repeat(1200)}";`;
    const [line = []] = (await create()(long, 'tsx')) ?? [];
    expect(line.map((token) => token.content).join('')).toBe(long);
    expect(line.length).toBeLessThanOrEqual(2);
  });
});

it('loads the library once, and again after a failure', async () => {
  const shiki = await import('shiki/bundle/web');
  const load = vi
    .fn<() => Promise<typeof shiki>>()
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValue(shiki);
  const highlighter = shikiHighlighter(load, ['tsx']);
  await expect(highlighter(code, 'tsx')).rejects.toThrow('offline');
  await Promise.all([highlighter(code, 'tsx'), highlighter('let a = 1;', 'tsx')]);
  expect(load).toHaveBeenCalledTimes(2);
});
