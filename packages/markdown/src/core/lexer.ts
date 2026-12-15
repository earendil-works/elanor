// marked's lexer as Elanor reads Markdown: GFM with Elanor's rules, within the limits of limits.ts.
import {
  Lexer,
  type Links,
  Marked,
  type MarkedExtension,
  type MarkedToken,
  type Token,
  type TokensList,
  Tokenizer,
} from 'marked';

import {cjkAutolinks, cjkEmphasis} from './cjk.ts';
import type {Defined} from './definitions.ts';
import {delimiterRow} from './delimiter-row.ts';
import {
  maxAddressLength,
  maxEmailLocalLength,
  maxInlineLength,
  maxInlineNesting,
  maxNesting,
  maxQuoteLength,
  maxTableCells,
  maxTableColumns,
} from './limits.ts';
import {type BlockMathToken, type InlineMathToken, mathRules} from './math.ts';
import {type FileReferenceToken, type MentionToken, referenceRules} from './mentions.ts';
import {SearchBudget} from './search-budget.ts';
import {strictStrikethrough} from './strikethrough.ts';
import {textRules} from './text-rule.ts';

const webAddressStart = /^(?:https?:\/\/|ftp:\/\/|www\.|mailto:|xmpp:)/i;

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
    // A table's rows each make as many cells as its header has: at most `maxTableColumns` columns and
    // `maxTableCells` cells, the rows past them text as written.
    table(source) {
      const headerEnd = source.indexOf('\n');
      if (headerEnd < 0) return false;
      const delimiterEnd = source.indexOf('\n', headerEnd + 1);
      const delimiter = source.slice(headerEnd + 1, delimiterEnd < 0 ? undefined : delimiterEnd);
      if (!delimiterRow.test(delimiter)) return false;
      // In a delimiter row, each column is a run of dashes.
      const columns = delimiter.match(/-+/g)?.length ?? 0;
      if (columns > maxTableColumns) return undefined;
      // The end of the last row within `maxTableCells`, or of the table, should it end first.
      let end = delimiterEnd;
      for (let row = 1; row < Math.floor(maxTableCells / columns); row++) {
        if (end < 0 || source.charCodeAt(end + 1) === 10) return false;
        end = source.indexOf('\n', end + 1);
      }
      return end < 0 ? false : Tokenizer.prototype.table.call(this, source.slice(0, end + 1));
    },
    // Text up to where the changed text rule ends it: marked's rule for the options, as its lexer
    // picks `inline.breaks` or `inline.gfm`.
    inlineText(source) {
      const rule = this.options.breaks === true ? textRules.breaks : textRules.gfm;
      const text = rule.exec(source)?.[0];
      return text === undefined ? undefined : Tokenizer.prototype.inlineText.call(this, text);
    },
    // marked's rule looks for an email address's `@` to the end of a run of characters an address may
    // have: only an address with a scheme, or an `@` close ahead, is looked for.
    url(source) {
      if (
        !webAddressStart.test(source) &&
        !source.slice(0, maxEmailLocalLength + 1).includes('@')
      ) {
        return undefined;
      }
      const address = this.rules.inline.url.exec(source)?.[0];
      return address !== undefined && address.length > maxAddressLength ? undefined : false;
    },
  },
};

// Formulas, mentions and file references, CJK-friendly emphasis, strikethrough only between two
// tildes, and web addresses that end at CJK punctuation. `boundedRules` come last, so they run first.
const markdown = new Marked(
  {gfm: true},
  mathRules,
  {extensions: [referenceRules]},
  cjkEmphasis,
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
  /** The search budget of the paragraph it reads, which the rules that search ahead spend. */
  readonly searchBudget = new SearchBudget();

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
    if (this.#inlineNesting === 0) {
      this.searchBudget.start(src.length);
      // marked keeps an `<a>` left open in one block open in the next, where it makes no autolink:
      // each block reads alone, as it does while the text streams in.
      this.state.inLink = false;
    }
    this.#inlineNesting++;
    try {
      return super.inlineTokens(src, tokens);
    } finally {
      this.#inlineNesting--;
    }
  }
}

/**
 * `text`'s tokens. `breaks`: a single line break in a paragraph breaks the line. `links`: the link
 * reference definitions its references find; without them, its own, as marked adds them.
 */
export function lex(text: string, breaks: boolean, links?: Links): Token[] {
  const lexer = new BoundedLexer({...markdown.defaults, breaks});
  if (links !== undefined) lexer.tokens.links = links;
  return lexer.lex(text);
}

/**
 * `text`'s top-level blocks' tokens, without reading their inline content. `kept` gets each link
 * reference definition marked keeps, a label's first, with the index of the token that holds it:
 * marked keeps a nested list item's before it reads the item's later lines, where a title may be.
 */
export function lexBlocks(text: string, kept?: (defined: Defined, token: number) => void): Token[] {
  const lexer = new BoundedLexer(markdown.defaults);
  const tokens: Token[] = [];
  if (kept !== undefined) {
    lexer.tokens.links = new Proxy<Links>(Object.create(null), {
      set: (links, label: string, {href, title}: Links[string]) => {
        kept([label, {href, title: title ?? null}], tokens.length);
        return Reflect.set(links, label, {href, title});
      },
    });
  }
  return lexer.blockTokens(text, tokens);
}

/** The tokens `lex` and `lexBlocks` make. */
export type ElanorToken =
  | MarkedToken
  | BlockMathToken
  | InlineMathToken
  | MentionToken
  | FileReferenceToken;

export function known(token: Token): ElanorToken {
  // SAFETY: marked types tokens as its own or any extension's; the lexer has only the extensions
  // whose tokens `ElanorToken` lists, and makes only marked's own tokens itself.
  return token as ElanorToken;
}

/**
 * `text` with its line breaks as `\n`: `\r\n` and a lone `\r` too, as marked reads them. Normalised
 * prefixes stay prefixes: a `\r` at the end and the `\n` that follows it make one line break.
 */
export const normalizeLineBreaks = (text: string): string =>
  // `includes` finds no `\r` many times faster than the expression: `MarkdownBlocks` reads the
  // whole text at each update.
  text.includes('\r') ? text.replace(/\r\n?/g, '\n') : text;

/** `text`'s inline tokens, as a paragraph's, its references finding `links`. */
export function lexInline(text: string, links?: Links): Token[] {
  const lexer = new BoundedLexer(markdown.defaults);
  if (links !== undefined) lexer.tokens.links = links;
  return lexer.inlineTokens(text);
}
