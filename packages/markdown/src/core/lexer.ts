// marked's lexer as Elanor reads Markdown: GFM with Elanor's rules, within the limits of limits.ts.
import {Lexer, Marked, type Token, type TokensList} from 'marked';
import markedCjkFriendly from 'marked-cjk-friendly';

import {cjkAutolinks} from './cjk.ts';
import {maxInlineLength, maxInlineNesting, maxNesting} from './limits.ts';
import {mathExtensions} from './math.ts';
import {strictStrikethrough} from './strikethrough.ts';

// Formulas, CJK-friendly emphasis (marked-cjk-friendly, whose own strikethrough rule the strict one
// after it replaces), and web addresses that end at CJK punctuation.
const markdown = new Marked(
  {gfm: true},
  {extensions: mathExtensions},
  markedCjkFriendly(),
  strictStrikethrough,
  cjkAutolinks,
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
