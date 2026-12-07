/** A run of code in one color, as Elanor's `CodeToken`. */
export interface CodeToken {
  readonly content: string;
  readonly color?: string | undefined;
}

/** The tokens of each line, as Elanor's `HighlightedLines`. */
export type CodeLines = readonly (readonly CodeToken[])[];

/**
 * Colors code by its language, or resolves to `null` for a language it doesn't color: Elanor's
 * `CodeHighlighter`, which `CodeSnippet`'s `useHighlightedCode` and Markdown's `highlighterEngine`
 * take.
 */
export type CodeHighlighter = (code: string, language: string) => Promise<CodeLines | null>;

/** Lines longer than this stay plain: tokenizing a long minified line would stall the page. */
export const maxHighlightedLineLength = 1000;

/** `load`'s result, loaded on first use and again after a failure. */
export function loadedOnce<Value>(load: () => Promise<Value>): () => Promise<Value> {
  let loading: Promise<Value> | undefined;
  return () => {
    if (loading !== undefined) return loading;
    const loadingNow = Promise.resolve().then(load);
    loading = loadingNow;
    loadingNow.catch(() => {
      // Whoever asked gets the failure; the next call loads again.
      if (loading === loadingNow) loading = undefined;
    });
    return loadingNow;
  };
}
