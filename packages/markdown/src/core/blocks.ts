import type {Token} from 'marked';

import {delimiterRow} from './delimiter-row.ts';
import {type BlockContext, flow, type FlowBlock, ParsedBlocks, topLevel} from './flow.ts';
import {type AllowedTags, type HtmlRules, holdsBlocks, htmlRules} from './html.ts';
import {known, lexBlocks, normalizeLineBreaks} from './lexer.ts';
import {maxTableCells} from './limits.ts';
import type {BlockNode} from './nodes.ts';
import {parseIn} from './parse.ts';
import type {UrlTransform} from './safety.ts';

/**
 * The parts `MarkdownBlocks` read a block in, so that `parseBlock` parses each complete part once:
 * they belong to its `source`. A block without parts, such as one built by hand, parses whole.
 */
type BlockParts =
  | {
      /** A long list's or table's parts. */
      readonly parts?: MarkdownBlockParts | undefined;
      readonly held?: undefined;
    }
  | {
      /** An HTML element's that holds the blocks after it: `<details>`, then Markdown. */
      readonly held: MarkdownHeldParts;
      readonly parts?: undefined;
    };

/**
 * A top-level block of a text: its source, where it starts in the text, and how many task items come
 * before it, which `parse` takes as `taskOffset`. A block keeps its `start` from the moment it opens
 * to when it settles, so it can be the key of what shows it.
 */
export type MarkdownBlock = {
  readonly source: string;
  readonly start: number;
  readonly taskOffset: number;
} & BlockParts;

/**
 * An element's complete blocks, each a source that `parseBlock` reads again with what follows (the
 * HTML among them), or a run of Markdown parsed once; and the source after them, `last`, where a
 * long list or table that grows there, from `start` on, is in its own parts, in the context of the
 * element.
 */
