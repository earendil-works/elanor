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

/** Shiki's `GrammarState`, where its grammar is at the end of some code: the part a type names. */
export interface ShikiGrammarState {
  readonly lang: string;
  readonly theme: string;
}

/**
 * The options `shikiHighlighter` gives Shiki's `codeToTokens`. `grammarState`: where the grammar is
 * at the end of the code before this, to tokenize from there.
 */
export interface ShikiTokensOptions<Language extends string, State = ShikiGrammarState> {
  readonly lang: Language;
  readonly theme: typeof theme;
  readonly tokenizeMaxLineLength: number;
  readonly grammarState?: State;
}

/** What `shikiHighlighter` uses of a Shiki highlighter. `State`: Shiki's `GrammarState`. */
export interface ShikiHighlighter<Language extends string, State = ShikiGrammarState> {
  readonly loadLanguage: (language: Language) => Promise<void>;
  readonly codeToTokens: (
    code: string,
    options: ShikiTokensOptions<Language, State>,
  ) => {readonly tokens: CodeLines; readonly grammarState?: State | undefined};
}

/** The options `shikiHighlighter` creates its Shiki highlighter with: this theme, no language yet. */
export interface ShikiHighlighterOptions {
  readonly themes: [typeof theme];
  readonly langs: [];
}

/** What `shikiHighlighter` uses of Shiki: a bundle, such as `shiki` or `shiki/bundle/web`. Tested with Shiki 4. */
export interface Shiki<Language extends string, State = ShikiGrammarState> {
  readonly createHighlighter: (
    options: ShikiHighlighterOptions,
  ) => Promise<ShikiHighlighter<Language, State>>;
}

/** Code colored before, its lines and where the grammar was at its end. */
interface Colored<State> {
  readonly language: string;
  readonly code: string;
  readonly lines: CodeLines;
  readonly state: State | undefined;
}

/** How much code colored before the highlighter keeps to go on from: a few blocks being written. */
const kept = 8;

/**
 * A highlighter coloring `languages` with Shiki and this theme. `load` loads a Shiki bundle when
 * code first needs it, such as `() => import('shiki/bundle/web')`; the highlighter loads each
 * language when code in it first comes. Code in another language resolves to `null`. Lines past
 * 1,000 characters stay plain.
 *
 * Code that goes on from code it colored lately, such as a block being written, colors from where
 * that code ended: only its new lines tokenize.
 */
export function shikiHighlighter<Language extends string, State>(
  load: () => Promise<Shiki<Language, State>>,
  languages: readonly NoInfer<Language>[],
): CodeHighlighter {
  const shiki = loadedOnce(async () =>
    (await load()).createHighlighter({themes: [theme], langs: []}),
  );
  const recent: Colored<State>[] = [];
  return async (code, language) => {
    const lang = languages.find((name) => name === language);
    if (lang === undefined) return null;
    const highlighter = await shiki();
    await highlighter.loadLanguage(lang);
    // The longest code colored lately that this code goes on from, line by line.
    let before: Colored<State> | undefined;
    for (const colored of recent) {
      const goesOn =
        colored.code === code ||
        (colored.state !== undefined &&
          code.startsWith(colored.code) &&
          code[colored.code.length] === '\n');
      if (colored.language === lang && goesOn && colored.code.length >= (before?.code.length ?? -1))
        before = colored;
    }
    if (before?.code === code) return before.lines;
    const rest = before === undefined ? code : code.slice(before.code.length + 1);
    const options = {lang, theme, tokenizeMaxLineLength: maxHighlightedLineLength};
    const {tokens, grammarState} = highlighter.codeToTokens(
      rest,
      before?.state === undefined ? options : {...options, grammarState: before.state},
    );
    const lines = before === undefined ? tokens : [...before.lines, ...tokens];
    recent.push({language: lang, code, lines, state: grammarState});
    if (recent.length > kept) recent.shift();
    return lines;
  };
}
