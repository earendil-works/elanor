// Chinese, Japanese and Korean text: emphasis next to CJK punctuation (`**重要。**然后` is bold), and a
// web address that ends at CJK punctuation (in `https://example.com。后面`, the address is
// `https://example.com`; GFM ends it only at a space). Ported from pi's terminal Markdown
// (packages/tui/src/components/markdown.ts and src/utils.ts).
import {type MarkedExtension, Tokenizer} from 'marked';
import markedCjkFriendly from 'marked-cjk-friendly';

import {maxEmphasisLength} from './limits.ts';
import {searchBudget} from './search-budget.ts';

export const cjk =
  /[\p{Script_Extensions=Han}\p{Script_Extensions=Hiragana}\p{Script_Extensions=Katakana}\p{Script_Extensions=Hangul}\p{Script_Extensions=Bopomofo}]/u;

// CJK letters stay part of an address; punctuation in a CJK script, or full-width, ends it.
export const cjkPunctuation = new RegExp(
  `(?:(?=\\p{Punctuation})${cjk.source}|[，．：；！？（）［］｛｝“”‘’…—])`,
  'u',
);

export const cjkAutolinks: MarkedExtension = {
  tokenizer: {
    // Links written as `[…](…)` or `<…>` have their own rules and keep CJK punctuation.
    url(source) {
      const token = Tokenizer.prototype.url.call(this, source);
      const end = token?.raw.search(cjkPunctuation) ?? -1;
      return token === undefined || end < 0
        ? token
        : Tokenizer.prototype.url.call(this, token.raw.slice(0, end));
    },
  },
};

// marked-cjk-friendly's emphasis rule alone: its strikethrough rule would strike single tildes.
const cjkEmStrong = markedCjkFriendly().tokenizer?.emStrong;
if (cjkEmStrong === undefined) throw new Error('marked-cjk-friendly has no emphasis rule');

/**
 * Emphasis next to CJK punctuation (`**重要。**然后`), as marked-cjk-friendly reads it, within
 * `maxEmphasisLength` characters.
 */
export const cjkEmphasis: MarkedExtension = {
  tokenizer: {
    // `maskedSource` is the paragraph, `source` its end from here: both are cut at the same place.
    // Only a delimiter run followed by something can open emphasis, and search the budget.
    emStrong(source, maskedSource, previousCharacter) {
      const opening = this.rules.inline.emStrongLDelim.exec(source);
      const budget = searchBudget(this.lexer);
      if (!opening?.slice(1).some(Boolean) || !budget.canSearch()) return undefined;
      const end = Math.min(source.length, maxEmphasisLength);
      const maskedEnd = maskedSource.length - source.length + end;
      const clipped = source.slice(0, end);
      const clippedMasked = maskedSource.slice(0, maskedEnd);
      const matched = cjkEmStrong.call(this, clipped, clippedMasked, previousCharacter);
      // `false` asks marked to fall back to its own rule; `undefined` means no match. Run the
      // fallback here, on the clipped source, so it stays within `maxEmphasisLength`.
      const token =
        matched === false
          ? Tokenizer.prototype.emStrong.call(this, clipped, clippedMasked, previousCharacter)
          : matched;
      budget.spend(token?.raw.length ?? end);
      return token ?? undefined;
    },
  },
};
