// A list of blocks as a browser lays out the raw HTML among them: the elements an allowlist's block
// tags open (`<details>`, `<table>`), what each holds (Markdown's blocks, other elements, and runs of
// inline content), and where each ends. It follows the browser's HTML parser, so a browser parses
// what React renders back as it is, and hydration can't fail:
//
// - a block tag closes a `<p>`, a heading closes the heading it's in, and the end of an HTML block,
//   or of a line that closes a tag, closes the `<p>`, heading or `<pre>` it leaves open;
// - `<li>`, `<dd>` and `<dt>` close the item before them, the table's parts the parts before them,
//   and a closing tag closes what's open inside its element, up to a table or a cell; a `</p>` that
//   closes nothing is an empty `<p>`;
// - an element left open closes at the end of the list;
// - an `<a>` that a block tag opens in holds each run after it, up to its `</a>`;
// - a table's parts outside a table are removed, what they hold staying, and a table's rows are in a
//   `<tbody>`;
// - anything else in a table's structure, which a browser would move in front of the table, shows
//   the HTML block that opened the table as written instead.
//
// Each block reads from where the block before it left the layout. Where something lands in a
// table's structure, reading starts again before the block that opened the table, which shows as
// written. Inline tags stay in their run, which parse.ts reads. Without an allowlist, no block tag
// draws: an HTML block is a run of Markdown and the formatting tags, or shows as written.
import type {Links, Token} from 'marked';

import type {LinkDefinitions} from './definitions.ts';
import {
  codeEnds,
  heldEnd,
  holdsTableParts,
  htmlBlockTokens,
  type AllowedTags,
  type HtmlRules,
  inlineAsWritten,
  isBlockTag,
  isBreak,
  isHeading,
  isTablePart,
  isVoid,
  literal,
  type OpeningTag,
  type OpenRaw,
  tokenTag,
} from './html.ts';
import {known, lexInline} from './lexer.ts';
import type {BlockNode} from './nodes.ts';
import type {UrlTransform} from './safety.ts';

/**
 * Blocks parsed on their own, which a list of blocks lays out as one block of Markdown's: a run of
 * an element's blocks that `MarkdownBlocks` cut, or a long list in its parts. `definitions`: the
 * text's link reference definitions, which its references find.
 */
export abstract class ParsedBlocks {
  abstract readonly source: string;

  abstract nodes(
    breaks: boolean,
    urlTransform: UrlTransform | undefined,
    allowedTags: AllowedTags | undefined,
    definitions?: LinkDefinitions,
  ): readonly BlockNode[];
}

export type FlowBlock = Token | ParsedBlocks;

/**
 * A part of a list of blocks: a block of Markdown's; a paragraph a closing tag cut; source shown as
 * written; a run of inline tokens; or an element and its parts. A table's `<tbody>` or `<tr>` that
 * the browser adds is `implied`: it isn't one of the tags written, which nest only so deep.
 */
export type FlowPart =
  | {readonly kind: 'block'; readonly token: Token}
  | {readonly kind: 'parsed'; readonly blocks: ParsedBlocks}
  | {readonly kind: 'paragraph'; readonly tokens: readonly Token[]}
  | {readonly kind: 'literal'; readonly text: string}
  | {readonly kind: 'run'; readonly tokens: readonly Token[]}
  | {
      readonly kind: 'element';
      readonly tag: OpeningTag;
      readonly implied: boolean;
      readonly parts: readonly FlowPart[];
    };

export interface BlockContext {
  readonly depth: number;
  readonly preformatted: boolean;
}

export const topLevel: BlockContext = {depth: 0, preformatted: false};

/**
 * Where a block of the list is. `raw`: in what raw HTML a block before it left open, an element
 * shown as written (`<script>`) or a comment; the block is held, and doesn't parse alone. `end`:
 * where that ends in the block's source, the rest reading as an HTML block's. Else, `held`: inside
 * what a block before it opened, an element or a table a browser moves; `alone`: the context it
 * parses in on its own as it parses here, unless it opens or closes elements.
 */
