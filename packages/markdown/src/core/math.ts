// Formulas in Markdown, as marked extensions: `$…$` and `\(…\)` in a line, `$$…$$` and `\[…\]` in a
// line or on lines of their own. A ```math block is a code block `parse` reads as a formula. Ported
// from pi's terminal Markdown (packages/tui/src/components/markdown.ts), without its pending
// formulas: in a finished text, an opening without its closing delimiter is text.
//
// Every search is bounded (limits.ts), so a text full of openings without closing delimiters takes
// time in proportion to its length.
import {type MarkedExtension, Tokenizer} from 'marked';

import {maxDisplayFormulaLength, maxInlineFormulaLength, maxParagraphLookahead} from './limits.ts';
import type {MathLayout} from './nodes.ts';

/** A formula on lines of its own. */
export type BlockMathToken = {type: 'blockMath'; raw: string; tex: string};

/** A formula in a line; `$$…$$` and `\[…\]` there are display formulas. */
export type InlineMathToken = {type: 'inlineMath'; raw: string; tex: string; layout: MathLayout};

function isEscaped(source: string, index: number): boolean {
  let backslashes = 0;
  for (let position = index - 1; source[position] === '\\'; position--) backslashes++;
  return backslashes % 2 === 1;
}

function closingIndex(source: string, closing: string, start: number): number {
  let index = source.indexOf(closing, start);
  while (index >= 0 && isEscaped(source, index)) index = source.indexOf(closing, index + 1);
  return index;
}

const delimiters = [
  {opening: '$$', closing: '$$', layout: 'display'},
  {opening: '\\(', closing: '\\)', layout: 'inline'},
  {opening: '\\[', closing: '\\]', layout: 'display'},
  {opening: '$', closing: '$', layout: 'inline'},
] as const;

/**
 * Whether `$tex$` followed by `after` is a price or a shell variable rather than a formula. Pandoc's
 * rule: no space inside the dollars, no digit after the closing one. pi's: no `$HOME/$USER`, no code.
 */
function notDollarMath(tex: string, after: string): boolean {
  return (
    /^\s|\s$/.test(tex) ||
    /^\d/.test(after) ||
    (/^[A-Z_][A-Z0-9_]*[^A-Za-z0-9_\s]?$/.test(tex) && /^[A-Za-z_]/.test(after)) ||
    tex.includes('`')
  );
}

// TeX has a letter, a digit or a command. Between `\(` and `\)` or `\[` and `\]`, anything else is
// CommonMark's escaped brackets: `\[\\\]` is `[\]`.
const texLike = /[\p{L}\p{N}]|\\[A-Za-z]/u;

/** Whether `tex` between a delimiter and its closing one is a formula. */
const looksLikeFormula = (delimiter: string, tex: string) =>
  !delimiter.startsWith('\\') || texLike.test(tex);

/** A formula in a line, if `source` starts with one. */
function inlineMath(source: string): InlineMathToken | undefined {
  const delimiter = delimiters.find(({opening}) => source.startsWith(opening));
  if (delimiter === undefined) return undefined;
  const {opening, closing, layout} = delimiter;
  const end = closingIndex(
    source.slice(0, opening.length + maxInlineFormulaLength + closing.length),
    closing,
    opening.length,
  );
  if (end < 0) return undefined;
  const tex = source.slice(opening.length, end);
  // A formula in a line stays on that line.
  if (tex.trim() === '' || tex.includes('\n')) return undefined;
  if (opening === '$' && notDollarMath(tex, source.slice(end + 1))) return undefined;
  if (!looksLikeFormula(opening, tex)) return undefined;
  return {type: 'inlineMath', raw: source.slice(0, end + closing.length), tex, layout};
}

const tableDelimiterRow = /^ {0,3}\|?[ \t]*:?-+:?[ \t]*(?:\|[ \t]*:?-+:?[ \t]*)*\|?[ \t]*$/;

/**
 * Whether `source` has a GFM table's header and delimiter rows. A pipe-free delimiter row needs a
 * pipe in the header: without one, it's a thematic break.
 */
function hasTableStart(source: string): boolean {
  const lines = source.split('\n');
  return lines.some((delimiterRow, index) => {
    const header = lines[index - 1];
    return (
      header !== undefined &&
      (delimiterRow.includes('|') || header.includes('|')) &&
      tableDelimiterRow.test(delimiterRow)
    );
  });
}

