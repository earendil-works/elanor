import type {Token} from 'marked';

import {
  type Defined,
  defines,
  type LinkDefinitions,
  links,
  TextDefinitions,
} from './definitions.ts';
import {delimiterRow} from './delimiter-row.ts';
import {type BlockContext, flow, type FlowBlock, ParsedBlocks, topLevel} from './flow.ts';
import {type AllowedTags, type HtmlRules, holdsBlocks, htmlRules, isBlockTag} from './html.ts';
import {known, lexBlocks, lexInline, normalizeLineBreaks} from './lexer.ts';
import {maxTableCells} from './limits.ts';
import type {BlockNode} from './nodes.ts';
import {lexedWith, parseIn, readable} from './parse.ts';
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
  /**
   * The link reference definitions of the text, which its reference links find wherever they are in
   * the text, its own among them once their lines end. None for a block built by hand, which finds
   * only its own, as `parse` does.
   */
  readonly definitions?: LinkDefinitions | undefined;
} & BlockParts;

/** A block `MarkdownBlocks` cut, with the text's definitions. */
export type CutBlock = MarkdownBlock & {readonly definitions: LinkDefinitions};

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
 * made of one can be kept by its identity; but a block that shows otherwise once a definition its
 * reference link finds arrives or changes becomes a new object, with the same source and place.
 * `open`: the rest, which more text can still change.
 */