export type BlockPlace =
  | {readonly kind: 'raw'; readonly end: number | undefined}
  | {readonly kind: 'laidOut'; readonly held: boolean; readonly alone: BlockContext | undefined};

export interface Flow {
  /** The parts, built when asked for: a caller that only needs the places builds none. */
  readonly parts: () => FlowPart[];
  readonly places: readonly BlockPlace[];
}

const withoutEndingBreaks = (text: string): string => text.replace(/\n+$/, '');

export const htmlText = (token: {readonly text: string}): string => withoutEndingBreaks(token.text);

type Step =
  | {readonly kind: 'part'; readonly part: FlowPart}
  | {
      readonly kind: 'paragraph';
      readonly pieces: readonly (readonly Token[])[];
      readonly closing: readonly {readonly name: string; readonly token: Token}[];
    }
  | {readonly kind: 'inline'; readonly token: Token}
  | {readonly kind: 'open'; readonly tag: OpeningTag; readonly token: Token}
  | {readonly kind: 'close'; readonly name: string; readonly token: Token}
  | {readonly kind: 'end'};

interface BlockSteps {
  readonly steps: readonly Step[];
  /**
   * What shows as written of it should a table it opens move: text, which opens no table, so that
   * table can't move again.
   */
  readonly literal: string;
  /** What it leaves open, which holds the blocks after it. */
  readonly opens: OpenRaw | undefined;
}

const isSpace = (token: Token | undefined) =>
  token?.type === 'br' || (token?.type === 'text' && token.raw.trim() === '');

/** The `<a>` that `tokens` leave open, by its index, or -1: an `<a>` closes the one before it. */
function openLink(tokens: readonly Token[], rules: HtmlRules): number {
  let open = -1;
  for (const [index, token] of tokens.entries()) {
    const tag = tokenTag(token, rules);
    if (tag?.name === 'a') open = tag.kind === 'opening' ? index : -1;
  }
  return open;
}

function trimmed(tokens: readonly Token[]): Token[] {
  let start = 0;
  let end = tokens.length;
  while (start < end && isSpace(tokens[start])) start++;
  while (end > start && isSpace(tokens[end - 1])) end--;
  return tokens.slice(start, end);
}

const blank = (tokens: readonly Token[], rules: HtmlRules) =>
  tokens.every((token) =>
    known(token).type === 'html' ? tokenTag(token, rules)?.kind !== 'opening' : isSpace(token),
  );

/** A block's source as written, without the line breaks that end it. */
const literalText = (item: FlowBlock): string => {
  const block = item instanceof ParsedBlocks ? undefined : known(item);
  if (block?.type === 'space') return '';
  return block?.type === 'html' ? htmlText(block) : withoutEndingBreaks(source(item));
};

const literalSteps = (text: string): Step[] =>
  text === '' ? [] : [{kind: 'part', part: {kind: 'literal', text}}];

const source = (item: FlowBlock) => (item instanceof ParsedBlocks ? item.source : item.raw);

function htmlSteps(tokens: readonly Token[], rules: HtmlRules): Step[] {
  const code = codeEnds(tokens, rules);
  const steps: Step[] = [];
  for (let index = 0; index < tokens.length; index++) {
    const token = tokens[index];
    if (token === undefined) break;
    const codeEnd = code.get(index);
    if (codeEnd !== undefined) {
      for (const inCode of tokens.slice(index, codeEnd + 1))
        steps.push({kind: 'inline', token: inCode});
      index = codeEnd;
      continue;
    }
    const tag = tokenTag(token, rules);
    if (tag === null || !isBlockTag(tag.name)) steps.push({kind: 'inline', token});
    else if (tag.kind === 'opening') steps.push({kind: 'open', tag, token});
    else steps.push({kind: 'close', name: tag.name, token});
  }
  steps.push({kind: 'end'});
  return steps;
}

