import type {BlockNode} from './nodes.ts';

export interface ParseOptions {
  /** A single line break in a paragraph breaks the line, as people expect in chat. Else it's a space. */
  readonly breaks: boolean;
  /**
   * How many task items come before `text` in the whole text, when `text` is one of its blocks:
   * `text`'s task items are numbered from there. 0 for a whole text.
   */
  readonly taskOffset: number;
}

/**
 * `text`'s blocks: CommonMark with GitHub's tables, task lists, strikethrough and autolinks, and
 * formulas and Mermaid diagrams. Raw HTML stays text, except a few inline tags, and only web and mail
 * addresses become links.
 */
export function parse(text: string, options: ParseOptions): readonly BlockNode[] {
  throw new Error(`not implemented: parse(${text.length} characters, ${JSON.stringify(options)})`);
}
