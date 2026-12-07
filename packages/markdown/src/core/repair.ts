/**
 * `text`: the open rest of a text being written as it shows now. `held`: the end of the source held
 * back until more arrives.
 */
export interface RepairedEnd {
  readonly text: string;
  readonly held: string;
}

/**
 * The open rest of a text being written (`MarkdownBlocks`' `open`), repaired so its syntax never
 * shows: bold, italic, code and strikethrough that are open are closed, and what can't show in part
 * (half a link, a table's header before its delimiter row, a formula before its closing delimiter) is
 * held back.
 */
export function repairOpenEnd(source: string): RepairedEnd {
  throw new Error(`not implemented: repairOpenEnd(${source.length} characters)`);
}
