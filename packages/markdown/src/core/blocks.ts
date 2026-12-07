/** A text's top-level blocks' sources: those that can't change anymore, and the rest. */
export interface MarkdownBlocksUpdate {
  readonly settled: readonly string[];
  readonly open: string;
}

/**
 * Splits a text that grows (an answer being written) into settled blocks and an open rest, so each
 * block is parsed and drawn once. A block settles once it ends in a blank line and two blocks follow
 * it: until then, more text can still make it part of a list or a table.
 */
export class MarkdownBlocks {
  /**
   * `text`'s blocks, `text` being the last update's text and what arrived since. `writing`: more text
   * may follow; once it's `false`, every block settles. A text that doesn't continue the last one
   * starts over.
   */
  update(text: string, writing: boolean): MarkdownBlocksUpdate {
    throw new Error(`not implemented: update(${text.length} characters, writing: ${writing})`);
  }
}
