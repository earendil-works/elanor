// The open rest of a text being written, repaired so Markdown's syntax never shows (the Text reveal
// spec): what's open is drawn as if closed, and what can't show in part is held back until it's
// complete. Only the block being written is repaired: the blocks before it in the open rest are
// complete, and a finished text is never repaired.
//
// Repairs only cut a tail off (held) or add closing markers (before the text's trailing spaces):
// the author's characters stay as written. Each search goes forward once, so a repair takes time in
// proportion to the block's length.
import {delimiterRow} from './delimiter-row.ts';
import {inlineTag} from './inline-tags.ts';
import {known, lexBlocks} from './lexer.ts';
import {displayFormulaLength, inlineFormulaLength} from './math.ts';

/**
 * `text`: the open rest of a text being written as it shows now. `held`: the end of the source held
 * back until more arrives.
 */
export interface RepairedEnd {
  readonly text: string;
  readonly held: string;
}

/**
 * The longest link text held back while its `]` hasn't arrived. Longer, or past a line break, the
 * `[` is taken as a bracket of the text, which shows.
 */
const maxHeldLinkText = 200;

/**
 * The block being written: where it starts, what it is (an indented code block is `indentedCode`),
 * and whether a blank line follows it, which completes it unless it ends in an open fence.
 */
interface WrittenBlock {
  readonly start: number;
  readonly kind: string;
  readonly blankAfter: boolean;
}

function lastBlock(source: string): WrittenBlock | null {
  let offset = 0;
  let last: {start: number; kind: string} | null = null;
  for (const token of lexBlocks(source).map(known)) {
    if (token.type !== 'space') {
      const indented = token.type === 'code' && token.codeBlockStyle === 'indented';
      last = {start: offset, kind: indented ? 'indentedCode' : token.type};
    }
    offset += token.raw.length;
  }
  if (last === null) return null;
  const block = source.slice(last.start);
  return {...last, blankAfter: /\n[ \t]*\n/.test(block.slice(block.trimEnd().length))};
}

const lineStartAt = (source: string, index: number) => source.lastIndexOf('\n', index - 1) + 1;

const containerMarkers = /^[ \t>]*(?:(?:[-*+]|\d{1,9}[.)])[ \t]+)?/;

/**
 * Where a fenced code block the block being written ends in, at any depth in quotes and lists, is
 * held from: its opening line until code comes after it, a ```mermaid or ```math block until it
 * closes, a closing fence half typed. `undefined`: the block doesn't end in an open fence; `null`:
 * it does, and nothing is held.
 */
