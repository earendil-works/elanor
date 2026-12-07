import type {ThemeRegistration} from 'shiki';

import {
  loadedOnce,
  maxHighlightedLineLength,
  type CodeHighlighter,
  type CodeLines,
} from './highlighter.ts';

export type {CodeHighlighter, CodeLines, CodeToken} from './highlighter.ts';

/**
 * A Shiki theme whose colors are the `semantic.color.text.code` tokens on
 * `semantic.color.background.fill.secondary`, as CSS variables, so one theme
 * covers light and dark and every brand.
 */
const theme = {
  name: 'elanor',
  type: 'light',
  fg: 'var(--semantic-color-text-code)',
  bg: 'var(--semantic-color-background-fill-secondary)',
  tokenColors: [
    {
      settings: {
        foreground: 'var(--semantic-color-text-code)',
      },
    },
    {
      scope: ['comment', 'punctuation.definition.comment', 'string.comment'],
      settings: {
        foreground: 'var(--semantic-color-text-code-comment)',
      },
    },
    {
      scope: [
        'punctuation',
        'keyword.operator',
        'meta.brace',
        'punctuation.definition.tag',
        'punctuation.separator',
      ],
      settings: {
        foreground: 'var(--semantic-color-text-code-punctuation)',
      },
    },
    {
      scope: [
        'keyword',
        'storage',
        'storage.type',
        'storage.modifier',
        'variable.language',
        'entity.name.tag',
      ],
      settings: {
        foreground: 'var(--semantic-color-text-code-keyword)',
      },
    },
    {
      scope: ['entity.name.function', 'support.function', 'meta.function-call.generic'],
      settings: {
        foreground: 'var(--semantic-color-text-code-function)',
      },
    },
    {
      scope: [
        'variable',
        'variable.parameter',
        'variable.other',
        'meta.object-literal.key',
        'entity.other.attribute-name',
        'support.type.property-name',
        'entity.name.tag.yaml',
      ],
      settings: {
        foreground: 'var(--semantic-color-text-code-variable)',
      },
    },
    {
      scope: [
        'string',
        'string.regexp',
        'punctuation.definition.string',
        'punctuation.definition.template-expression',
      ],
      settings: {
        foreground: 'var(--semantic-color-text-code-string)',
      },
    },
    {
      scope: ['constant.numeric', 'constant.language', 'constant.character.escape'],
      settings: {
        foreground: 'var(--semantic-color-text-code-number)',
      },
    },
    {
      scope: [
        'entity.name.type',
        'entity.name.class',
        'entity.name.namespace',
        'entity.other.inherited-class',
        'support.type',
        'support.class',
      ],
      settings: {
        foreground: 'var(--semantic-color-text-code-type)',
      },
    },
  ],
} satisfies ThemeRegistration;

export default theme;

/** The options `shikiHighlighter` gives Shiki's `codeToTokensBase`. */
export interface ShikiTokensOptions<Language extends string> {
  readonly lang: Language;
  readonly theme: typeof theme;
  readonly tokenizeMaxLineLength: number;
}

/** What `shikiHighlighter` uses of a Shiki highlighter. */
export interface ShikiHighlighter<Language extends string> {
  readonly loadLanguage: (language: Language) => Promise<void>;
  readonly codeToTokensBase: (code: string, options: ShikiTokensOptions<Language>) => CodeLines;
}

/** The options `shikiHighlighter` creates its Shiki highlighter with: this theme, no language yet. */
export interface ShikiHighlighterOptions {
  readonly themes: [typeof theme];
  readonly langs: [];
}

/** What `shikiHighlighter` uses of Shiki: a bundle, such as `shiki` or `shiki/bundle/web`. Tested with Shiki 4. */
export interface Shiki<Language extends string> {
  readonly createHighlighter: (
    options: ShikiHighlighterOptions,
  ) => Promise<ShikiHighlighter<Language>>;
}

/**
 * A highlighter coloring `languages` with Shiki and this theme. `load` loads a Shiki bundle when
 * code first needs it, such as `() => import('shiki/bundle/web')`; the highlighter loads each
 * language when code in it first comes. Code in another language resolves to `null`. Lines past
 * 1,000 characters stay plain.
 */
export function shikiHighlighter<Language extends string>(
  load: () => Promise<Shiki<Language>>,
  languages: readonly NoInfer<Language>[],
): CodeHighlighter {
  const shiki = loadedOnce(async () =>
    (await load()).createHighlighter({themes: [theme], langs: []}),
  );
  return async (code, language) => {
    const lang = languages.find((name) => name === language);
    if (lang === undefined) return null;
    const highlighter = await shiki();
    await highlighter.loadLanguage(lang);
    return highlighter.codeToTokensBase(code, {
      lang,
      theme,
      tokenizeMaxLineLength: maxHighlightedLineLength,
    });
  };
}
