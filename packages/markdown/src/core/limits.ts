// Limits on hostile input: text built to make the parser slow or crash. Past a limit, what's left
// is text as written, so nothing hangs or throws. Each is far beyond what an answer or a document
// written by a person has.

/**
 * How deep block quotes and lists nest, together. Answers nest three or four levels; marked's
 * recursion overflows the stack at about a thousand.
 */
export const maxNesting = 32;
