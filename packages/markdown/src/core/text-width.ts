// How wide text sets, in the cells of a monospace grid, as a terminal counts them: a character a
// cell, and two for a wide one, such as a CJK character or an emoji. A table's columns are measured
// this way, so the app can tell which fit on a line.

/** Printable ASCII, the common case: a cell for each character. */
const ascii = /^[\x20-\x7e]*$/;

/**
 * Wide characters: East Asian Wide and Fullwidth (Unicode's East_Asian_Width, which JavaScript
 * can't match by name) and emoji that show as pictures.
 */
const wide =
  /[\u1100-\u115f\u231a\u231b\u2329\u232a\u2e80-\u303e\u3041-\u33ff\u3400-\u4dbf\u4e00-\u9fff\ua000-\ua4cf\ua960-\ua97f\uac00-\ud7a3\uf900-\ufaff\ufe10-\ufe19\ufe30-\ufe6f\uff00-\uff60\uffe0-\uffe6\u{16fe0}-\u{18cff}\u{1b000}-\u{1b2ff}\u{20000}-\u{3fffd}]|\p{Emoji_Presentation}|\uFE0F/u;
const wides = new RegExp(wide.source, 'gu');

/**
 * Characters that join the one before them into one grapheme, or the one after (Unicode's grapheme
 * cluster rules): marks, variation selectors among them, joiners, emoji modifiers and tags,
 * regional indicators, Hangul jamo, prepended signs and a carriage return. A line without them has
 * a grapheme for each code point. The joiner and the modifiers stand outside the class, where the
 * linter doesn't read them as joined to their neighbors.
 */
const joining =
  /[\p{M}\r\u0600-\u0605\u06dd\u070f\u0890\u0891\u08e2\u0d4e\u0e33\u0eb3\u1100-\u11ff\u200c\ua960-\ua97f\ud7b0-\ud7ff\uff9e\uff9f\u{110bd}\u{110cd}\u{111c2}\u{111c3}\u{113d1}\u{1193f}\u{11941}\u{11a84}-\u{11a89}\u{11d46}\u{11f02}\u{16d63}\u{16d67}-\u{16d6a}\u{1f1e6}-\u{1f1ff}\u{e0020}-\u{e007f}]|\u200d|[\u{1f3fb}-\u{1f3ff}]/u;

const astral = /[\ud800-\udbff][\udc00-\udfff]/g;

// A segmenter keeps no state between calls: one serves every line. Made when a line first needs
// it, as most lines have no joining characters, and kept for the module's life, as making one costs
// more than measuring a line.
let graphemes: Intl.Segmenter | undefined;

/** How many cells `line` takes: one for each grapheme, two for a wide one. */
function lineWidth(line: string): number {
  if (ascii.test(line)) return line.length;
  if (!joining.test(line)) {
    // A cell for each code point, and another for each wide one.
    const codePoints = line.length - (line.match(astral)?.length ?? 0);
    return codePoints + (line.match(wides)?.length ?? 0);
  }
  graphemes ??= new Intl.Segmenter(undefined, {granularity: 'grapheme'});
  let width = 0;
  for (const {segment} of graphemes.segment(line)) width += wide.test(segment) ? 2 : 1;
  return width;
}

/** How many cells `text`'s widest line takes. */
export function textWidth(text: string): number {
  let widest = 0;
  for (const line of text.split('\n')) widest = Math.max(widest, lineWidth(line));
  return widest;
}