function fenceHold(source: string, start: number): number | null | undefined {
  let fence: {marker: string; line: number; language: string; quoted: boolean} | undefined;
  let lineStart = start;
  for (const line of source.slice(start).split('\n')) {
    const content = line.replace(containerMarkers, '');
    if (fence === undefined) {
      const opening = /^(`{3,}|~{3,})[ \t]*([^\s`]*)[^`]*$/.exec(content);
      if (opening !== null) {
        const quoted = line.slice(0, line.length - content.length).includes('>');
        fence = {marker: opening[1] ?? '', line: lineStart, language: opening[2] ?? '', quoted};
      }
    } else {
      const closing = /^(`+|~+)[ \t]*$/.exec(content)?.[1];
      if (
        closing !== undefined &&
        closing[0] === fence.marker[0] &&
        closing.length >= fence.marker.length
      ) {
        fence = undefined;
      }
    }
    lineStart += line.length + 1;
  }
  if (fence === undefined) return undefined;
  // Only `mermaid` and `math` as written draw a diagram or a formula, as parse.ts reads them.
  const codeStart = source.indexOf('\n', fence.line) + 1;
  if (codeStart === 0 || /^(?:mermaid|math)$/.test(fence.language)) return fence.line;
  // `` ` `` or ``` `` ``` on a line of its own, at the end, may be the closing fence being typed.
  const lastLine = source.slice(source.lastIndexOf('\n') + 1);
  const partial = /^(`+|~+)[ \t]*$/.exec(lastLine.replace(containerMarkers, ''))?.[1];
  const codeEnd = partial?.[0] === fence.marker[0] ? source.length - lastLine.length : undefined;
  // Blank lines alone would show an empty block, which grows a line once code comes.
  const code = source.slice(codeStart, codeEnd ?? source.length);
  if ((fence.quoted ? /^[\s>]*$/ : /^\s*$/).test(code)) return fence.line;
  return codeEnd ?? null;
}

const quoteMarkers = /^[ \t>]*/;

/**
 * A table at the end of the block being written: none, its header until the row of dashes below it
 * is complete (held from `hold`), then its rows, each held until its line is.
 */
type TableEnd =
  | {readonly kind: 'none'}
  | {readonly kind: 'header'; readonly hold: number}
  | {readonly kind: 'rows'; readonly hold: number | undefined};

function tableEnd(source: string, start: number): TableEnd {
  const lines = source.slice(start).split('\n');
  const typed = lines.length - 1;
  const offsets: number[] = [];
  let offset = start;
  for (const line of lines) {
    offsets.push(offset);
    offset += line.length + 1;
  }
  // The lines that end the block and start with `|`, the line being typed among them.
  const last = lines[typed] === '' ? typed : typed + 1;
  let header = last;
  while (header > 0 && (lines[header - 1] ?? '').replace(quoteMarkers, '').startsWith('|'))
    header--;
  if (header === last) return {kind: 'none'};
  const delimiter = lines[header + 1] ?? '';
  if (header + 1 >= typed || !delimiterRow.test(delimiter.replace(quoteMarkers, ''))) {
    return {kind: 'header', hold: offsets[header] ?? start};
  }
  return {kind: 'rows', hold: lines[typed] === '' ? undefined : offsets[typed]};
}

/**
 * A line of only block markers (`- `, `1. `, `> `, `#`, `- [ ]`) or a thematic break being typed
 * (`--`): held until its first letter, or its line break.
 */
const markersOnly =
  /^(?:(?:[ \t]*(?:>|[-*+]|\d{1,9}[.)]|#{1,6}|\[[ xX]?\]?)(?=[ \t]|$))+|[ \t]*([-*_])(?:[ \t]*\1)*)[ \t]*$/;
/**
 * A link reference definition (`[r]: https://…`), in a quote or a list item too: until its line
 * ends, its references would link to half an address.
 */
const definition = /^[ \t>]*(?:(?:[-*+]|\d{1,9}[.)])[ \t]+)?\[[^\]\n]+\]:/;
/** A line under text that may become a setext heading's underline. */
const underline = /^ {0,3}(?:-+|=+)[ \t]*$/;

const whitespace = /\s/;
const letterOrDigit = /[\p{L}\p{N}]/u;
const letter = /\p{L}/u;

/**
 * Something opened and not closed yet: `unit`, `count` times, closes it. `opening`: how long its
 * opening is, from `position`.
 */
interface Opener {
  readonly unit: string;
  count: number;
  readonly position: number;
  readonly opening: number;
}

/** The first index of `needle` from `from` on, before `end`, or -1; remembering the last answer. */
function finder(source: string, needle: string, end: number): (from: number) => number {
  let found = -2;
  return (from) => {
    if (found === -1 || found >= from) return found;
    const index = source.indexOf(needle, from);
    found = index < 0 || index >= end ? -1 : index;
    return found;
  };
}

/** Where `source`'s list item being written starts within its block, or the block's start. */
function emphasisStart(source: string, start: number, end: number): number {
  const block = source.slice(start, end);
  const items = [...block.matchAll(/^[ \t>]*(?:[-*+]|\d{1,9}[.)])[ \t]/gm)];
  return start + (items.at(-1)?.index ?? 0);
}

interface Scan {
  /** Where the scan was held, if it was. */
  readonly hold: number | undefined;
  /** Where the text after the last code span, formula, link destination, tag or address starts. */
  readonly plainFrom: number;
  /** An inline code span opened and not closed: its backticks. */
  readonly code: Opener | undefined;
  /** Emphasis and strikethrough opened and not closed, the innermost last. */
  readonly openers: readonly Opener[];
}

/**
 * Reads the block being written, from `start` to `end`, for what's open: links and formulas to
 * hold, and code, emphasis and strikethrough to close (emphasis only from `emphasisFrom`, the list
 * item being written). Code spans, formulas, links' destinations, tags and web addresses are skipped.
 */
