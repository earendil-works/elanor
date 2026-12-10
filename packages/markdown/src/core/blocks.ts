import type {Token} from 'marked';

import {delimiterRow} from './delimiter-row.ts';
import {known, lexBlocks, normalizeLineBreaks} from './lexer.ts';
import {maxTableCells} from './limits.ts';
import type {BlockNode} from './nodes.ts';
import {parse} from './parse.ts';
import type {UrlTransform} from './safety.ts';

/**
 * A top-level block of a text: its source, where it starts in the text, and how many task items come
 * before it, which `parse` takes as `taskOffset`. A block keeps its `start` from the moment it opens
 * to when it settles, so it can be the key of what shows it.
 */
export interface MarkdownBlock {
  readonly source: string;
  readonly start: number;
  readonly taskOffset: number;
  /**
   * A long list or table in parts, as `MarkdownBlocks` reads it, so that `parseBlock` parses each
   * complete part once: they belong to this `source`. A block without parts, such as one built by
   * hand, parses whole.
   */
  readonly parts?: MarkdownBlockParts | undefined;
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

/**
 * A complete run of a long list's items or a long table's rows: its source, after `head` (a table's
 * header and delimiter row, for its parts after the first), and the task items before it. It keeps
 * its nodes once parsed, so each later version of its block parses it once.
 */
export class MarkdownBlockPart {
  readonly source: string;
  readonly taskOffset: number;
  readonly head: string;
  /** Its nodes for each value of `breaks`, parsed with the last `urlTransform` it was given. */
  readonly #parsed = new Map<
    boolean,
    {readonly urlTransform: UrlTransform | undefined; readonly nodes: readonly BlockNode[]}
  >();

  constructor(source: string, taskOffset: number, head: string) {
    this.source = source;
    this.taskOffset = taskOffset;
    this.head = head;
  }

