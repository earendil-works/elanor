import type {Theme} from '@pierre/highlights';

import {
  loadedOnce,
  maxHighlightedLineLength,
  type CodeHighlighter,
  type CodeLines,
} from './highlighter.ts';

export type {CodeHighlighter, CodeLines, CodeToken} from './highlighter.ts';

/**
 * A Highlights theme whose colors are the `semantic.color.text.code` tokens, like the Shiki
 * theme. Highlights accepts only literal colors in a theme, so this one is a palette: each syntax
 * scope names the token it uses, and the highlighter writes `var(--semantic-color-text-code-…)`.
 * Unlisted scopes inherit from their parent scope, then use the plain code color.
 */
const theme = {
  name: 'elanor',
  appearance: 'light',
  cssVariables: {
    prefix: '--semantic-color-text-code-',
    defaults: {foreground: 'var(--semantic-color-text-code)'},
  },
  style: {
    syntax: {
      comment: 'comment',
      punctuation: 'punctuation',
      operator: 'punctuation',
      keyword: 'keyword',
      tag: 'keyword',
      'variable.special': 'keyword',
      function: 'function',
      variable: 'variable',
      property: 'variable',
      attribute: 'variable',
      string: 'string',
      'string.escape': 'number',
      number: 'number',
      boolean: 'number',
      constant: 'number',
      type: 'type',
      constructor: 'type',
      namespace: 'type',
    },
  },
} satisfies Theme;

export default theme;

/** The options `highlightsHighlighter` gives Highlights' `codeToTokens`. */
export interface HighlightsTokensOptions<Language extends string> {
  readonly lang: Language;
  readonly theme: typeof theme;
  readonly tokenizeMaxLineLength: number;
}

/** What `highlightsHighlighter` uses of Highlights: its main module. Tested with Highlights 0.6. */
export interface Highlights<Language extends string> {
  readonly codeToTokens: (
    code: string,
    options: HighlightsTokensOptions<Language>,
  ) => {readonly tokens: CodeLines};
}

/**
 * A highlighter coloring `languages` with Highlights and this theme. `load` loads Highlights when
 * code first needs it, such as `() => import('@pierre/highlights')`; code in another language
 * resolves to `null`. Lines past 1,000 characters stay plain.
 */
export function highlightsHighlighter<Language extends string>(
  load: () => Promise<Highlights<Language>>,
  languages: readonly NoInfer<Language>[],
): CodeHighlighter {
  const highlights = loadedOnce(load);
  return async (code, language) => {
    const lang = languages.find((name) => name === language);
    if (lang === undefined) return null;
    return (await highlights()).codeToTokens(code, {
      lang,
      theme,
      tokenizeMaxLineLength: maxHighlightedLineLength,
    }).tokens;
  };
}