function scan(source: string, start: number, end: number, emphasisFrom: number): Scan {
  const openers: Opener[] = [];
  const brackets: number[] = [];
  const next = {
    parenthesis: finder(source, '\\)', end),
    bracket: finder(source, '\\]', end),
  };
  // Backtick runs, by length: a code span opened by `n` backticks closes at the next run of `n`.
  const runsOfLength = new Map<number, number[]>();
  for (const run of source.slice(start, end).matchAll(/`+/g)) {
    const positions = runsOfLength.get(run[0].length) ?? [];
    positions.push(start + run.index);
    runsOfLength.set(run[0].length, positions);
  }
  /** Where the run of `length` backticks after `from` starts, or -1. */
  const closingRun = (length: number, from: number): number => {
    const positions = runsOfLength.get(length) ?? [];
    let low = 0;
    let high = positions.length;
    while (low < high) {
      const middle = (low + high) >> 1;
      if ((positions[middle] ?? 0) <= from) low = middle + 1;
      else high = middle;
    }
    return positions[low] ?? -1;
  };

  // Whether only spaces come before each position on its line.
  const indented = new Uint8Array(end - start);
  for (let position = start, blank = true; position < end; position++) {
    indented[position - start] = blank ? 1 : 0;
    const character = source[position];
    blank = character === '\n' || (blank && (character === ' ' || character === '\t'));
  }

  // Where the text ends before the spaces at its end.
  const textEnd = start + source.slice(start, end).trimEnd().length;
  let plainFrom = start;
  let index = start;
  while (index < end) {
    const character = source[index] ?? '';
    const rest = source.slice(index, end);
    const atLineStart = indented[index - start] === 1;
    // A formula as the parser reads it: on lines of its own only from a line's start.
    const formula = () =>
      (atLineStart ? displayFormulaLength(rest) : 0) || inlineFormulaLength(rest);
    if (character === '\\') {
      const opening = source[index + 1];
      if (opening === '(' || opening === '[') {
        const length = formula();
        if (length > 0) {
          index += length;
          plainFrom = index;
          continue;
        }
        const closer = opening === '(' ? next.parenthesis(index + 2) : next.bracket(index + 2);
        if (closer < 0) return {hold: index, plainFrom, code: undefined, openers};
      }
      index += 2;
      continue;
    }
    if (character === '`') {
      // From here: after an escaped backtick, the rest of its run opens.
      const length = /^`+/.exec(rest)?.[0].length ?? 1;
      const close = closingRun(length, index);
      if (close < 0) {
        // Code inside a link's text being written: the link holds it.
        const bracket = heldBracket(source, brackets, end);
        return {
          hold: bracket,
          plainFrom,
          code:
            bracket === undefined
              ? {unit: '`', count: length, position: index, opening: length}
              : undefined,
          openers,
        };
      }
      index = close + length;
      plainFrom = index;
      continue;
    }
    if (character === '$') {
      const length = formula();
      if (length > 0) {
        index += length;
        plainFrom = index;
        continue;
      }
      // Surely a formula's opening, which no formula follows yet: `$$`, `$` before a backslash or a
      // letter. `$5` is a price. A refinement of the reveal spec's rule: `$` before a word in capitals
      // (`$HOME`, `$NODE_ENV`) is a shell variable.
      const after = source[index + 1] ?? '';
      const shellVariable = /^\$[A-Z][A-Z0-9_]+(?![\p{L}\p{N}])/u.test(rest);
      if (after === '$' || after === '\\' || (letter.test(after) && !shellVariable)) {
        return {hold: index, plainFrom, code: undefined, openers};
      }
      index += 1;
      continue;
    }
    if (character === '[') {
      brackets.push(source[index - 1] === '!' ? index - 1 : index);
      index += 1;
      continue;
    }
    if (character === ']') {
      const opening = brackets.pop();
      if (opening !== undefined && source[index + 1] === '(') {
        const destinationEnd = destinationClose(source, index + 2, end);
        if (destinationEnd < 0) return {hold: opening, plainFrom, code: undefined, openers};
        index = destinationEnd + 1;
        plainFrom = index;
        continue;
      }
      // `[text]` at the very end may become a link.
      if (opening !== undefined && index + 1 === end)
        return {hold: opening, plainFrom, code: undefined, openers};
      index += 1;
      continue;
    }
    if (character === '<') {
      const tag = /^<\/?[A-Za-z][^<>\n]*>/.exec(rest)?.[0];
      // The tags drawn as their nodes (`<b>`, `<kbd>`), closed as emphasis is.
      const allowed = tag === undefined ? null : inlineTag(tag);
      if (tag !== undefined && allowed !== null && index >= emphasisFrom) {
        const unit = `</${allowed.name}>`;
        if (!allowed.closing) openers.push({unit, count: 1, position: index, opening: tag.length});
        else if (openers.at(-1)?.unit === unit) openers.pop();
      }
      index += tag?.length ?? 1;
      if (tag !== undefined) plainFrom = index;
      continue;
    }
    if (
      /^(?:https?:\/\/|www\.)/i.test(rest.slice(0, 8)) &&
      !letterOrDigit.test(source[index - 1] ?? '')
    ) {
      // Up to a space, a tag or code; the sentence's punctuation and markers after it aren't its.
      index += /^[^\s<`]+?(?=[*_~)\].,:;!?'"]*(?:[\s<`]|$))/.exec(rest)?.[0].length ?? 1;
      continue;
    }
    if (character === '*' || character === '_' || character === '~') {
      const length = /^(\*+|_+|~+)/.exec(rest)?.[0].length ?? 1;
      if (index >= emphasisFrom) delimiter(source, index, length, textEnd, openers);
      index += length;
      continue;
    }
    index += 1;
  }
  return {hold: heldBracket(source, brackets, end), plainFrom, code: undefined, openers};
}

