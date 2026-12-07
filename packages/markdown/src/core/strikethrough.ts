// Strikethrough needs two tildes on each side, so a single tilde (`20~25`, `~5 min`) stays text. GFM
// also strikes with one. Ported from pi's terminal Markdown (packages/tui/src/components/markdown.ts).
import type {MarkedExtension} from 'marked';

import {maxStrikethroughLength} from './limits.ts';

// `~~`, then text that neither starts nor ends with a space or a tilde, then `~~` not followed by
// another tilde.
const strict = /^(~~)(?=[^\s~])((?:\\.|[^\\])*?(?:\\.|[^\s~\\]))\1(?=[^~]|$)/;

export const strictStrikethrough: MarkedExtension = {
  tokenizer: {
    // `undefined`, not `false`: `false` would hand the text to GFM's own rule.
    // Searched only `maxStrikethroughLength` characters ahead: a text of openings without a closing
    // `~~` would take time in the square of its length.
    del(source) {
      const match = strict.exec(source.slice(0, maxStrikethroughLength + 4));
      const text = match?.[2];
      if (match === null || text === undefined || source[match[0].length] === '~') return undefined;
      return {type: 'del', raw: match[0], text, tokens: this.lexer.inlineTokens(text)};
    },
  },
};
