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

/** Fields common to Shiki grammar states at the end of a code block. */
export interface ShikiGrammarState {
  readonly lang: string;
  readonly theme: string;
}

/** Options for Shiki's `codeToTokens`. Pass `grammarState` to resume after a previous block. */
export interface ShikiTokensOptions<Language extends string, State = ShikiGrammarState> {
  readonly lang: Language;
  readonly theme: typeof theme;
  readonly tokenizeMaxLineLength: number;
  readonly grammarState?: State;
}

/** Methods the adapter calls on a Shiki highlighter. `State` defaults to `ShikiGrammarState`. */
export interface ShikiHighlighter<Language extends string, State = ShikiGrammarState> {
  readonly loadLanguage: (language: Language) => Promise<void>;
  readonly codeToTokens: (
    code: string,
    options: ShikiTokensOptions<Language, State>,
  ) => {readonly tokens: CodeLines; readonly grammarState?: State | undefined};
}

/** Start with the Elanor theme and load each language on demand. */
export interface ShikiHighlighterOptions {
  readonly themes: [typeof theme];
  readonly langs: [];
}

/** A Shiki bundle such as `shiki` or `shiki/bundle/web`. Tested with Shiki 4. */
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
 * Creates a highlighter that loads a Shiki bundle on the first exact match in `languages`.
 * Pass a loader such as `() => import('shiki/bundle/web')`. Shiki loads each language on demand.
 * Unlisted names resolve to `null`. Lines longer than 1,000 characters stay plain.
 *
 * Reuse the highlighter for streaming code. When you append whole lines to a recent block,
 * Shiki can resume from its saved grammar state and tokenize only the new lines.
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