export interface MarkdownHeldParts {
  readonly complete: readonly (string | MarkdownBlockPart)[];
  readonly last: {
    readonly source: string;
    readonly taskOffset: number;
    readonly list?:
      | {
          readonly start: number;
          readonly parts: MarkdownBlockParts;
          readonly context: BlockContext;
        }
      | undefined;
  };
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
 * A complete run of a long list's items or a long table's rows, or of an element's blocks: its
 * source, after `head` (a table's header and delimiter row, for its parts after the first), and the
 * task items before it. It keeps its nodes once parsed, so each later version of its block parses
 * it once.
 */
export class MarkdownBlockPart extends ParsedBlocks {
  readonly source: string;
  readonly taskOffset: number;
  readonly head: string;
  /** Where it reads: so many tags deep, and in a `<pre>` or not, as in its element. */
  readonly context: BlockContext;
  readonly #parsed = new Map<
    boolean,
    {
      readonly urlTransform: UrlTransform | undefined;
      readonly allowedTags: AllowedTags | undefined;
      readonly nodes: readonly BlockNode[];
    }
  >();

  constructor(source: string, taskOffset: number, head: string, context: BlockContext) {
    super();
    this.source = source;
    this.taskOffset = taskOffset;
    this.head = head;
    this.context = context;
  }

  /**
   * The part's nodes, parsed once for each `breaks`, and again for another `urlTransform` or
   * `allowedTags`.
   */
  nodes(
    breaks: boolean,
    urlTransform: UrlTransform | undefined,
    allowedTags: AllowedTags | undefined,
  ): readonly BlockNode[] {
    const parsed = this.#parsed.get(breaks);
    if (
      parsed !== undefined &&
      parsed.urlTransform === urlTransform &&
      parsed.allowedTags === allowedTags
    )
      return parsed.nodes;
    const nodes = parseIn(this.context, this.head + this.source, {
      breaks,
      taskOffset: this.taskOffset,
      urlTransform,
      allowedTags,
    });
    this.#parsed.set(breaks, {urlTransform, allowedTags, nodes});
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
 * How long the complete items or rows of a list's or table's last part, or a run of an element's
 * blocks, grow before they become a part of their own. A shorter list or table is one part, read
 * again whole.
 */
const partLength = 1_000;

/** A long list or table among the open blocks, read again from its last part on. */
interface Parted {
  /** Where it starts in the text, and the task items before it. */
  readonly start: number;
  readonly taskOffset: number;
  readonly kind: 'list' | 'table';
  readonly ordered: boolean;
  readonly head: string;
  readonly context: BlockContext;
  readonly complete: readonly MarkdownBlockPart[];
  /** How much of its source and how many of its task items and rows the complete parts hold. */
  readonly length: number;
  readonly tasks: number;
  readonly rows: number;
}

/**
 * Where the next update reads the text again from, `from`: the open blocks before it, which it
 * keeps, an element's complete blocks among them; and, where it's in a long list or table, that
 * list's or table's parts, which the text from there on goes on.
 */
interface Continuation {
  readonly before: readonly LexedBlock[];
  readonly from: number;
  readonly list: Parted | undefined;
}

/**
 * A top-level block's source, the blank lines after it included, and the task items it draws; and
 * its tokens, one, none for blank lines, or, in an element, the run of complete blocks it is,
 * parsed once as a part, which lays out as one block.
 */
type LexedBlock = {readonly source: string; readonly tasks: number} & (
  | {readonly kind: 'tokens'; readonly tokens: readonly Token[]}
  | {readonly kind: 'part'; readonly part: MarkdownBlockPart}
);

/** A long list or table read again from its parts: its block, the source of its last part, and its cut. */
interface Resumed {
  readonly block: LexedBlock;
  readonly from: Parted;
  readonly read: string;
  readonly cut: Cut;
}

/** The task items `token` draws, in a quote or a list: see `drawnTasks`. */
function tasksIn(token: Token, rules: HtmlRules): number {
  const block = known(token);
  if (block.type === 'blockquote') return drawnTasks(block.tokens, rules);
  if (block.type !== 'list') return 0;
  return block.items.reduce(
    (tasks, item) => tasks + (item.task ? 1 : 0) + drawnTasks(item.tokens, rules),
    0,
  );
}

/**
 * The task items a list of blocks draws, as `parse` numbers them: none in a block that raw HTML
 * left open before it holds, a comment or a `<script>`, where flow.ts places it.
 */
function drawnTasks(tokens: readonly Token[], rules: HtmlRules): number {
  const tasks = tokens.map((token) => tasksIn(token, rules));
  const places =
    tasks.some((count) => count > 0) && holdsBlocks(rules) ? flow(tokens, rules, 0).places : [];
  return tasks.reduce(
    (drawn, count, index) => (places[index]?.kind === 'raw' ? drawn : drawn + count),
    0,
  );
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
 * not add up to what it read. Each has the task items it draws where it stands alone: `grouped`
 * places it.
 */
function lexedBlocks(text: string, rules: HtmlRules): LexedBlock[] | null {
  const blocks: {kind: 'tokens'; source: string; tasks: number; tokens: Token[]}[] = [];
  let blankBefore = '';
  for (const token of lexBlocks(text)) {
    const last = blocks.at(-1);
    if (token.type !== 'space') {
      const source = blankBefore + token.raw;
      blocks.push({kind: 'tokens', source, tasks: tasksIn(token, rules), tokens: [token]});
      blankBefore = '';
    } else if (last === undefined) blankBefore += token.raw;
    else last.source += token.raw;
  }
  if (blankBefore !== '') blocks.push({kind: 'tokens', source: blankBefore, tasks: 0, tokens: []});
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
function partable(
  token: Token | undefined,
  source: string,
  rules: HtmlRules,
  rowsBefore = 0,
): Cut | undefined {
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
      tasks: tasksIn({...block, items: complete}, rules),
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

const onlyToken = (block: LexedBlock) =>
  block.kind === 'tokens' && block.tokens.length === 1 ? block.tokens[0] : undefined;

const tokensOf = (block: LexedBlock) => (block.kind === 'tokens' ? block.tokens : []);

/** The blocks of the text from `from` on, as its open blocks: what's resumed, if anything is. */
interface Continued {
  readonly blocks: readonly LexedBlock[];
  readonly resumed: Resumed | undefined;
}

/**
 * The blocks of the text after `parted`'s complete parts, `parted`'s block first: read from its last
 * part on, after its head. `null` when that part no longer starts a list or table of its kind, which
 * the whole text then shows.
 */
function partedRest(text: string, parted: Parted, rules: HtmlRules): Continued | null {
  const from = parted.start + parted.length;
  const head = parted.complete.length === 0 ? '' : parted.head;
  const rest = lexedBlocks(head + text.slice(from), rules);
  const first = rest?.[0];
  const cut = partable(
    first === undefined ? undefined : onlyToken(first),
    first?.source ?? '',
    rules,
    parted.rows,
  );
  if (rest === null || first === undefined || cut === undefined) return null;
  if (cut.kind !== parted.kind || cut.ordered !== parted.ordered || cut.head !== parted.head)
    return null;
  const block: LexedBlock = {
    kind: 'tokens',
    source: text.slice(parted.start, from) + first.source.slice(head.length),
    tasks: parted.tasks + first.tasks,
    tokens: tokensOf(first),
  };
  return {
    blocks: [block, ...rest.slice(1)],
    resumed: {block, from: parted, read: first.source, cut},
  };
}

/**
 * The open block at `start` read in parts, in `context`: `resumed`'s, or a list's or table's met
 * for the first time. The complete items or rows of its last part become a part of their own once
 * they reach `partLength`.
 */
function cutParts(
  lexed: LexedBlock,
  start: number,
  taskOffset: number,
  context: BlockContext,
  resumed: Resumed | undefined,
  rules: HtmlRules,
): Parted | undefined {
  const {from, read, cut} =
    (resumed?.block === lexed ? resumed : undefined) ??
    firstParts(lexed, start, taskOffset, context, rules) ??
    {};
  if (from === undefined || read === undefined || cut === undefined) return undefined;
  // The last part's source starts after the head, once a complete part holds the head.
  const after = from.complete.length === 0 ? 0 : from.head.length;
  if (cut.end - after < partLength) return from;
  const source = read.slice(after, cut.end);
  const head = after === 0 ? '' : from.head;
  return {
    ...from,
    complete: [
      ...from.complete,
      new MarkdownBlockPart(source, from.taskOffset + from.tasks, head, from.context),
    ],
    length: from.length + source.length,
    tasks: from.tasks + cut.tasks,
    rows: from.rows + cut.rows,
  };
}

/** A list or table met for the first time, in one part. */
function firstParts(
  lexed: LexedBlock,
  start: number,
  taskOffset: number,
  context: BlockContext,
  rules: HtmlRules,
) {
  const cut = partable(onlyToken(lexed), lexed.source, rules);
  if (cut === undefined) return undefined;
  const {kind, ordered, head} = cut;
  const from: Parted = {
    start,
    taskOffset,
    kind,
    ordered,
    head,
    context,
    complete: [],
    length: 0,
    tasks: 0,
    rows: 0,
  };
  return {from, read: lexed.source, cut};
}

function listParts(
  parted: Parted,
  source: string,
  taskOffset: number,
): MarkdownBlockParts | undefined {
  if (parted.complete.length === 0) return undefined;
  return {
    head: parted.head,
    complete: parted.complete,
    last: {source: source.slice(parted.length), taskOffset: taskOffset + parted.tasks},
  };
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

const isListOrTable = (block: LexedBlock | undefined) => {
  const token = block === undefined ? undefined : onlyToken(block);
  return token?.type === 'list' || token?.type === 'table';
};

interface Placed {
  readonly block: LexedBlock;
  readonly alone: BlockContext | undefined;
}

interface Group {
  readonly blocks: readonly Placed[];
  readonly raw: boolean;
}

const laidOut = (block: LexedBlock): readonly FlowBlock[] =>
  block.kind === 'tokens' ? block.tokens : [block.part];

function grouped(blocks: readonly LexedBlock[], rules: HtmlRules): Group[] {
  const places = holdsBlocks(rules) ? flow(blocks.flatMap(laidOut), rules, 0).places : [];
  const groups: {blocks: Placed[]; raw: boolean}[] = [];
  let first = 0;
  for (const lexed of blocks) {
    const items = laidOut(lexed).length;
    const place = items === 0 ? undefined : places[first];
    const group = groups.at(-1);
    // A block that raw HTML left open holds draws no task item.
    const block = place?.kind === 'raw' ? {...lexed, tasks: 0} : lexed;
    const placed = {block, alone: place?.kind === 'laidOut' ? place.alone : undefined};
    if (group !== undefined && place !== undefined && (place.kind === 'raw' || place.held)) {
      group.blocks.push(placed);
      group.raw ||= place.kind === 'raw';
    } else groups.push({blocks: [placed], raw: false});
    first += items;
  }
  return groups;
}

/**
 * Whether each part among `groups` reads where it is as where it was cut: a table around it that a
 * browser moves changes that.
 */
const partsFit = (groups: readonly Group[]) =>
  groups.every((group) =>
    group.blocks.every(
      ({block, alone}) =>
        block.kind === 'tokens' ||
        (block.part.context.depth === alone?.depth &&
          block.part.context.preformatted === alone.preformatted),
    ),
  );

const joined = (blocks: readonly LexedBlock[]): LexedBlock => {
  const [only] = blocks;
  if (blocks.length === 1 && only !== undefined) return only;
  return {
    kind: 'tokens',
    source: blocks.map((block) => block.source).join(''),
    tasks: blocks.reduce((tasks, block) => tasks + block.tasks, 0),
    tokens: blocks.flatMap(tokensOf),
  };
};

interface HeldCut {
  readonly complete: readonly LexedBlock[];
  readonly count: number;
  readonly length: number;
}

/**
 * An element's blocks, `group`, read in parts: its complete blocks (as settling has them), each run
 * of them that reads alone a part once it reaches `partLength` or another block ends it.
 * `undefined` for an element whose content shows as written, and for one with a link reference
 * definition, which reaches its other blocks.
 */
function cutHeld(group: Group, taskOffset: number): HeldCut | undefined {
  if (group.raw || group.blocks.some(({block}) => hasDefinition(tokensOf(block)))) return undefined;
  const complete: LexedBlock[] = [];
  let count = 0;
  let tasks = taskOffset;
  let run: {readonly blocks: LexedBlock[]; readonly context: BlockContext; length: number} | null =
    null;
  const add = (block: LexedBlock, end: number) => {
    complete.push(block);
    tasks += block.tasks;
    count = end;
  };
  const endRun = (end: number) => {
    if (run === null) return;
    const {source, tasks: runTasks} = joined(run.blocks);
    const part = new MarkdownBlockPart(source, tasks, '', run.context);
    add({kind: 'part', source, tasks: runTasks, part}, end);
    run = null;
  };
  const blocks = group.blocks.map(({block}) => block);
  for (const [index, {block, alone}] of group.blocks.slice(0, settledCount(blocks)).entries()) {
    if (block.kind === 'tokens' && alone !== undefined) {
      run ??= {blocks: [], context: alone, length: 0};
      run.blocks.push(block);
      run.length += block.source.length;
      if (run.length >= partLength) endRun(index + 1);
    } else {
      endRun(index);
      add(block, index + 1);
    }
  }
  const length = complete.reduce((sum, block) => sum + block.source.length, 0);
  return {complete, count, length};
}

const whole: BlockParts = {};

/**
 * An element's parts, `source` being its block's, and those of a long list or table it grows in;
 * none while it has none.
 */
function heldParts(
  cut: HeldCut,
  source: string,
  taskOffset: number,
  list: MarkdownHeldParts['last']['list'],
): BlockParts {
  if (list === undefined && cut.complete.every((block) => block.kind === 'tokens')) return whole;
  const tasks = cut.complete.reduce((sum, block) => sum + block.tasks, 0);
  return {
    held: {
      complete: cut.complete.map((block) => (block.kind === 'part' ? block.part : block.source)),
      last: {source: source.slice(cut.length), taskOffset: taskOffset + tasks, list},
    },
  };
}

/** The open blocks in groups, and the long list or table among them read again from its parts. */
interface Grouped {
  readonly groups: Group[];
  readonly resumed: Resumed | undefined;
}

interface InParts {
  readonly index: number;
  readonly parts: BlockParts;
  readonly continuation: Continuation;
}

/**
 * The element that holds the rest of the text, `group` and its `block` from `start` in the text,
 * after `taskOffset` task items and the open blocks `before` it: its complete blocks in parts, and
 * a long list or table it grows in. `undefined` for an element that can't be read in parts.
 */
function heldInParts(
  group: Group,
  block: LexedBlock,
  before: readonly LexedBlock[],
  start: number,
  taskOffset: number,
  resumed: Resumed | undefined,
  rules: HtmlRules,
): Omit<InParts, 'index'> | undefined {
  const cut = cutHeld(group, taskOffset);
  const growing = group.blocks.at(-1);
  if (cut === undefined || growing === undefined) return undefined;
  const at = block.source.length - growing.block.source.length;
  const growingTasks = taskOffset + block.tasks - growing.block.tasks;
  const listed =
    growing.alone === undefined || !isListOrTable(growing.block)
      ? undefined
      : cutParts(growing.block, start + at, growingTasks, growing.alone, resumed, rules);
  if (listed === undefined)
    return {
      parts: heldParts(cut, block.source, taskOffset, undefined),
      continuation: {
        before: [...before, ...cut.complete],
        from: start + cut.length,
        list: undefined,
      },
    };
  const list = listParts(listed, growing.block.source, growingTasks);
  const between = group.blocks.slice(cut.count, -1).map((placed) => placed.block);
  return {
    parts: heldParts(
      cut,
      block.source,
      taskOffset,
      list === undefined
        ? undefined
        : {start: at - cut.length, parts: list, context: listed.context},
    ),
    continuation: {
      before: [...before, ...cut.complete, ...between],
      from: listed.start + listed.length,
      list: listed,
    },
  };
}

/**
 * Of the open blocks, `groups` and the blocks they make, from `start` in the text and after
 * `taskOffset` task items, the one read in parts: the last, when it's an element that holds the
 * rest of the text; else the last long list or table.
 */
function openInParts(
  groups: readonly Group[],
  blocks: readonly LexedBlock[],
  start: number,
  taskOffset: number,
  resumed: Resumed | undefined,
  rules: HtmlRules,
): InParts | undefined {
  const before = (index: number) => blocks.slice(0, index);
  const at = (index: number) => ({
    start: start + before(index).reduce((sum, block) => sum + block.source.length, 0),
    taskOffset: taskOffset + before(index).reduce((sum, block) => sum + block.tasks, 0),
  });
  const last = groups.length - 1;
  const group = groups[last];
  const block = blocks[last];
  if (group !== undefined && block !== undefined && group.blocks.length > 1) {
    const place = at(last);
    const held = heldInParts(
      group,
      block,
      before(last),
      place.start,
      place.taskOffset,
      resumed,
      rules,
    );
    return held === undefined ? undefined : {index: last, ...held};
  }
  let index = last;
  while (index >= 0 && !isListOrTable(blocks[index])) index--;
  const list = blocks[index];
  if (list === undefined) return undefined;
  const place = at(index);
  const parted = cutParts(list, place.start, place.taskOffset, topLevel, resumed, rules);
  if (parted === undefined) return undefined;
  const parts = listParts(parted, list.source, place.taskOffset);
  return {
    index,
    parts: parts === undefined ? whole : {parts},
    continuation: {before: before(index), from: parted.start + parted.length, list: parted},
  };
}

const cutWith = new WeakMap<MarkdownBlock, AllowedTags | undefined>();

/** Whether `MarkdownBlocks` cut `block` with another allowlist than `allowedTags`: never one built by hand. */
export const cutWithOther = (block: MarkdownBlock, allowedTags: AllowedTags | undefined): boolean =>
  cutWith.has(block) && cutWith.get(block) !== allowedTags;

export interface MarkdownBlocksOptions {
  /**
   * The raw HTML drawn, such as `githubTags`: see `AllowedTags`. Without it, raw HTML shows as
   * written, but for a few formatting tags, such as `<kbd>` and `<sub>`, without their attributes.
   * Define it outside your component: a new object reads every block again.
   */
  readonly allowedTags?: AllowedTags | undefined;
}

/**
 * Splits a text that grows (an answer being written) into settled blocks and open ones, so each
 * block is parsed and drawn once. A block settles once it ends in a blank line and two blocks follow
 * it: until then, more text can still make it part of a list or a table. Only the open blocks are
 * read again as text arrives; an open block that didn't change is the same object as before.
 *
 * An element that `allowedTags` draws and an HTML block opens (`<details>`, a blank line, then Markdown)
 * is one block with what it holds, up to the HTML block that closes it; until then, it's open and
 * holds the rest of the text.
 *
 * The last open list or table is read in parts of about a thousand characters of complete items or
 * rows, and so are the complete blocks of an element that holds the rest of the text, but those
 * that open or close an element or a table holds: as text arrives, only its last part is read
 * again, and `parseBlock` parses each complete part once.
 *
 * The end of a text settles nothing: should the text go on after all, its open blocks are read
 * again with what follows.
 *
 * Each block is parsed alone: a reference link (`[docs][d]`) whose definition (`[d]: https://…`) is
 * in another block stays text.
 */
export class MarkdownBlocks {
  readonly #allowedTags: AllowedTags | undefined;
  readonly #rules: HtmlRules;
  #text = '';
  #settled: readonly MarkdownBlock[] = [];
  /** How much of the text the settled blocks hold. */
  #settledLength = 0;
  /** The task items in the settled blocks. */
  #settledTasks = 0;
  /** The last update's open blocks, by where they start. */
  #open: ReadonlyMap<number, MarkdownBlock> = new Map();
  #continuation: Continuation | undefined;

  constructor(options: MarkdownBlocksOptions = {}) {
    this.#allowedTags = options.allowedTags;
    this.#rules = htmlRules(options.allowedTags);
  }

  /** Another `MarkdownBlocks` where this one is, which goes on without changing this one. */
  fork(): MarkdownBlocks {
    const fork = new MarkdownBlocks({allowedTags: this.#allowedTags});
    fork.#text = this.#text;
    fork.#settled = this.#settled;
    fork.#settledLength = this.#settledLength;
    fork.#settledTasks = this.#settledTasks;
    fork.#open = this.#open;
    fork.#continuation = this.#continuation;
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
      this.#continuation = undefined;
    }
    this.#text = text;
    const {groups, resumed} = this.#grouped(text);
    const blocks = groups.map((group) => joined(group.blocks.map(({block}) => block)));
    // Only the rule settles a block, also at the end of a text: it may go on after all.
    const settling = settledCount(blocks);
    this.#settle(blocks.slice(0, settling));
    const open = blocks.slice(settling);
    const inParts = openInParts(
      groups.slice(settling),
      open,
      this.#settledLength,
      this.#settledTasks,
      resumed,
      this.#rules,
    );
    this.#continuation = inParts?.continuation;
    return {settled: this.#settled, open: this.#opened(open, inParts)};
  }

  #settle(blocks: readonly LexedBlock[]) {
    const settled = [...this.#settled];
    for (const {source, tasks} of blocks) {
      settled.push(this.#blockAt(source, this.#settledLength, this.#settledTasks, whole));
      this.#settledLength += source.length;
      this.#settledTasks += tasks;
    }
    this.#settled = settled;
  }

  #opened(blocks: readonly LexedBlock[], inParts: InParts | undefined): MarkdownBlock[] {
    const open: MarkdownBlock[] = [];
    let start = this.#settledLength;
    let taskOffset = this.#settledTasks;
    for (const [index, {source, tasks}] of blocks.entries()) {
      const parts = index === inParts?.index ? inParts.parts : whole;
      open.push(this.#blockAt(source, start, taskOffset, parts));
      start += source.length;
      taskOffset += tasks;
    }
    this.#open = new Map(open.map((block) => [block.start, block]));
    return open;
  }

  /** The block at `start`: the same object as in the last update, also as it settles, if it didn't change. */
  #blockAt(source: string, start: number, taskOffset: number, parts: BlockParts): MarkdownBlock {
    const before = this.#open.get(start);
    if (before?.source === source && before.taskOffset === taskOffset) return before;
    const block = {source, start, taskOffset, ...parts};
    cutWith.set(block, this.#allowedTags);
    return block;
  }

  /**
   * The open blocks in groups: read again from after the complete parts of the last update's
   * element or long list or table, unless those no longer read as they did; else all again.
   */
  #grouped(text: string): Grouped {
    const continued = this.#continued(text);
    const groups = continued === null ? undefined : grouped(continued.blocks, this.#rules);
    if (groups !== undefined && partsFit(groups)) return {groups, resumed: continued?.resumed};
    const rest = text.slice(this.#settledLength);
    const blocks = lexedBlocks(rest, this.#rules) ?? [
      {kind: 'tokens', source: rest, tasks: drawnTasks(lexBlocks(rest), this.#rules), tokens: []},
    ];
    return {groups: grouped(blocks, this.#rules), resumed: undefined};
  }

  /**
   * The blocks of the text from the open blocks on, read again from where the last update's
   * continuation says; `null` when there's none, or when it no longer starts there.
   */
  #continued(text: string): Continued | null {
    const continuation = this.#continuation;
    if (continuation === undefined) return null;
    const {before, from, list} = continuation;
    if (list !== undefined) {
      const rest = partedRest(text, list, this.#rules);
      return rest === null ? null : {blocks: [...before, ...rest.blocks], resumed: rest.resumed};
    }
    const rest = lexedBlocks(text.slice(from), this.#rules);
    return rest === null ? null : {blocks: [...before, ...rest], resumed: undefined};
  }
}
