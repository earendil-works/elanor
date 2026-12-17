// Bound parser work and stack use on untrusted input. See "Limits" in docs/markdown.mdx
// for how the parser handles input beyond each limit.

/**
 * Combined depth of block quotes and lists. Deeper markers stay plain text. Without a limit,
 * marked can overflow the stack at about a thousand levels.
 */
export const maxNesting = 32;

/** Combined depth of emphasis, links, and strikethrough. Deeper markup stays plain text. */
export const maxInlineNesting = 32;

/** Maximum length of a paragraph, heading, or table cell before it loses inline formatting. */
export const maxInlineLength = 100_000;

/** Maximum nesting depth for formatting tags such as `<b>` and `<kbd>` without an allowlist. */
export const maxTagNesting = 8;

/**
 * Maximum depth of allowed HTML tags. Count outer tags across quotes, lists, and emphasis.
 * Tables, lists, and `<details>` in READMEs often exceed eight levels. This limit matches the
 * other nesting limits so React can render all three kinds of nesting within the stack.
 */
export const maxHtmlNesting = 32;

/** Maximum length of an inline formula, excluding delimiters. */
export const maxInlineFormulaLength = 2_000;

/** Maximum length of a display formula, including delimiters. */
export const maxDisplayFormulaLength = 4_000;

/**
 * How far to scan a paragraph for a display formula opener (`$$` or `\[`). Beyond this point,
 * the line stays in the paragraph.
 */
export const maxParagraphLookahead = 4_000;

/**
 * Maximum length of a block quote before another quote starts. Lines that continue a quote
 * without `>` can make marked take time proportional to the square of the line count.
 */
export const maxQuoteLength = 10_000;

/**
 * Maximum length of a web autolink. When marked trims trailing punctuation, it searches the
 * whole address again for each character it removes.
 */
export const maxAddressLength = 2_048;

/** Maximum length between `~~` markers in one search for a closing marker. */
export const maxStrikethroughLength = 2_000;

/** Maximum length of one emphasis search, including the opening and closing markers. */
export const maxEmphasisLength = 2_000;

/**
 * Emphasis and strikethrough share a search budget per paragraph: this many characters per
 * input character, plus `searchBudgetBase`. Once the budget runs out, remaining markers stay
 * plain text. This bounds the work even if no opening marker has a match.
 */
export const searchBudgetPerCharacter = 10;
export const searchBudgetBase = 100_000;

/**
 * Maximum length before `@` in an email autolink, following RFC 5321. Without a limit, marked
 * can scan the rest of the address for `@` at every period.
 */
export const maxEmailLocalLength = 64;

/** Exclusive length limit for a mention or file reference, including the leading `@`. */
export const maxReferenceLength = 1_024;

/** Maximum header width. Each row produces as many cells as the header, even for short input. */
export const maxTableColumns = 64;

/**
 * Maximum cell count including the header. A table with 64 columns fits 311 body rows.
 * Additional rows stay plain text.
 */
export const maxTableCells = 20_000;