/**
 * A paragraph's steps: itself, or its pieces between the block tags its line closes, and then the
 * end of that line, as of an HTML block's.
 */
function paragraphSteps(token: Token, tokens: readonly Token[], rules: HtmlRules): Step[] {
  const code = codeEnds(tokens, rules);
  const pieces: Token[][] = [[]];
  const closing: {name: string; token: Token}[] = [];
  for (let index = 0; index < tokens.length; index++) {
    const inline = tokens[index];
    if (inline === undefined) break;
    const codeEnd = code.get(index);
    if (codeEnd !== undefined) {
      for (const inCode of tokens.slice(index, codeEnd + 1)) pieces.at(-1)?.push(inCode);
      index = codeEnd;
      continue;
    }
    const tag = tokenTag(inline, rules);
    if (tag?.kind === 'closing' && isBlockTag(tag.name)) {
      closing.push({name: tag.name, token: inline});
      pieces.push([]);
    } else pieces.at(-1)?.push(inline);
  }
  if (closing.length === 0) return [{kind: 'part', part: {kind: 'block', token}}];
  return [{kind: 'paragraph', pieces, closing}, {kind: 'end'}];
}

/**
 * The inline tokens of a paragraph or heading: marked's block pass, which `MarkdownBlocks` runs
 * alone, leaves them to its inline pass, which reads `links`.
 */
const inlineTokens = (
  block: {readonly text: string; readonly tokens: readonly Token[]},
  links: Links | undefined,
) => (block.tokens.length > 0 ? block.tokens : lexInline(block.text, links));

/** The steps of raw HTML `raw`, an HTML block's text, as `rules` read it. */
function rawSteps(raw: string, rules: HtmlRules): Pick<BlockSteps, 'steps' | 'opens'> {
  const tokens = htmlBlockTokens(raw, rules.htmlBlock(raw));
  if (tokens === null)
    return {steps: [{kind: 'part', part: {kind: 'literal', text: raw}}], opens: undefined};
  const {tokens: read, open} = inlineAsWritten(tokens, rules);
  return {steps: htmlSteps(read, rules), opens: open};
}

function blockSteps(token: FlowBlock, rules: HtmlRules, links: Links | undefined): BlockSteps {
  const steps = (steps: readonly Step[], opens?: OpenRaw): BlockSteps => ({
    steps,
    literal: literalText(token),
    opens,
  });
  if (token instanceof ParsedBlocks)
    return steps([{kind: 'part', part: {kind: 'parsed', blocks: token}}]);
  const block = known(token);
  if (block.type === 'space' || block.type === 'def') return steps([]);
  if (block.type === 'html' && !isBreak(htmlText(block), rules)) {
    const raw = rawSteps(htmlText(block), rules);
    return steps(raw.steps, raw.opens);
  }
  const part: Step[] = [{kind: 'part', part: {kind: 'block', token}}];
  if ((block.type !== 'paragraph' && block.type !== 'heading') || !block.text.includes('<'))
    return steps(part);
  const {tokens: read, open} = inlineAsWritten(inlineTokens(block, links), rules);
  return steps(block.type === 'paragraph' ? paragraphSteps(token, read, rules) : part, open);
}

interface Frame {
  readonly tag: OpeningTag;
  /** The block that opened it: should a browser move what a table holds, it shows as written. */
  readonly opener: number;
  readonly implied: boolean;
}

/**
 * Where reading is between two blocks: the open elements, innermost last, and how many tags past
 * the nesting limit are open.
 */
interface Cursor {
  readonly stack: readonly Frame[];
  readonly deeper: number;
}

const start: Cursor = {stack: [], deeper: 0};

type Change =
  | {readonly kind: 'open'; readonly tag: OpeningTag; readonly implied: boolean}
  | {readonly kind: 'close'; readonly count: number}
  | {readonly kind: 'add'; readonly part: FlowPart};