const blockOpenings = [
  {opening: /^ {0,3}\$\$/, closing: '$$'},
  {opening: /^ {0,3}\\\[/, closing: '\\]'},
];
const blankLine = /\n[ \t]*\n/;
const restOfLine = /[ \t]*(?:\n|$)/y;

/**
 * A formula on lines of its own, if `source` starts with one. Its closing delimiter ends a line. It
 * has no blank line and never spans a table: an opening without its closing delimiter would pair
 * with a later formula's and swallow what's between. The closing delimiter is looked for with
 * `indexOf`, not a regular expression, and only `maxDisplayFormulaLength` characters ahead: a text
 * of openings without one takes time in proportion to its length.
 */
function blockMath(source: string): BlockMathToken | undefined {
  for (const {opening, closing} of blockOpenings) {
    const start = opening.exec(source)?.[0].length;
    if (start === undefined) continue;
    const window = source.slice(0, maxDisplayFormulaLength);
    const blank = window.slice(start).search(blankLine);
    const end = blank < 0 ? window.length : start + blank;
    let index = window.indexOf(closing, start);
    while (index >= 0 && index < end) {
      restOfLine.lastIndex = index + closing.length;
      if (restOfLine.test(source)) {
        const tex = source.slice(start, index).trim();
        if (tex === '' || hasTableStart(tex) || !looksLikeFormula(closing, tex)) return undefined;
        return {type: 'blockMath', raw: source.slice(0, restOfLine.lastIndex), tex};
      }
      index = window.indexOf(closing, index + 1);
    }
  }
  return undefined;
}

const dollarStopping = new WeakMap<RegExp, RegExp>();

/**
 * marked's rule for text, stopping before a run of `$` as it stops before `*` or `[`. An extension's
 * `start` would do it, but marked calls that with the rest of the paragraph at every text token.
 */
function stoppingAtDollars(rule: RegExp): RegExp {
  const known = dollarStopping.get(rule);
  if (known !== undefined) return known;
  const stops = '(?=[\\\\<!\\[`*~_]';
  if (!rule.source.includes(stops)) throw new Error(`marked's text rule changed: ${rule.source}`);
  // Not before every `$` of a run: marked's rule looks for an email address at each stop.
  const patched = new RegExp(rule.source.replace(stops, `${stops}|(?<!\\$)\\$`), rule.flags);
  dollarStopping.set(rule, patched);
  return patched;
}

// The paragraph's end, or a line opening a display formula, which ends the paragraph too.
const paragraphEndOrFormula = /\n[ \t]*\n|\n {0,3}(\$\$|\\\[)/;

/**
 * Where a line opening a display formula interrupts the paragraph `source` starts with: the index of
 * the line break before it. Searched only `maxParagraphLookahead` characters ahead.
 */
function formulaLineBreak(source: string): number | undefined {
  const match = paragraphEndOrFormula.exec(source.slice(0, maxParagraphLookahead));
  return match === null || match[1] === undefined ? undefined : match.index;
}

export const mathRules: MarkedExtension = {
  extensions: [
    {
      name: 'blockMath',
      level: 'block',
      // marked passes the source from its second character on.
      start(source) {
        const lineBreak = formulaLineBreak(source);
        return lineBreak === undefined ? undefined : lineBreak + 1;
      },
      tokenizer: blockMath,
    },
    // Without a `start`: `inlineText` stops text at a `$`, and text stops at a backslash anyway.
    {name: 'inlineMath', level: 'inline', tokenizer: inlineMath},
  ],
  tokenizer: {
    // A setext heading's text is a paragraph's, which a formula's line interrupts. Without the cut,
    // marked would search past every such line to the end of the text, at every one.
    lheading(source) {
      const lineBreak = formulaLineBreak(source);
      return Tokenizer.prototype.lheading.call(
        this,
        lineBreak === undefined ? source : source.slice(0, lineBreak),
      );
    },
    // Text up to where marked's text rule ends it, or a `$`: there a formula may start.
    inlineText(source) {
      const text = stoppingAtDollars(this.rules.inline.text).exec(source)?.[0];
      return text === undefined ? undefined : Tokenizer.prototype.inlineText.call(this, text);
    },
  },
};