/** The first unclosed `[` on the line being written close enough to be a link's text being written. */
const heldBracket = (source: string, brackets: readonly number[], end: number) =>
  brackets.find(
    (position) => end - position <= maxHeldLinkText && !source.slice(position, end).includes('\n'),
  );

/** The index of the `)` closing a link's destination from `from`, or -1 if it hasn't arrived. */
function destinationClose(source: string, from: number, end: number): number {
  let depth = 0;
  for (let index = from; index < end; index++) {
    const character = source[index];
    if (character === '\\') index++;
    else if (character === '\n') return -1;
    else if (character === '(') depth++;
    else if (character === ')') {
      if (depth === 0) return index;
      depth--;
    }
  }
  return -1;
}

/**
 * A run of `*`, `_` or `~` at `index`: it closes the innermost opener of its kind, or opens one.
 * Intraword `*` (`2**3`, `M*A*S*H`) and `_` (`snake__case`) don't open, nor does a single `~`.
 */
function delimiter(
  source: string,
  index: number,
  length: number,
  textEnd: number,
  openers: Opener[],
): void {
  const marker = source[index] ?? '';
  const before = source[index - 1] ?? ' ';
  // Spaces at the very end don't count: they may be followed by anything yet.
  const after = index + length < textEnd ? (source[index + length] ?? '') : '';
  const canClose = !whitespace.test(before) && (marker !== '_' || !letterOrDigit.test(after));
  if (canClose && openers.at(-1)?.unit === marker) {
    // `***` closes `*` and the `**` around it.
    let rest = length;
    for (let top = openers.at(-1); rest > 0 && top?.unit === marker; top = openers.at(-1)) {
      const closed = Math.min(top.count, rest);
      top.count -= closed;
      rest -= closed;
      if (top.count === 0) openers.pop();
    }
    return;
  }
  // A run at the very end may become an opening: it's held, as an opening with nothing after it.
  const atEnd = after === '';
  const intraword = letterOrDigit.test(before) && letterOrDigit.test(after);
  const canOpen =
    !whitespace.test(after) &&
    !(marker === '_' && letterOrDigit.test(before)) &&
    !(marker === '*' && intraword) &&
    (atEnd || (length <= 3 && (marker !== '~' || length === 2)));
  if (canOpen) openers.push({unit: marker, count: length, position: index, opening: length});
}