export interface MarkdownBlocksUpdate {
  readonly settled: readonly MarkdownBlock[];
  readonly open: readonly MarkdownBlock[];
  /**
   * The block the text grows in while it's `writing`: the last open block, which `parseBlock` reads
   * as `open`. `undefined` once the text is complete.
   */
  readonly growing: MarkdownBlock | undefined;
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
      readonly definitions: LinkDefinitions | undefined;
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
   * The part's nodes, parsed once for each `breaks`, and again for another `urlTransform`,
   * `allowedTags` or `definitions`, its block's.
   */
  nodes(
    breaks: boolean,
    urlTransform: UrlTransform | undefined,
    allowedTags: AllowedTags | undefined,
    definitions?: LinkDefinitions,
  ): readonly BlockNode[] {
    const parsed = this.#parsed.get(breaks);
    if (
      parsed !== undefined &&
      parsed.urlTransform === urlTransform &&
      parsed.allowedTags === allowedTags &&
      parsed.definitions === definitions
    )
      return parsed.nodes;
    const read = {breaks, taskOffset: this.taskOffset, urlTransform, allowedTags};
    const nodes = parseIn(this.context, this.head + this.source, read, definitions);
    this.#parsed.set(breaks, {urlTransform, allowedTags, definitions, nodes});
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
 * A top-level block's source, the blank lines after it included, the task items it draws and the
 * link reference definitions marked keeps in it; and its tokens, one, none for blank lines, or, in
 * an element, the run of complete blocks it is, parsed once as a part, which lays out as one block.
 */
type LexedBlock = {
  readonly source: string;
  readonly tasks: number;
  readonly definitions: readonly Defined[];
} & (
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

/**
 * A link reference definition (`[d]: https://…`): `MarkdownBlocks` reads the text's as it lexes
 * its blocks, never a complete part again.
 */
function hasDefinition(tokens: readonly Token[]): boolean {
  return tokens.map(known).some((token) => {
    if (token.type === 'def') return true;
    if (token.type === 'blockquote') return hasDefinition(token.tokens);
    if (token.type === 'list') return token.items.some((item) => hasDefinition(item.tokens));
    return false;
  });
}

/** Whether `text` may hold a link reference definition: its label ends in `]:`. */
const mayDefine = (text: string) => text.includes(']:');

/** The link reference definitions marked keeps in `text`, in the order of the text. */
function keptIn(text: string): Defined[] {
  const kept: Defined[] = [];
  lexBlocks(text, (defined) => kept.push(defined));
  return kept;
}

/**
 * `text`'s top-level blocks as marked's block pass cuts it, each with the blank lines after it (and
 * before it, at the start), so their sources add up to `text`; or `null` should marked's tokens ever
 * not add up to what it read. Each has the task items it draws where it stands alone: `grouped`
 * places it.
 */
function lexedBlocks(text: string, rules: HtmlRules): LexedBlock[] | null {
  const blocks: {
    kind: 'tokens';
    source: string;
    tasks: number;
    definitions: Defined[];
    tokens: Token[];
  }[] = [];
  const kept: Defined[][] = [];
  const tokens = lexBlocks(
    text,
    mayDefine(text) ? (defined, token) => (kept[token] ??= []).push(defined) : undefined,
  );
  let blankBefore = '';
  for (const [index, token] of tokens.entries()) {
    const last = blocks.at(-1);
    if (token.type !== 'space') {
      const source = blankBefore + token.raw;
      const definitions = kept[index] ?? [];
      blocks.push({
        kind: 'tokens',
        source,
        tasks: tasksIn(token, rules),
        definitions,
        tokens: [token],
      });
      blankBefore = '';
    } else if (last === undefined) blankBefore += token.raw;
    else last.source += token.raw;
  }
  if (blankBefore !== '')
    blocks.push({kind: 'tokens', source: blankBefore, tasks: 0, definitions: [], tokens: []});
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
    definitions: first.definitions,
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
 * still take in what follows. (No text tried so far fails without it: tests/blocks.test.ts.) A
 * block that `waits` for a definition doesn't settle either.
 */
function settledCount(
  blocks: readonly LexedBlock[],
  waits: (block: LexedBlock) => boolean,
): number {
  let count = 0;
  while (count < blocks.length - 2) {
    const block = blocks[count];
    if (block === undefined || !endsInBlankLine.test(block.source) || waits(block)) break;
    count++;
  }
  return count;
}

const tag = /<(\/?)([A-Za-z][\w-]*)|<[!?]/g;

/**
 * Whether `text` has a tag that changes where `rules` lay out blocks: an element's closing tag, or
 * an opening tag or a comment that holds the blocks after it.
 */
const laysOut = (text: string, rules: HtmlRules) =>
  [...text.matchAll(tag)].some(([, closing, name]) => {
    if (name === undefined) return true;
    const lower = name.toLowerCase();
    return closing === '/' ? isBlockTag(lower) : rules.asWritten.has(lower);
  });

/**
 * Whether a link reference definition still to arrive may change where `block`'s elements end or
 * what they hold, as `rules` lay them out with `definitions`: a tag in the label of a reference
 * link (`[x][</details>]`, `[x][<textarea>]`) is the link's once the label is defined.
 */
function awaitsDefinition(
  block: LexedBlock,
  rules: HtmlRules,
  definitions: LinkDefinitions,
  allowedTags: AllowedTags | undefined,
): boolean {
  if (!holdsBlocks(rules)) return false;
  return tokensOf(block).some((token) => {
    const read = known(token);
    if (read.type !== 'paragraph' && read.type !== 'heading') return false;
    if (!laysOut(read.text, rules)) return false;
    const lookedUp = new Set<string>();
    lexInline(readable(read.text, {allowedTags}), links(definitions, lookedUp));
    return [...lookedUp].some((label) => laysOut(label, rules) && !defines(definitions, label));
  });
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

/** `blocks` in groups: an element's blocks one group, laid out with the text's `definitions`. */
function grouped(
  blocks: readonly LexedBlock[],
  rules: HtmlRules,
  definitions: LinkDefinitions,
): Group[] {
  const places = holdsBlocks(rules)
    ? flow(blocks.flatMap(laidOut), rules, 0, {links: links(definitions)}).places
    : [];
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
    definitions: blocks.flatMap((block) => block.definitions),
    tokens: blocks.flatMap(tokensOf),
  };
};

interface HeldCut {
  readonly complete: readonly LexedBlock[];
  readonly count: number;
  readonly length: number;
}

/**
 * An element's blocks, `group`, read in parts: its complete blocks (as settling has them, a block
 * that `waits` for a definition not), each run of them that reads alone a part once it reaches
 * `partLength` or another block ends it. `undefined` for an element whose content shows as written,
 * and for one with a link reference definition.
 */
function cutHeld(
  group: Group,
  taskOffset: number,
  waits: (block: LexedBlock) => boolean,
): HeldCut | undefined {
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
    add({kind: 'part', source, tasks: runTasks, definitions: [], part}, end);
    run = null;
  };
  const blocks = group.blocks.map(({block}) => block);
  const settling = group.blocks.slice(0, settledCount(blocks, waits));
  for (const [index, {block, alone}] of settling.entries()) {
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
 * a long list or table it grows in, once it has a complete part. `undefined` for an element that
 * can't be read in parts.
 */
function heldInParts(
  group: Group,
  block: LexedBlock,
  before: readonly LexedBlock[],
  start: number,
  taskOffset: number,
  resumed: Resumed | undefined,
  rules: HtmlRules,
  waits: (block: LexedBlock) => boolean,
): Omit<InParts, 'index'> | undefined {
  const cut = cutHeld(group, taskOffset, waits);
  const growing = group.blocks.at(-1);
  if (cut === undefined || growing === undefined) return undefined;
  const at = block.source.length - growing.block.source.length;
  const growingTasks = taskOffset + block.tasks - growing.block.tasks;
  const listed =
    growing.alone === undefined || !isListOrTable(growing.block)
      ? undefined
      : cutParts(growing.block, start + at, growingTasks, growing.alone, resumed, rules);
  if (listed === undefined || listed.complete.length === 0)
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
 * rest of the text; else the last long list or table, read again from where it starts, or, until
 * it has a complete part, with the blocks before it when the one right before may still change.
 */
function openInParts(
  groups: readonly Group[],
  blocks: readonly LexedBlock[],
  start: number,
  taskOffset: number,
  resumed: Resumed | undefined,
  rules: HtmlRules,
  waits: (block: LexedBlock) => boolean,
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
      waits,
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
  // Until it has a complete part, a list read on its own would miss what the block before it may
  // still change: a definition whose title goes on in it, or a label that holds what follows.
  const previous = blocks[index - 1];
  const changing = previous !== undefined && (mayDefine(previous.source) || waits(previous));
  if (parts === undefined && changing) return undefined;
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

/** The blocks an update gave as `growing`. */
const grown = new WeakSet<MarkdownBlock>();

/**
 * Whether `MarkdownBlocks` cut `block` but no update gave it as `growing`: it was cut as though
 * the text were complete. Never one built by hand.
 */
export const cutWithoutWriting = (block: MarkdownBlock): boolean =>
  cutWith.has(block) && !grown.has(block);

export interface MarkdownBlocksOptions {
  /**
   * The raw HTML drawn, such as `githubTags`: see `AllowedTags`. Without it, raw HTML shows as
   * written, but for a few formatting tags, such as `<kbd>` and `<sub>`, without their attributes.
   * Define it outside your component: a new object reads every block again.
   */
  readonly allowedTags?: AllowedTags | undefined;
}

/** What `MarkdownBlocks.update` reads a text with. */
export interface MarkdownBlocksUpdateOptions {
  /**
   * More text is on its way: the text grows in its last open block, the update's `growing`. A link
   * reference definition reaches the reference links once its line ends, so a half-typed address
   * never shows. Without it, the text is complete as it is.
   */
  readonly writing?: boolean | undefined;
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
 * Each block is parsed alone, with the link reference definitions (`[d]: https://…`) of the whole
 * text, settled blocks and open ones, as its `definitions`: a reference link (`[docs][d]`) finds
 * its definition anywhere in the text. A block that shows otherwise once a definition it looks up
 * arrives or changes is made anew, a settled one too, with the same source and place: only it
 * parses again.
 */
export class MarkdownBlocks {
  readonly #allowedTags: AllowedTags | undefined;
  readonly #rules: HtmlRules;
  #text = '';
  #settled: readonly CutBlock[] = [];
  /** How much of the text the settled blocks hold. */
  #settledLength = 0;
  /** The task items in the settled blocks. */
  #settledTasks = 0;
  /** The last update's open blocks, by where they start. */
  #open: ReadonlyMap<number, CutBlock> = new Map();
  #continuation: Continuation | undefined;
  #definitions: TextDefinitions;

  constructor(options: MarkdownBlocksOptions = {}) {
    this.#allowedTags = options.allowedTags;
    this.#rules = htmlRules(options.allowedTags);
    this.#definitions = this.#textDefinitions();
  }

  #textDefinitions(): TextDefinitions {
    const allowedTags = this.#allowedTags;
    return new TextDefinitions((block, definitions) =>
      lexedWith(block.source, definitions, allowedTags),
    );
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
    fork.#definitions = this.#definitions.fork();
    return fork;
  }

  /**
   * `written`'s blocks, `written` being the last update's text and what arrived since. A text that
   * doesn't continue the last one starts over.
   */
  update(
    written: string,
    {writing = false}: MarkdownBlocksUpdateOptions = {},
  ): MarkdownBlocksUpdate {
    const text = normalizeLineBreaks(written);
    // V8 compares equal strings many times faster than `startsWith` goes through a prefix.
    if (text.slice(0, this.#text.length) !== this.#text) {
      this.#settled = [];
      this.#settledLength = 0;
      this.#settledTasks = 0;
      this.#open = new Map();
      this.#continuation = undefined;
      this.#definitions = this.#textDefinitions();
    }
    this.#text = text;
    const endedLines = writing ? text.lastIndexOf('\n') + 1 : text.length;
    const {groups, resumed, changed} = this.#grouped(text, endedLines);
    const blocks = groups.map((group) => joined(group.blocks.map(({block}) => block)));
    const waits = (block: LexedBlock) =>
      awaitsDefinition(block, this.#rules, this.#definitions.current, this.#allowedTags);
    // Only the rule settles a block, also at the end of a text: it may go on after all.
    const settling = settledCount(blocks, waits);
    const open = blocks.slice(settling);
    this.#definitions.settle(
      this.#readable(blocks.slice(0, settling).flatMap((block) => block.definitions)),
    );
    this.#settle(blocks.slice(0, settling));
    const inParts = openInParts(
      groups.slice(settling),
      open,
      this.#settledLength,
      this.#settledTasks,
      resumed,
      this.#rules,
      waits,
    );
    this.#continuation = inParts?.continuation;
    const made = {settled: this.#settled, open: this.#opened(open, inParts)};
    const {settled, open: opened} =
      changed.size === 0
        ? made
        : this.#definitions.renewed(made, changed, (block) => this.#renewed(block));
    this.#settled = settled;
    this.#open = new Map(opened.map((block) => [block.start, block]));
    const growing = writing ? opened.at(-1) : undefined;
    if (growing !== undefined) grown.add(growing);
    return {settled, open: opened, growing};
  }

  /**
   * The link reference definitions of `blocks`, the open blocks from where the settled ones end,
   * as far as they're on the lines that end before `endedLines`.
   */
  #written(blocks: readonly LexedBlock[], endedLines: number): readonly Defined[] {
    const written: Defined[] = [];
    let start = this.#settledLength;
    for (const {source, definitions} of blocks) {
      const end = start + source.length;
      if (end <= endedLines) written.push(...definitions);
      else if (start < endedLines && definitions.length > 0)
        written.push(...keptIn(source.slice(0, endedLines - start)));
      start = end;
    }
    return this.#readable(written);
  }

  /** `definitions` as `parse` reads them with the blocks' `allowedTags`: see `readable`. */
  #readable(definitions: readonly Defined[]): readonly Defined[] {
    const allowedTags = this.#allowedTags;
    if (allowedTags === undefined) return definitions;
    const read = (text: string) => readable(text, {allowedTags});
    return definitions.map(([label, {href, title}]) => [
      read(label),
      {href: read(href), title: title === null ? null : read(title)},
    ]);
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

  #opened(blocks: readonly LexedBlock[], inParts: InParts | undefined): CutBlock[] {
    const open: CutBlock[] = [];
    let start = this.#settledLength;
    let taskOffset = this.#settledTasks;
    for (const [index, {source, tasks}] of blocks.entries()) {
      const parts = index === inParts?.index ? inParts.parts : whole;
      open.push(this.#blockAt(source, start, taskOffset, parts));
      start += source.length;
      taskOffset += tasks;
    }
    return open;
  }

  /**
   * The block at `start`: the same object as in the last update, also as it settles, if it didn't
   * change; else a new one, with the text's definitions.
   */
  #blockAt(source: string, start: number, taskOffset: number, parts: BlockParts): CutBlock {
    const before = this.#open.get(start);
    if (before?.source === source && before.taskOffset === taskOffset) return before;
    const block = {source, start, taskOffset, ...parts, definitions: this.#definitions.current};
    cutWith.set(block, this.#allowedTags);
    return block;
  }

  /** `block` made anew with the text's definitions, with which it shows otherwise. */
  #renewed(block: CutBlock): CutBlock {
    const renewed = {...block, definitions: this.#definitions.current};
    cutWith.set(renewed, this.#allowedTags);
    return renewed;
  }

  /**
   * The open blocks in groups, laid out with the text's definitions: read again from after the
   * complete parts of the last update's element or long list or table, unless those no longer read
   * as they did; else all again. Reads their definitions on the lines that end before `endedLines`
   * into the text's, and gives the labels whose definition `changed`.
   */
  #grouped(text: string, endedLines: number): Grouped & {readonly changed: ReadonlySet<string>} {
    const changed = new Set<string>();
    const read = (blocks: readonly LexedBlock[]) => {
      for (const label of this.#definitions.read(this.#written(blocks, endedLines)))
        changed.add(label);
      return this.#definitions.current;
    };
    const continued = this.#continued(text);
    if (continued !== null) {
      const groups = grouped(continued.blocks, this.#rules, read(continued.blocks));
      if (partsFit(groups)) return {groups, resumed: continued.resumed, changed};
    }
    const rest = text.slice(this.#settledLength);
    const blocks = lexedBlocks(rest, this.#rules) ?? [
      {
        kind: 'tokens',
        source: rest,
        tasks: drawnTasks(lexBlocks(rest), this.#rules),
        definitions: keptIn(rest),
        tokens: [],
      },
    ];
    return {groups: grouped(blocks, this.#rules, read(blocks)), resumed: undefined, changed};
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
