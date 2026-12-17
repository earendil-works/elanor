// Limits on hostile input: text built to make the parser slow or crash. Past a limit, what's left
// is text as written, so nothing hangs or throws; each says what shows instead. Each is far beyond
// what an answer or a document written by a person has. The README lists what shows.

/**
 * How deep block quotes and lists nest, together. Deeper ones show as text as written, markers
 * included. Answers nest three or four levels; marked's recursion overflows the stack at about a
 * thousand.
 */
export const maxNesting = 32;

/** How deep emphasis, links and strikethrough nest in one another. Past it, the rest is text. */
export const maxInlineNesting = 32;

/**
 * The most characters of one paragraph, heading or table cell read for emphasis, links and the
 * rest. A longer one is text as written: no answer has a paragraph this long.
 */
export const maxInlineLength = 100_000;

/**
 * How deep raw HTML tags nest without an allowlist: Markdown's formatting tags (`<b>`, `<kbd>`, …).
 * Deeper tags are text.
 */
export const maxTagNesting = 8;

/**
 * How deep raw HTML tags nest with an allowlist, counted with those around them across quotes, lists
 * and emphasis. Deeper tags are text. A README's tables, lists and `<details>` nest past 8; 32 is
 * Markdown's own limit for quotes and lists, and for emphasis and links. A tag's layout takes the
 * same time at any depth, and React renders 32 elements around Markdown's 32 and 32 well within
 * the stack.
 */
export const maxHtmlNesting = 32;

/** The longest formula in a line, in characters between its delimiters. Longer, it's text. */
export const maxInlineFormulaLength = 2_000;

/** The longest formula on lines of its own, in characters with its delimiters. Longer, it's text. */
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

/**
 * The longest struck text, between its `~~`; longer, the `~~` are text. It bounds one search for a
 * closing `~~`, the search budget below a paragraph's searches together.
 */
export const maxStrikethroughLength = 2_000;

/**
 * The longest emphasized text, between its `*` or `_`; longer, they're text. It bounds one search for
 * a closing delimiter, the search budget below a paragraph's searches together.
 */
export const maxEmphasisLength = 2_000;

/**
 * How many characters the emphasis and strikethrough rules may search ahead in one paragraph, in
 * all: this many per character of the paragraph, plus `searchBudgetBase`. They search from every
 * opening delimiter for its closing one; past the budget, a paragraph's remaining openings are text,
 * so a paragraph of openings without closing ones takes time in proportion to its length.
 */
export const searchBudgetPerCharacter = 10;
export const searchBudgetBase = 100_000;

/**
 * The longest part of an email address before its `@` (as RFC 5321 has it) found in text; a longer
 * address is text. marked looks for an `@` to the end of a run of characters an address may have,
 * at every stop in it.
 */
export const maxEmailLocalLength = 64;

/**
 * The longest mention or file reference, in characters after its `@`; longer, it's text. A path
 * longer than this is no file's.
 */
export const maxReferenceLength = 1_024;

/**
 * The most columns of a table. A header and delimiter row with more are text as written. A row of a
 * table makes as many cells as the header has, so a short row stands for many cells.
 */
export const maxTableColumns = 64;

/**
 * The most cells of a table, its header's included. The rows past it are text as written: a table
 * of 64 columns has at most 311 rows below its header.
 */
export const maxTableCells = 20_000;
