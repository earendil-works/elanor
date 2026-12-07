// Formulas in Markdown, as marked extensions: `$…$` and `\(…\)` in a line, `$$…$$` and `\[…\]` in a
// line or on lines of their own. A ```math block is a code block `parse` reads as a formula. Ported
// from pi's terminal Markdown (packages/tui/src/components/markdown.ts), without its pending
// formulas: in a finished text, an opening without its closing delimiter is text.
import type {TokenizerExtension} from 'marked';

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

const looksLikeFormula = (opening: string, tex: string) =>
  !opening.startsWith('\\') || texLike.test(tex);

/** A formula in a line, if `source` starts with one. */
function inlineMath(source: string): InlineMathToken | undefined {
  const delimiter = delimiters.find(({opening}) => source.startsWith(opening));
  if (delimiter === undefined) return undefined;
  const {opening, closing, layout} = delimiter;
  const end = closingIndex(source, closing, opening.length);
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

// The closing delimiter ends its line. A display formula has no blank line, and never spans a table:
// an opening without its closing delimiter would pair with a later formula's and swallow what's
// between.
const blockFormulas = [
  {opening: '$$', pattern: /^ {0,3}\$\$[ \t]*\n?((?:(?!\n[ \t]*\n)[\s\S])*?)\$\$[ \t]*(?:\n|$)/},
  {opening: '\\[', pattern: /^ {0,3}\\\[[ \t]*\n?((?:(?!\n[ \t]*\n)[\s\S])*?)\\\][ \t]*(?:\n|$)/},
];

function blockMath(source: string): BlockMathToken | undefined {
  for (const {opening, pattern} of blockFormulas) {
    const match = pattern.exec(source);
    const tex = match?.[1]?.trim();
    if (match === null || tex === undefined || tex === '' || hasTableStart(tex)) continue;
    if (looksLikeFormula(opening, tex)) return {type: 'blockMath', raw: match[0], tex};
  }
  return undefined;
}

export const mathExtensions: TokenizerExtension[] = [
  {
    name: 'blockMath',
    level: 'block',
    // Where a formula interrupts a paragraph: at a line's start. marked passes the source from its
    // second character, so its start is no line's start.
    start(source) {
      const match = /\n {0,3}(?:\$\$|\\\[)/.exec(source);
      return match === null ? undefined : match.index + 1;
    },
    tokenizer: blockMath,
  },
  {
    name: 'inlineMath',
    level: 'inline',
    start(source) {
      const indices = ['$', '\\(', '\\['].map((opening) => source.indexOf(opening));
      const first = Math.min(...indices.filter((index) => index >= 0));
      return Number.isFinite(first) ? first : undefined;
    },
    tokenizer: inlineMath,
  },
];