/** One pass of `repairOpenEnd`. */
function repairOnce(source: string): RepairedEnd {
  const block = lastBlock(source);
  if (block === null) return {text: source, held: ''};
  const fence = block.kind === 'indentedCode' ? undefined : fenceHold(source, block.start);
  // A block followed by a blank line is complete, unless an open fence goes on past it.
  if (block.blankAfter && fence === undefined) return {text: source, held: ''};
  let cut = source.length;
  let code: Opener | undefined;
  let openers: readonly Opener[] = [];
  let plainFrom = block.start;
  if (fence !== undefined) {
    cut = fence ?? cut;
  } else if (!['code', 'indentedCode', 'blockMath'].includes(block.kind)) {
    const table = tableEnd(source, block.start);
    cut = table.kind === 'none' ? cut : (table.hold ?? cut);
    const lastLineStart = lineStartAt(source, cut);
    if (
      cut === source.length &&
      lastLineStart > block.start &&
      underline.test(source.slice(lastLineStart)) &&
      source.slice(lineStartAt(source, lastLineStart - 1), lastLineStart - 1).trim() !== ''
    ) {
      cut = lastLineStart;
    }
    if (block.kind !== 'html' && table.kind !== 'rows') {
      const read = scan(source, block.start, cut, emphasisStart(source, block.start, cut));
      cut = read.hold ?? cut;
      code = read.code;
      // Backticks ending an open code span may be its closing ones being typed.
      if (code !== undefined) {
        const content = source.slice(code.position + code.opening, cut).trimEnd();
        const backticks = /`*$/.exec(content)?.[0].length ?? 0;
        if (backticks > 0) cut = code.position + code.opening + content.length - backticks;
      }
      plainFrom = read.plainFrom;
      openers = read.openers.filter((opener) => opener.position < cut);
    }
    if (code === undefined) cut = endHold(source, Math.max(block.start, plainFrom), cut);
  }
  // An opening with nothing after it yet is held, not closed.
  const open = code === undefined ? [...openers] : [...openers, code];
  for (let top = open.at(-1); top !== undefined; top = open.at(-1)) {
    if (top.position >= cut || source.slice(top.position + top.opening, cut).trim() === '') {
      cut = Math.min(cut, top.position);
      open.pop();
    } else break;
  }
  const lastLineStart = lineStartAt(source, cut);
  if (
    lastLineStart >= block.start &&
    cut > lastLineStart &&
    (markersOnly.test(source.slice(lastLineStart, cut)) ||
      (!source.includes('\n', lastLineStart) && definition.test(source.slice(lastLineStart))))
  ) {
    cut = lastLineStart;
  }
  const kept = source.slice(0, cut);
  const closers = open
    .filter((opener) => opener.position < cut)
    .reverse()
    .map((opener) => opener.unit.repeat(opener.count))
    .join('');
  const trailing = kept.slice(kept.trimEnd().length);
  return {
    text: kept.slice(0, kept.length - trailing.length) + closers + trailing,
    held: source.slice(cut),
  };
}

/**
 * Where a mention or file reference being typed, a web or email address being typed, an unfinished
 * tag, or a backslash escaping what hasn't arrived yet, at the end is held from.
 */
function endHold(source: string, start: number, cut: number): number {
  const block = source.slice(start, cut);
  const backslashes = /\\*$/.exec(block.slice(-64))?.[0].length ?? 0;
  if (backslashes % 2 === 1) return cut - 1;
  // The text since the last space: a reference being typed starts at its first `@` after a word's
  // start.
  let wordStart = block.length;
  while (wordStart > 0 && !whitespace.test(block[wordStart - 1] ?? '')) wordStart--;
  const word = block.slice(wordStart);
  const at = word.search(
    /(?:^|[^\p{L}\p{N}_@.+%-]|[\p{sc=Han}\p{sc=Hiragana}\p{sc=Katakana}\p{sc=Hangul}])@/u,
  );
  const reference = at < 0 ? -1 : word.indexOf('@', at);
  if (reference >= 0 && /^@[\p{L}\p{N}_.-]*(?::[^\s<>`]*)?$/u.test(word.slice(reference))) {
    return cut - word.length + reference;
  }
  // A web or email address being typed, until a space ends it: half of one isn't a link, and a dot
  // or a colon may go on (`https://example.`, `name@example.`).
  const address = word.search(/(?:https?:\/\/|www\.)\S*$|[A-Za-z0-9._+-]+@[A-Za-z0-9.,-]*$/i);
  if (address >= 0) return cut - word.length + address;
  const tag = /<\/?(?:[A-Za-z][^<>\n]*)?$/.exec(block);
  return tag === null ? cut : start + tag.index;
}

const maxPasses = 4;

/**
 * The block where a text being written grows (the last of `MarkdownBlocks`' `open`), repaired so
 * its syntax never shows. Held back: half a link or file chip (`[text](…`), a mention or file
 * reference being typed (`@devb`), a table's header until the row of dashes below it is complete
 * and each row until its line is, a fence until code comes after its opening line, a closing fence
 * half typed, a formula opening without its closing delimiter (`$$`, `\(`, `\[`, `$` before a
 * backslash or a letter), an open ```mermaid or ```math block, an unfinished tag (`<kb`), a line of
 * only block markers (`- `, `> `), a link reference definition until its line ends, and a line under
 * text that may become a setext underline. Closed: code, emphasis and strikethrough opened in the
 * block, emphasis in the list item, being written; one opened right at the end is held instead.
 */
export function repairOpenEnd(source: string): RepairedEnd {
  // What a pass keeps may end in something to hold too (the `~` of `~[docs`): passes go on while
  // they hold more.
  let kept = source;
  let repaired = repairOnce(kept);
  for (let pass = 1; pass < maxPasses && repaired.held !== ''; pass++) {
    kept = kept.slice(0, kept.length - repaired.held.length);
    repaired = repairOnce(kept);
  }
  return {text: repaired.text, held: source.slice(kept.length - repaired.held.length)};
}