  /** The part's nodes, parsed once for each `breaks`, and again for another `urlTransform`. */
  nodes(breaks: boolean, urlTransform: UrlTransform | undefined): readonly BlockNode[] {
    const parsed = this.#parsed.get(breaks);
    if (parsed !== undefined && parsed.urlTransform === urlTransform) return parsed.nodes;
    const nodes = parse(this.head + this.source, {
      breaks,
      taskOffset: this.taskOffset,
      urlTransform,
    });
    this.#parsed.set(breaks, {urlTransform, nodes});
    return nodes;
  }
}

/**
 * A long list's or table's parts: the complete ones, and the last, which still grows. The last is
 * parsed after `head`, a table's header and delimiter row; a list's `head` is empty.
 */
export interface MarkdownBlockParts {
  readonly head: string;
  readonly complete: readonly MarkdownBlockPart[];
  readonly last: {readonly source: string; readonly taskOffset: number};
}

/**
 * How long the complete items or rows of a list's or table's last part grow before they become a
 * part of their own. A shorter list or table is one part, read again whole.
 */
const partLength = 1_000;

/** A long list or table among the open blocks, read again from its last part on. */
interface Parted {
  /** Where it starts in the text, and the task items before it. */
  readonly start: number;
  readonly taskOffset: number;
  /** The open blocks before it, which what follows it can't change. */
  readonly before: readonly LexedBlock[];
  readonly kind: 'list' | 'table';
  readonly ordered: boolean;
  readonly head: string;
  readonly complete: readonly MarkdownBlockPart[];
  /** How much of its source and how many of its task items and rows the complete parts hold. */
  readonly length: number;
  readonly tasks: number;
  readonly rows: number;
}

/**
 * A top-level block's source, the blank lines after it included, its task items and its token; and,
 * for a long list or table, the parts it continues and the source of its last part.
 */
interface LexedBlock {
  readonly source: string;
  readonly tasks: number;
  readonly token: Token | undefined;
  /** A long list's or table's: the parts it continues, the source its token was read from, and its cut. */
  readonly parted?: {readonly from: Parted; readonly read: string; readonly cut: Cut} | undefined;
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

/** A link reference definition (`[d]: https://…`), whose links may be anywhere in its block. */
function hasDefinition(tokens: readonly Token[]): boolean {
  return tokens.map(known).some((token) => {
    if (token.type === 'def') return true;
    if (token.type === 'blockquote') return hasDefinition(token.tokens);
    if (token.type === 'list') return token.items.some((item) => hasDefinition(item.tokens));
    return false;
  });
}

/**
 * `text`'s top-level blocks as marked's block pass cuts it, each with the blank lines after it (and
 * before it, at the start), so their sources add up to `text`; or `null` should marked's tokens ever
 * not add up to what it read.
 */
function lexedBlocks(text: string): LexedBlock[] | null {
  const blocks: {source: string; tasks: number; token: Token | undefined}[] = [];
  let blankBefore = '';
  for (const token of lexBlocks(text)) {
    const last = blocks.at(-1);
    if (token.type !== 'space') {
      blocks.push({source: blankBefore + token.raw, tasks: countTasks([token]), token});
      blankBefore = '';
    } else if (last === undefined) blankBefore += token.raw;
    else last.source += token.raw;
  }
  if (blankBefore !== '') blocks.push({source: blankBefore, tasks: 0, token: undefined});
  // marked trims a list's end and gives a space after it back as a line break (`- a ` as `- a\n`):
  // the last block ends as the text does.
  const sources = blocks.map((block) => block.source).join('');
  const last = blocks.at(-1);
  if (last !== undefined && sources !== text && sources.trimEnd() === text.trimEnd())
    last.source = text.slice(sources.length - last.source.length);
  return blocks.map((block) => block.source).join('') === text ? blocks : null;
}

/** How many body rows a table with this delimiter row has at most: lexer.ts's table rule. */
const maxRows = (delimiter: string) =>
  Math.floor(maxTableCells / (delimiter.match(/-+/g)?.length ?? 1)) - 1;

/** Where a list's or table's complete items or rows end in the source its token was read from. */
interface Cut {
  readonly kind: 'list' | 'table';
  readonly ordered: boolean;
  readonly head: string;
  /** The end of the complete items or rows, and the task items and rows they hold. */
  readonly end: number;
  readonly tasks: number;
  readonly rows: number;
}

/**
 * Where a list's or table's token cuts into parts: its kind, its head (a table's header and
 * delimiter row), how far its complete items or rows reach in its source, and what they hold.
 * `undefined` for another block, and for a list or table whose parts wouldn't parse as the whole
 * does: one with a link reference definition, or a table at its limit of rows.
 */
function partable(token: Token | undefined, source: string, rowsBefore = 0): Cut | undefined {
  const block = token === undefined ? undefined : known(token);
  // Its raw text as the source has it: marked may end it in a line break for a space.
  const raw = block?.raw.trimEnd();
  if (block === undefined || raw === undefined || !source.startsWith(raw)) return undefined;
  if (block.type === 'list' && !hasDefinition(block.items.flatMap((item) => item.tokens))) {
    const complete = block.items.slice(0, -1);
    return {
      kind: 'list',
      ordered: block.ordered,
      head: '',
      end: complete.reduce((end, item) => end + item.raw.length, 0),
      tasks: countTasks([{...block, items: complete}]),
      rows: 0,
    };
  }
  if (block.type === 'table') {
    const [header = '', delimiter = '', ...body] = raw.split('\n');
    const head = `${header}\n${delimiter}\n`;
    if (!delimiterRow.test(delimiter) || rowsBefore + body.length >= maxRows(delimiter)) return;
    const complete = body.slice(0, -1);
    return {
      kind: 'table',
      ordered: false,
      head,
      end: complete.reduce((end, row) => end + row.length + 1, head.length),
      tasks: 0,
      rows: complete.length,
    };
  }
  return undefined;
}

/**
 * The blocks of the text after `parted`'s complete parts, `parted`'s block first: read from its last
 * part on, after its head. `null` when that part no longer starts a list or table of its kind, which
 * the whole text then shows.
 */
function partedRest(text: string, parted: Parted): LexedBlock[] | null {
  const from = parted.start + parted.length;
  const head = parted.complete.length === 0 ? '' : parted.head;
  const rest = lexedBlocks(head + text.slice(from));
  const first = rest?.[0];
  const cut = partable(first?.token, first?.source ?? '', parted.rows);
  if (rest === null || first === undefined || cut === undefined) return null;
  if (cut.kind !== parted.kind || cut.ordered !== parted.ordered || cut.head !== parted.head)
    return null;
  const block: LexedBlock = {
    source: text.slice(parted.start, from) + first.source.slice(head.length),
    tasks: parted.tasks + first.tasks,
    token: first.token,
    parted: {from: parted, read: first.source, cut},
  };
  return [...parted.before, block, ...rest.slice(1)];
}

/**
 * The open block at `start` read in parts: `parted`'s, or a list's or table's met for the first time.
 * The complete items or rows of its last part become a part of their own once they reach
 * `partLength`.
 */
function cutParts(lexed: LexedBlock, start: number, taskOffset: number): Parted | undefined {
  const {from, read, cut} = lexed.parted ?? firstParts(lexed, start, taskOffset) ?? {};
  if (from === undefined || read === undefined || cut === undefined) return undefined;
  // The last part's source starts after the head, once a complete part holds the head.
  const after = from.complete.length === 0 ? 0 : from.head.length;
  if (cut.end - after < partLength) return from;
  const source = read.slice(after, cut.end);
  return {
    ...from,
    complete: [
      ...from.complete,
      new MarkdownBlockPart(source, from.taskOffset + from.tasks, after === 0 ? '' : from.head),
    ],
    length: from.length + source.length,
    tasks: from.tasks + cut.tasks,
    rows: from.rows + cut.rows,
  };
}

/** A list or table met for the first time, in one part. */
function firstParts(lexed: LexedBlock, start: number, taskOffset: number) {
  const cut = partable(lexed.token, lexed.source);
  if (cut === undefined) return undefined;
  const {kind, ordered, head} = cut;
  const from: Parted = {
    start,
    taskOffset,
    before: [],
    kind,
    ordered,
    head,
    complete: [],
    length: 0,
    tasks: 0,
    rows: 0,
  };
  return {from, read: lexed.source, cut};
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

const isListOrTable = (token: Token | undefined) =>
  token?.type === 'list' || token?.type === 'table';

/**
 * Splits a text that grows (an answer being written) into settled blocks and open ones, so each
 * block is parsed and drawn once. A block settles once it ends in a blank line and two blocks follow
 * it: until then, more text can still make it part of a list or a table. Only the open blocks are
 * read again as text arrives; an open block that didn't change is the same object as before.
 *
 * The last open list or table is read in parts of about a thousand characters of complete items or
 * rows: as text arrives, only its last part is read again, and `parseBlock` parses each complete
 * part once.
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
  /** The last open list or table, read in parts. */
  #parted: Parted | undefined;

  /** Another `MarkdownBlocks` where this one is, which goes on without changing this one. */
  fork(): MarkdownBlocks {
    const fork = new MarkdownBlocks();
    fork.#text = this.#text;
    fork.#settled = this.#settled;
    fork.#settledLength = this.#settledLength;
    fork.#settledTasks = this.#settledTasks;
    fork.#open = this.#open;
    fork.#parted = this.#parted;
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
      this.#parted = undefined;
    }
    this.#text = text;
    const rest = text.slice(this.#settledLength);
    const blocks = (this.#parted === undefined ? null : partedRest(text, this.#parted)) ??
      lexedBlocks(rest) ?? [{source: rest, tasks: countTasks(lexBlocks(rest)), token: undefined}];
    // Only the rule settles a block, also at the end of a text: it may go on after all.
    const settling = settledCount(blocks);
    // A block that didn't change since the last update is the same object, also as it settles.
    const blockAt = (
      source: string,
      start: number,
      taskOffset: number,
      parts?: MarkdownBlockParts,
    ): MarkdownBlock => {
      const before = this.#open.get(start);
      if (before?.source === source && before.taskOffset === taskOffset) return before;
      return parts === undefined ? {source, start, taskOffset} : {source, start, taskOffset, parts};
    };
    const settled = [...this.#settled];
    for (const {source, tasks} of blocks.slice(0, settling)) {
      settled.push(blockAt(source, this.#settledLength, this.#settledTasks));
      this.#settledLength += source.length;
      this.#settledTasks += tasks;
    }
    this.#settled = settled;

    const openBlocks = blocks.slice(settling);
    let partedIndex = openBlocks.length - 1;
    while (partedIndex >= 0 && !isListOrTable(openBlocks[partedIndex]?.token)) partedIndex--;
    this.#parted = undefined;
    const open: MarkdownBlock[] = [];
    let start = this.#settledLength;
    let taskOffset = this.#settledTasks;
    for (const [index, lexed] of openBlocks.entries()) {
      const parted = index === partedIndex ? cutParts(lexed, start, taskOffset) : undefined;
      if (parted !== undefined) {
        this.#parted = {
          ...parted,
          before: openBlocks
            .slice(0, index)
            .map(({source, tasks, token}) => ({source, tasks, token})),
        };
      }
      const parts =
        parted === undefined || parted.complete.length === 0
          ? undefined
          : {
              head: parted.head,
              complete: parted.complete,
              last: {
                source: lexed.source.slice(parted.length),
                taskOffset: taskOffset + parted.tasks,
              },
            };
      const block = blockAt(lexed.source, start, taskOffset, parts);
      open.push(block);
      start += lexed.source.length;
      taskOffset += lexed.tasks;
    }
    this.#open = new Map(open.map((block) => [block.start, block]));
    return {settled, open};
  }
}
