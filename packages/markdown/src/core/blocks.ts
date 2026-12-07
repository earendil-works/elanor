import type {Token} from 'marked';

import {known, lexBlocks, normalizeLineBreaks} from './lexer.ts';

/**
 * A top-level block of a text: its source, where it starts in the text, and how many task items come
 * before it, which `parse` takes as `taskOffset`. A block keeps its `start` from the moment it opens
 * to when it settles, so it can be the key of what shows it.
 */
export interface MarkdownBlock {
  readonly source: string;
  readonly start: number;
  readonly taskOffset: number;
}

/**
 * A text's top-level blocks, whose sources add up to the text with its line breaks as `\n`.
 * `settled`: those that can't change anymore, the same objects in every later update, so whatever is
 * made of one can be kept by its identity. `open`: the rest, which more text can still change. While
 * the text is written, the last open block is where it grows; the ones before it are complete.
 */
export interface MarkdownBlocksUpdate {
  readonly settled: readonly MarkdownBlock[];
  readonly open: readonly MarkdownBlock[];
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
 * Splits a text that grows (an answer being written) into settled blocks and open ones, so each
 * block is parsed and drawn once. A block settles once it ends in a blank line and two blocks follow
 * it: until then, more text can still make it part of a list or a table. Only the open blocks are
 * read again as text arrives; an open block that didn't change is the same object as before.
 *
 * The end of a text settles nothing: should the text go on after all, its open blocks are read
 * again with what follows.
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
  /** The last update's open blocks, by where they start. */
  #open: ReadonlyMap<number, MarkdownBlock> = new Map();

  /** Another `MarkdownBlocks` where this one is, which goes on without changing this one. */
  fork(): MarkdownBlocks {
    const fork = new MarkdownBlocks();
    fork.#text = this.#text;
    fork.#settled = this.#settled;
    fork.#settledLength = this.#settledLength;
    fork.#settledTasks = this.#settledTasks;
    fork.#open = this.#open;
    return fork;
  }

  /**
   * `written`'s blocks, `written` being the last update's text and what arrived since. A text that
   * doesn't continue the last one starts over.
   */
  update(written: string): MarkdownBlocksUpdate {
    const text = normalizeLineBreaks(written);
    if (!text.startsWith(this.#text)) {
      this.#settled = [];
      this.#settledLength = 0;
      this.#settledTasks = 0;
      this.#open = new Map();
    }
    this.#text = text;
    const rest = text.slice(this.#settledLength);
    const blocks = lexedBlocks(rest) ?? [{source: rest, tasks: countTasks(lexBlocks(rest))}];
    // Only the rule settles a block, also at the end of a text: it may go on after all.
    const settling = settledCount(blocks);
    // A block that didn't change since the last update is the same object, also as it settles.
    const blockAt = (source: string, start: number, taskOffset: number): MarkdownBlock => {
      const before = this.#open.get(start);
      return before?.source === source && before.taskOffset === taskOffset
        ? before
        : {source, start, taskOffset};
    };
    const settled = [...this.#settled];
    for (const {source, tasks} of blocks.slice(0, settling)) {
      settled.push(blockAt(source, this.#settledLength, this.#settledTasks));
      this.#settledLength += source.length;
      this.#settledTasks += tasks;
    }
    this.#settled = settled;

    const open: MarkdownBlock[] = [];
    let start = this.#settledLength;
    let taskOffset = this.#settledTasks;
    for (const {source, tasks} of blocks.slice(settling)) {
      open.push(blockAt(source, start, taskOffset));
      start += source.length;
      taskOffset += tasks;
    }
    this.#open = new Map(open.map((block) => [block.start, block]));
    return {settled, open};
  }
}
