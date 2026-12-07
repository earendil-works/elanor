// A web address written in CJK text ends at CJK punctuation: in `https://example.com。后面`, the
// address is `https://example.com`. GFM ends it only at a space. Ported from pi's terminal Markdown
// (packages/tui/src/components/markdown.ts and src/utils.ts).
import {type MarkedExtension, Tokenizer} from 'marked';

const cjk =
  /[\p{Script_Extensions=Han}\p{Script_Extensions=Hiragana}\p{Script_Extensions=Katakana}\p{Script_Extensions=Hangul}\p{Script_Extensions=Bopomofo}]/u;

// CJK letters stay part of an address; punctuation in a CJK script, or full-width, ends it.
const cjkPunctuation = new RegExp(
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
