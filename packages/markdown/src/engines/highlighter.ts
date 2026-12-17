import {kept, type EngineOptions} from './kept.ts';

/**
 * Returns highlighted lines or `null` for unsupported code or languages. Accepts Elanor's
 * `CodeHighlighter`.
 */
export type Highlighter<Lines> = (code: string, language: string) => Promise<Lines | null>;

/** Syntax highlighter for `CodeBlock`. Create one with `highlighterEngine`. */
export interface HighlighterEngine<Lines> {
  /** Highlights a finished block and caches the result. */
  readonly highlight: (code: string, language: string) => Promise<Lines | null>;
  /** Highlights complete lines of a growing block without caching the result. */
  readonly draft: (code: string, language: string) => Promise<Lines | null>;
  /** Returns cached lines, `null` for unsupported code, or `undefined` before a result exists. */
  readonly peek: (code: string, language: string) => Lines | null | undefined;
}

/**
 * How many finished blocks a highlighter engine keeps by default: their colored lines weigh about
 * 68 KB for 30 lines with Shiki, so 64 weigh about 4 MB, and coloring one again takes about 4 ms.
 */
const highlightedBlocks = 64;

// The language's length first, so that no language and code give the key of another pair.
const codeKey = (code: string, language: string) => `${language.length}:${language}${code}`;

/**
 * Caches highlighted lines of finished blocks by code and language so they appear immediately on
 * mount. Create one engine per app or per server request.
 */
export function highlighterEngine<Lines>(
  highlighter: Highlighter<Lines>,
  options?: EngineOptions,
): HighlighterEngine<Lines> {
  const colored = kept<Lines>(options, highlightedBlocks);
  return {
    highlight: (code, language) =>
      colored.get(codeKey(code, language), () => highlighter(code, language)),
    draft: highlighter,
    peek: (code, language) => colored.peek(codeKey(code, language)),
  };
}
