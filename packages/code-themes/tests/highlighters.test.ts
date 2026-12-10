// The highlighters next to each theme, against the Shiki and Highlights the package is tested with:
// they color the languages they're given with the theme's tokens, and only those.
import {describe, expect, it, vi} from 'vitest';

import type {CodeLines} from '../src/highlighter.ts';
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

describe('Shiki, for code that goes on', () => {
  const written = `/* A comment
   over lines */
const greeting = \`Hello,
\${name}\`;
function answer() {
  return 42; // the answer
}`;
  const lines = written.split('\n');
  const colors = (colored: CodeLines | null) =>
    colored?.map((line) => line.map(({content, color}) => ({content, color})));

  /** Shiki, telling which code it tokenizes. */
  async function shikiTelling(tokenized: string[]) {
    const shiki = await import('shiki/bundle/web');
    return {
      createHighlighter: async (options: Parameters<typeof shiki.createHighlighter>[0]) => {
        const highlighter = await shiki.createHighlighter(options);
        return {
          loadLanguage: highlighter.loadLanguage,
          codeToTokens: (...[code, tokensOptions]: Parameters<typeof highlighter.codeToTokens>) => {
            tokenized.push(code);
            return highlighter.codeToTokens(code, tokensOptions);
          },
        };
      },
    };
  }

  it('colors it line by line as it colors it whole, tokenizing only the new lines', async () => {
    const tokenized: string[] = [];
    const streamed = shikiHighlighter(() => shikiTelling(tokenized), ['tsx']);
    let colored: CodeLines | null = null;
    for (let count = 1; count <= lines.length; count++) {
      colored = await streamed(lines.slice(0, count).join('\n'), 'tsx');
    }
    const whole = await shikiHighlighter(() => import('shiki/bundle/web'), ['tsx'])(written, 'tsx');
    expect(colors(colored)).toEqual(colors(whole));
    expect(tokenized).toEqual(lines);
  });

  it('colors code again from the start when it changed', async () => {
    const tokenized: string[] = [];
    const highlighter = shikiHighlighter(() => shikiTelling(tokenized), ['tsx', 'css']);
    await highlighter('let a = 1;', 'tsx');
    await highlighter('let b = 1;\nlet c;', 'tsx');
    await highlighter('let a = 1;\na {}', 'css');
    await highlighter('let a = 1;', 'tsx');
    expect(tokenized).toEqual(['let a = 1;', 'let b = 1;\nlet c;', 'let a = 1;\na {}']);
  });
});
