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

let graphemes: Intl.Segmenter | undefined;

/** How many cells `line` takes: one for each grapheme, two for a wide one. */
function lineWidth(line: string): number {
  if (ascii.test(line)) return line.length;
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
