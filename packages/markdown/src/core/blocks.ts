import type {Token} from 'marked';

import {known, lexBlocks, normalizeLineBreaks} from './lexer.ts';

/**
 * A part of a text: its source, and how many task items come before it, which `parse` takes as
 * `taskOffset`.
 */
export interface MarkdownBlock {
  readonly source: string;
  readonly taskOffset: number;
}

/**
 * A text's top-level blocks, which add up to the text with its line breaks as `\n`. `settled`: those
 * that can't change anymore, the same objects in every later update, so whatever is made of one can
 * be kept by its identity. `open`: the rest.
 */
export interface MarkdownBlocksUpdate {
  readonly settled: readonly MarkdownBlock[];
  readonly open: MarkdownBlock;
}

/** A top-level block's source, the blank lines after it included, and its task items. */
interface LexedBlock {
  readonly source: string;
  readonly tasks: number;
}

function countTasks(tokens: readonly Token[]): number {
  let tasks = 0;
  for (const token of tokens.map(known)) {
    if (token.type === 'blockquote') tasks += countTasks(token.tokens);
    if (token.type === 'list') {
      for (const item of token.items) tasks += (item.task ? 1 : 0) + countTasks(item.tokens);
    }
  }
  return tasks;
}

/**
 * `text`'s top-level blocks as marked's block pass cuts it, each with the blank lines after it (and
 * before it, at the start), so their sources add up to `text`; or `null` should marked's tokens ever
 * not add up to what it read.
 */
function lexedBlocks(text: string): LexedBlock[] | null {
  const blocks: {source: string; tasks: number}[] = [];
  let blankBefore = '';
  for (const token of lexBlocks(text)) {
    const last = blocks.at(-1);
    if (token.type !== 'space') {
      blocks.push({source: blankBefore + token.raw, tasks: countTasks([token])});
      blankBefore = '';
    } else if (last === undefined) blankBefore += token.raw;
    else last.source += token.raw;
  }
  if (blankBefore !== '') blocks.push({source: blankBefore, tasks: 0});
  return blocks.map((block) => block.source).join('') === text ? blocks : null;
}

const endsInBlankLine = /\n[ \t]*\n\s*$/;

/**
 * How many of `blocks`, from the first, have settled: each ends in a blank line and two blocks follow
 * it. Until then, what arrives can still make it part of a list (`1. a`, then `2. b`), a heading
 * (`Title`, then `===`) or a table. The blank line is the safe boundary: without one, marked's lazy
 * continuation lines (a quote's, a list item's) and HTML blocks, which end only at a blank line, can
 * still take in what follows. (No text tried so far fails without it: tests/blocks.test.ts.)
 */
function settledCount(blocks: readonly LexedBlock[]): number {
  let count = 0;
  while (count < blocks.length - 2 && endsInBlankLine.test(blocks[count]?.source ?? '')) count++;
  return count;
}

/**
 * Splits a text that grows (an answer being written) into settled blocks and an open rest, so each
 * block is parsed and drawn once. A block settles once it ends in a blank line and two blocks follow
 * it: until then, more text can still make it part of a list or a table. Only the open rest is read
 * again as text arrives.
 *
 * Each block is parsed alone: a reference link (`[docs][d]`) whose definition (`[d]: https://…`) is
 * in another block stays text.
 */
export class MarkdownBlocks {
  #text = '';
  #settled: readonly MarkdownBlock[] = [];
  /** How much of the text the settled blocks hold. */
  #settledLength = 0;
  /** The task items in the settled blocks. */
  #settledTasks = 0;

  /**
   * `written`'s blocks, `written` being the last update's text and what arrived since. `writing`:
   * more text may follow; once it's `false`, every block settles. A text that doesn't continue the
   * last one starts over.
   */
  update(written: string, writing: boolean): MarkdownBlocksUpdate {
    const text = normalizeLineBreaks(written);
    if (!text.startsWith(this.#text)) {
      this.#settled = [];
      this.#settledLength = 0;
      this.#settledTasks = 0;
    }
    this.#text = text;
    const rest = text.slice(this.#settledLength);
    const blocks = lexedBlocks(rest) ?? [{source: rest, tasks: countTasks(lexBlocks(rest))}];
    const settling = writing ? settledCount(blocks) : blocks.length;
    const settled = [...this.#settled];
    for (const {source, tasks} of blocks.slice(0, settling)) {
      settled.push({source, taskOffset: this.#settledTasks});
      this.#settledLength += source.length;
      this.#settledTasks += tasks;
    }
    this.#settled = settled;
    return {
      settled,
      open: {source: text.slice(this.#settledLength), taskOffset: this.#settledTasks},
    };
  }
}