/**
 * A block read from a cursor: the cursor after it, and the changes it makes; or, where a browser
 * would move something it holds out of a table, the block that opened the table.
 */
type BlockRead =
  | {readonly kind: 'read'; readonly cursor: Cursor; readonly changes: readonly Change[]}
  | {readonly kind: 'moved'; readonly opener: number};

const impliedTag = (name: string): OpeningTag => ({kind: 'opening', name, attributes: new Map()});

const tagsIn = (stack: readonly Frame[]) => stack.filter((frame) => !frame.implied).length;

interface Within {
  readonly rules: HtmlRules;
  readonly depth: number;
  readonly container: string | undefined;
}

/**
 * Reads a block's steps from a cursor: the open elements as they open and close, and the changes to
 * the parts. A step that a browser would move out of a table gives the block that opened the table.
 */
class BlockReader {
  readonly #within: Within;
  #index = 0;
  #changes: Change[] = [];
  #stack: readonly Frame[] = [];
  #deeper = 0;
  #run: Token[] = [];
  /**
   * An `<a>` left open where a block tag opened, and how many elements were open around it: the
   * runs after it are in it up to its `</a>`, as a browser keeps a link around the blocks in it.
   */
  #link: {readonly token: Token; readonly depth: number} | undefined;

  constructor(within: Within) {
    this.#within = within;
  }

  /** Reads the block at `index` from `cursor`. */
  read(steps: readonly Step[], cursor: Cursor, index: number): BlockRead {
    this.#index = index;
    this.#changes = [];
    this.#run = [];
    this.#link = undefined;
    this.#stack = cursor.stack;
    this.#deeper = cursor.deeper;
    for (const step of steps) {
      const moved = this.#step(step);
      if (moved !== undefined) return {kind: 'moved', opener: moved};
    }
    const unchanged = this.#stack === cursor.stack && this.#deeper === cursor.deeper;
    const after = unchanged ? cursor : {stack: this.#stack, deeper: this.#deeper};
    return {kind: 'read', cursor: after, changes: this.#changes};
  }

  #step(step: Step): number | undefined {
    switch (step.kind) {
      case 'part':
        return this.#add(step.part);
      case 'paragraph':
        return this.#paragraph(step.pieces, step.closing);
      case 'inline':
        this.#run.push(step.token);
        return undefined;
      case 'open':
        return this.#open(step.tag, step.token);
      case 'close':
        return this.#close(step.name, step.token);
      case 'end':
        return this.#end();
    }
  }

  #top() {
    return this.#stack.at(-1)?.tag.name;
  }

