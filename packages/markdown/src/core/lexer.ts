// marked's lexer as Elanor reads Markdown: GFM with Elanor's rules, within the limits of limits.ts.
import {Lexer, Marked, type MarkedExtension, type Token, type TokensList, Tokenizer} from 'marked';
import markedCjkFriendly from 'marked-cjk-friendly';

import {cjkAutolinks} from './cjk.ts';
import {
  maxAddressLength,
  maxInlineLength,
  maxInlineNesting,
  maxNesting,
  maxQuoteLength,
} from './limits.ts';
import {mathRules} from './math.ts';
import {strictStrikethrough} from './strikethrough.ts';

/** marked's rules held to the limits of limits.ts. */
const boundedRules: MarkedExtension = {
  tokenizer: {
    blockquote(source) {
      if (source.length <= maxQuoteLength) return false;
      const lineBreak = source.lastIndexOf('\n', maxQuoteLength);
      return Tokenizer.prototype.blockquote.call(
        this,
        source.slice(0, lineBreak < 0 ? maxQuoteLength : lineBreak),
      );
    },
    url(source) {
      const address = this.rules.inline.url.exec(source)?.[0];
      return address !== undefined && address.length > maxAddressLength ? undefined : false;
    },
  },
};

// Formulas, CJK-friendly emphasis (marked-cjk-friendly, whose own strikethrough rule the strict one
// after it replaces), and web addresses that end at CJK punctuation. `boundedRules` come last, so
// they run first.
const markdown = new Marked(
  {gfm: true},
  mathRules,
  markedCjkFriendly(),
  strictStrikethrough,
  cjkAutolinks,
  boundedRules,
);

const textAsWritten = (source: string): Token => ({type: 'text', raw: source, text: source});

/** `source` as a paragraph of text as written, without reading its Markdown. */
const asWritten = (source: string): Token => ({
  type: 'paragraph',
  raw: source,
  text: source,
  tokens: [textAsWritten(source)],
});

/**
 * marked's lexer, reading quotes and lists only `maxNesting` deep, emphasis and links only
 * `maxInlineNesting` deep, and no more than `maxInlineLength` characters of a paragraph.
 */
class BoundedLexer extends Lexer {
  #nesting = 0;
  #inlineNesting = 0;

  override blockTokens(src: string, tokens?: Token[], lastParagraphClipped?: boolean): Token[];
  override blockTokens(
    src: string,
    tokens?: TokensList,
    lastParagraphClipped?: boolean,
  ): TokensList;
  override blockTokens(
    src: string,
    tokens: Token[] = [],
    lastParagraphClipped = false,
  ): Token[] | TokensList {
    if (this.#nesting >= maxNesting) {
      tokens.push(asWritten(src));
      return tokens;
    }
    this.#nesting++;
    try {
      return super.blockTokens(src, tokens, lastParagraphClipped);
    } finally {
      this.#nesting--;
    }
  }

  override inlineTokens(src: string, tokens: Token[] = []): Token[] {
    if (src.length > maxInlineLength || this.#inlineNesting >= maxInlineNesting) {
      tokens.push(textAsWritten(src));
      return tokens;
    }
    this.#inlineNesting++;
    try {
      return super.inlineTokens(src, tokens);
    } finally {
      this.#inlineNesting--;
    }
  }
}

/** `text`'s tokens. `breaks`: a single line break in a paragraph breaks the line. */
export function lex(text: string, breaks: boolean): Token[] {
  return new BoundedLexer({...markdown.defaults, breaks}).lex(text);
}
