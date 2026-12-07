import {kept, type EngineOptions} from './kept.ts';

/**
 * Colors code by its language: resolves to its colored lines, or `null` for code it can't color,
 * such as an unknown language. Elanor's `CodeHighlighter` is one.
 */
export type Highlighter<Lines> = (code: string, language: string) => Promise<Lines | null>;

/** Colors code: `CodeBlock` takes one. Make it with `highlighterEngine`. */
export interface HighlighterEngine<Lines> {
  /** Colors finished code and keeps its lines. */
  readonly highlight: (code: string, language: string) => Promise<Lines | null>;
  /** Colors code still being written, without keeping its lines: the next line replaces them. */
  readonly draft: (code: string, language: string) => Promise<Lines | null>;
  /** The lines of finished code colored before, `null` if it couldn't be, `undefined` if not yet. */
  readonly peek: (code: string, language: string) => Lines | null | undefined;
}

// The language's length first, so that no language and code give the key of another pair.
const codeKey = (code: string, language: string) => `${language.length}:${language}${code}`;

/**
 * A highlighter engine that colors with `highlighter` and keeps the lines of finished code, so a
 * block colored before shows its colors at once, also on mount. Each engine keeps its own: make one
 * for each app, or each request on a server.
 */
export function highlighterEngine<Lines>(
  highlighter: Highlighter<Lines>,
  options?: EngineOptions,
): HighlighterEngine<Lines> {
  const colored = kept<Lines>(options);
  return {
    highlight: (code, language) =>
      colored.get(codeKey(code, language), () => highlighter(code, language)),
    draft: highlighter,
    peek: (code, language) => colored.peek(codeKey(code, language)),
  };
}