  #tagDepth() {
    return this.#within.depth + tagsIn(this.#stack);
  }

  #inTableStructure() {
    const top = this.#top();
    return top !== undefined && holdsTableParts(top);
  }

  #innermostTable() {
    return this.#stack.map((frame) => frame.tag.name).lastIndexOf('table');
  }

  #movedTable() {
    return this.#stack[this.#innermostTable()]?.opener;
  }

  #closeTo(count: number) {
    if (count >= this.#stack.length) return;
    if (this.#link !== undefined && count < this.#link.depth) this.#link = undefined;
    this.#stack = this.#stack.slice(0, count);
    this.#changes.push({kind: 'close', count});
  }

  #push(tag: OpeningTag, implied: boolean) {
    this.#changes.push({kind: 'open', tag, implied});
    if (!isVoid(tag.name)) this.#stack = [...this.#stack, {tag, opener: this.#index, implied}];
  }

  #add(part: FlowPart) {
    if (this.#inTableStructure()) return this.#movedTable();
    this.#changes.push({kind: 'add', part});
    return undefined;
  }

  #endRun() {
    const run = this.#linked(this.#run);
    this.#run = [];
    const tokens = this.#top() === 'pre' ? run : trimmed(run);
    if (tokens.length === 0) return undefined;
    if (this.#inTableStructure())
      return blank(tokens, this.#within.rules) ? undefined : this.#movedTable();
    this.#changes.push({kind: 'add', part: {kind: 'run', tokens}});
    return undefined;
  }

  /**
   * A run in the `<a>` that a block tag opened in, as a link; up to an `<a>` it leaves open with
   * nothing in it yet, which the runs after it are in.
   */
  #linked(written: readonly Token[]): readonly Token[] {
    const {rules} = this.#within;
    const link = this.#link;
    const closing = written.findIndex((token) => tokenTag(token, rules)?.name === 'a');
    const run =
      link === undefined || (closing >= 0 && blank(written.slice(0, closing + 1), rules))
        ? written
        : [link.token, ...written];
    const open = openLink(run, rules);
    const token = run[open];
    if (token === undefined) this.#link = undefined;
    else if (token !== link?.token) this.#link = {token, depth: this.#stack.length};
    return token !== undefined && blank(run.slice(open + 1), rules) ? run.slice(0, open) : run;
  }

  #paragraph(
    pieces: readonly (readonly Token[])[],
    closing: readonly {readonly name: string; readonly token: Token}[],
  ) {
    let tokens = [...(pieces[0] ?? [])];
    for (const [index, {name, token}] of closing.entries()) {
      const next = pieces[index + 1] ?? [];
      const at = this.#deeper > 0 ? -1 : this.#closable(name);
      if (this.#deeper > 0) this.#deeper--;
      if (at < 0) {
        tokens.push(token, ...next);
        continue;
      }
      const moved = blank(tokens, this.#within.rules)
        ? undefined
        : this.#add({kind: 'paragraph', tokens});
      if (moved !== undefined) return moved;
      this.#closeTo(at);
      tokens = [...next];
    }
    return blank(tokens, this.#within.rules) ? undefined : this.#add({kind: 'paragraph', tokens});
  }

  #open(tag: OpeningTag, token: Token) {
    if (!isVoid(tag.name) && this.#tagDepth() >= this.#within.rules.nesting) {
      this.#deeper++;
      this.#run.push(literal(token.raw));
      return undefined;
    }
    const table = this.#innermostTable();
    // A browser ignores a table's part outside a table: the run it's in goes on.
    if (isTablePart(tag.name) && table < 0) return undefined;
    const moved = this.#endRun();
    if (moved !== undefined) return moved;
    if (isTablePart(tag.name)) {
      this.#openTablePart(tag, table);
      return undefined;
    }
    if (this.#top() === 'p') this.#closeTo(this.#stack.length - 1);
    if (isHeading(tag.name) && isHeading(this.#top() ?? '')) this.#closeTo(this.#stack.length - 1);
    if (this.#inTableStructure()) {
      if (tag.name !== 'table') return this.#movedTable();
      // A table in a table's structure closes that table, and opens after it.
      this.#closeTo(this.#innermostTable());
    }
    const item =
      tag.name === 'li' ? ['li'] : tag.name === 'dd' || tag.name === 'dt' ? ['dd', 'dt'] : [];
    if (item.length === 0 || this.#closesItem(item)) this.#push(tag, false);
    return undefined;
  }

  /**
   * Before `<li>`, `<dd>` or `<dt>`: closes the item of `names` it follows, through a `<div>` or a
   * `<p>`, as a browser does; every other element here is one of the parser's special ones, which
   * stop it. False should the item be the list item of Markdown's the list is in, which it can't
   * close: the tag is then removed.
   */
  #closesItem(names: readonly string[]): boolean {
    for (let index = this.#stack.length - 1; index >= 0; index--) {
      const name = this.#stack[index]?.tag.name ?? '';
      if (names.includes(name)) {
        this.#closeTo(index);
        return true;
      }
      if (name !== 'div' && name !== 'p') return true;
    }
    const {container} = this.#within;
    return container === undefined || !names.includes(container);
  }

  #openTablePart(tag: OpeningTag, table: number) {
    const clear = (names: readonly string[]) => {
      let index = this.#stack.length - 1;
      while (index > table && !names.includes(this.#stack[index]?.tag.name ?? '')) index--;
      this.#closeTo(index + 1);
    };
    if (tag.name === 'tr') {
      clear(['tbody', 'thead', 'tfoot']);
      if (this.#top() === 'table') this.#push(impliedTag('tbody'), true);
    } else if (tag.name === 'td' || tag.name === 'th') {
      clear(['tr', 'tbody', 'thead', 'tfoot']);
      if (this.#top() === 'table') this.#push(impliedTag('tbody'), true);
      if (this.#top() !== 'tr') this.#push(impliedTag('tr'), true);
    } else this.#closeTo(table + 1);
    this.#push(tag, false);
  }

  /**
   * Which open element `</name>` closes, or -1: its own, up to a table or a cell; any heading, for a
   * heading's.
   */
  #closable(name: string): number {
    const ofTable = name === 'table' || isTablePart(name);
    for (let index = this.#stack.length - 1; index >= 0; index--) {
      const open = this.#stack[index]?.tag.name ?? '';
      if (isHeading(name) ? isHeading(open) : open === name) return index;
      if (ofTable ? open === 'table' : ['table', 'td', 'th', 'caption'].includes(open)) return -1;
      if (name === 'li' && (open === 'ul' || open === 'ol')) return -1;
    }
    return -1;
  }

  #close(name: string, token: Token) {
    if (this.#deeper > 0) {
      this.#deeper--;
      this.#run.push(literal(token.raw));
      return undefined;
    }
    const at = this.#closable(name);
    // A browser ignores a closing tag that closes nothing, the run it's in going on; but a `</p>`,
    // which is an empty `<p>`.
    if (at < 0 && name !== 'p') return undefined;
    const moved = this.#endRun();
    if (moved !== undefined) return moved;
    if (at >= 0) this.#closeTo(at);
    else if (this.#inTableStructure()) return this.#movedTable();
    else {
      this.#push(impliedTag('p'), false);
      this.#closeTo(this.#stack.length - 1);
    }
    return undefined;
  }

  #end() {
    const moved = this.#endRun();
    if (moved !== undefined) return moved;
    for (let top = this.#top(); top === 'p' || top === 'pre' || isHeading(top ?? '');) {
      this.#closeTo(this.#stack.length - 1);
      top = this.#top();
    }
    return undefined;
  }
}

/** The parts the changes of each block of a list make, in order. */
function partsOf(blocks: readonly (readonly Change[])[]): FlowPart[] {
  const parts: FlowPart[] = [];
  const open: FlowPart[][] = [];
  for (const changes of blocks) {
    for (const change of changes) {
      const into = open.at(-1) ?? parts;
      if (change.kind === 'add') into.push(change.part);
      else if (change.kind === 'close') open.length = change.count;
      else {
        const element: FlowPart[] = [];
        into.push({kind: 'element', tag: change.tag, implied: change.implied, parts: element});
        if (!isVoid(change.tag.name)) open.push(element);
      }
    }
  }
  return parts;
}

/** A block read from what raw HTML before it left open: where that ends in its source, if it does. */
type RawBlockSteps = BlockSteps & {readonly end: number | undefined};

/**
 * Lays out `tokens`, a list of blocks inside `depth` tags, in the element `container` of
 * Markdown's, such as a list item's `li`. Past the rules' nesting, a block tag and its closing tag
 * show as written.
 *
 * Each block reads from the cursor the block before it left. Where something lands in a table's
 * structure, reading starts again at the cursor before the block that opened the table, which
 * shows as written from then on: as text, which opens no table, so each table moves once at most,
 * and the layout starts again once for each table at most.
 */
export function flow(
  tokens: readonly FlowBlock[],
  rules: HtmlRules,
  depth: number,
  {
    container,
    links,
  }: {readonly container?: string | undefined; readonly links?: Links | undefined} = {},
): Flow {
  const blocks: BlockSteps[] = [];
  // The blocks in what raw HTML before them left open.
  const inRaw: (RawBlockSteps | undefined)[] = [];
  let raw: OpenRaw | undefined;
  for (const token of tokens) {
    const held = raw === undefined ? undefined : rawBlockSteps(token, raw, rules);
    const block = held ?? blockSteps(token, rules, links);
    blocks.push(block);
    inRaw.push(held);
    raw = block.opens;
  }
  let tables: number | undefined;
  const reader = new BlockReader({rules, depth, container});
  const cursors: Cursor[] = [start];
  const changes: (readonly Change[])[] = [];
  // The tables a browser would move, by the blocks that open them: these show as written.
  const asWritten = new Set<number>();
  // The blocks in such a table: up to the last that a browser would move out of it.
  const inMovedTable: boolean[] = [];
  for (let index = 0; index < blocks.length;) {
    const block = blocks[index];
    const cursor = cursors[index];
    if (block === undefined || cursor === undefined) break;
    const steps = asWritten.has(index) ? literalSteps(block.literal) : block.steps;
    const read = reader.read(steps, cursor, index);
    if (read.kind === 'read') {
      changes[index] = read.changes;
      cursors[index + 1] = read.cursor;
      index++;
      continue;
    }
    tables ??= blocks.filter((block) =>
      block.steps.some((step) => step.kind === 'open' && step.tag.name === 'table'),
    ).length;
    if (asWritten.has(read.opener) || asWritten.size >= tables)
      throw new Error(`The table that block ${read.opener} opens moved again`);
    asWritten.add(read.opener);
    for (let held = read.opener + 1; held <= index; held++) inMovedTable[held] = true;
    index = read.opener;
  }
  return {
    parts: () => partsOf(changes),
    places: blocks.map((block, index): BlockPlace => {
      const rawBlock = inRaw[index];
      if (rawBlock !== undefined) return {kind: 'raw', end: rawBlock.end};
      const {stack, deeper} = cursors[index] ?? start;
      return {
        kind: 'laidOut',
        held: stack.length > 0 || deeper > 0 || inMovedTable[index] === true,
        alone: readsAsOneBlock(block)
          ? {depth: depth + tagsIn(stack), preformatted: stack.some(({tag}) => tag.name === 'pre')}
          : undefined,
      };
    }),
  };
}

/**
 * The steps of a block what a block before it left open holds, `open`, up to where that ends in it:
 * an element shown as written shows as written, a comment not at all; the rest reads as an HTML
 * block's.
 */
function rawBlockSteps(token: FlowBlock, open: OpenRaw, rules: HtmlRules): RawBlockSteps {
  const raw = withoutEndingBreaks(source(token));
  const held = heldEnd(raw, 0, open, rules);
  const inElement = open.kind === 'asWritten' || open.in !== undefined;
  if (held.kind !== 'ended') {
    const text = inElement ? raw : '';
    return {steps: literalSteps(text), literal: text, opens: held, end: undefined};
  }
  const end = held.at;
  const written = inElement ? raw.slice(0, end) : '';
  const rest = rawSteps(raw.slice(end), rules);
  const steps: Step[] = written === '' ? [] : [{kind: 'inline', token: literal(written)}];
  for (const step of rest.steps) steps.push(step);
  return {steps, literal: written + raw.slice(end), opens: rest.opens, end};
}

const readsAsOneBlock = (block: BlockSteps | undefined) => {
  const [step, ...more] = block?.steps ?? [];
  return (
    more.length === 0 &&
    step?.kind === 'part' &&
    (step.part.kind === 'block' || step.part.kind === 'parsed') &&
    block?.opens === undefined
  );
};
