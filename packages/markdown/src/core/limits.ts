// Limits on hostile input: text built to make the parser slow or crash. Past a limit, what's left
// is text as written, so nothing hangs or throws. Each is far beyond what an answer or a document
// written by a person has.

/**
 * How deep block quotes and lists nest, together. Answers nest three or four levels; marked's
 * recursion overflows the stack at about a thousand.
 */
export const maxNesting = 32;

/** How deep emphasis, links and strikethrough nest in one another. Past it, the rest is text. */
export const maxInlineNesting = 32;

/**
 * The most characters of one paragraph, heading or table cell read for emphasis, links and the
 * rest. A longer one is text as written: no answer has a paragraph this long.
 */
export const maxInlineLength = 100_000;

/** How deep the allowed HTML tags (`<b>`, `<kbd>`, …) nest. Deeper tags are text. */
export const maxTagNesting = 8;

/** The longest formula in a line, in characters between its delimiters. */
export const maxInlineFormulaLength = 2_000;

/** The longest formula on lines of its own, in characters with its delimiters. */
export const maxDisplayFormulaLength = 4_000;

/**
 * How far ahead in a paragraph a line opening a display formula (`$$`, `\[`) is looked for to end
 * it. Further on, the line stays in the paragraph.
 */
export const maxParagraphLookahead = 4_000;

/**
 * The most characters of a block quote marked reads at once; a longer one goes on as another quote.
 * marked's block quote rule takes time in the square of a quote's lines when lines without `>`
 * continue it.
 */
export const maxQuoteLength = 10_000;

/**
 * The longest web address found in text (GFM's autolinks) that becomes a link; a longer one is
 * text. marked trims an address's trailing punctuation one character at a time, each time searching
 * the whole address.
 */
export const maxAddressLength = 2_048;

/** The longest struck text, between its `~~`. Longer, the `~~` are text. */
export const maxStrikethroughLength = 2_000;

/**
 * The longest part of an email address before its `@` (as RFC 5321 has it) found in text. marked
 * looks for an `@` to the end of a run of characters an address may have, at every stop in it.
 */
export const maxEmailLocalLength = 64;
