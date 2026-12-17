import {
  type MarkdownBlockPart,
  type MarkdownBlock,
  type MarkdownBlockParts,
  type MarkdownHeldParts,
} from './blocks.ts';
import type {LinkDefinitions} from './definitions.ts';
import {type BlockContext, ParsedBlocks, topLevel} from './flow.ts';
import type {BlockNode, ListNode, TableNode} from './nodes.ts';
import {parseIn, type ParseOptions, parseWithParts} from './parse.ts';
import {repairOpenEnd} from './repair.ts';

/**
 * `parse`'s options, but `taskOffset`, which the block has. `allowedTags`: the allowlist the block's
 * `MarkdownBlocks` cut the text with.
 */
export interface ParseBlockOptions extends Omit<ParseOptions, 'taskOffset'> {
  /**
   * The block is where a text being written grows: the last open block, while it's written. Its end
   * is repaired, as `repairOpenEnd` repairs it: a long list's or table's last part.
   */
  readonly open?: boolean | undefined;
}

/** A block's nodes, and the end of its source held back until more arrives. */
export interface ParsedBlock {
  readonly nodes: readonly BlockNode[];
  readonly held: string;
}

type PartNode = ListNode | TableNode;

/** The list or table `nodes` hold, when it's their only node. */
function onlyPartNode(nodes: readonly BlockNode[]): PartNode | undefined {
  const [node, ...more] = nodes;
  return more.length === 0 && (node?.type === 'list' || node?.type === 'table') ? node : undefined;
}

/** marked's rule: an item that ends in a blank line, another item after it, makes its list loose. */
const endsInBlankLine = /\n[ \t]*\n[ \t]*$/;

/** Whether `source` ends in a blank line, read from its trailing spaces only. */
const blankLineAtEnd = (source: string) =>
  endsInBlankLine.test(source.slice(source.trimEnd().length));

/**
 * The column widths each long table last had, by its first complete part: a table keeps the same
 * array while its widths stay the same, so its complete rows, which keep their nodes, keep their
 * props.
 */
const lastWidths = new WeakMap<MarkdownBlockPart, readonly number[]>();

function stableWidths(parts: readonly MarkdownBlockPart[], widths: readonly number[]) {
  const [first] = parts;
  if (first === undefined) return widths;
  const last = lastWidths.get(first);
  if (last?.length === widths.length && last.every((width, column) => width === widths[column]))
    return last;
  lastWidths.set(first, widths);
  return widths;
}

/** The list or table that `nodes`, its parts' in order, make together. */
function joined(
  nodes: readonly PartNode[],
  parts: readonly MarkdownBlockPart[],
): PartNode | undefined {
  const [first] = nodes;
  if (first?.type === 'table') {
    const tables = nodes.filter((node) => node.type === 'table');
    if (tables.length < nodes.length) return undefined;
    const columnWidths = first.columnWidths.map((_, column) =>
      Math.max(...tables.map((table) => table.columnWidths[column] ?? 0)),
    );
    const body = tables.flatMap((table) => table.body);
    return {...first, body, columnWidths: stableWidths(parts, columnWidths)};
  }
  const lists = nodes.filter((node) => node.type === 'list');
  if (first === undefined || lists.length < nodes.length) return undefined;
  if (lists.some((list) => list.ordered !== first.ordered)) return undefined;
  const loose = lists.some(
    (list, index) =>
      list.loose ||
      (index > 0 && list.children.length > 0 && blankLineAtEnd(parts[index - 1]?.source ?? '')),
  );
  const children = lists.flatMap((list) => list.children);
  return {...first, loose, children};
}

/** `block` as a whole: repaired, when open, and parsed. */
function parseWhole(block: MarkdownBlock, options: ParseBlockOptions): ParsedBlock {
  const {breaks, open = false, urlTransform, allowedTags} = options;
  const {text, held} = open
    ? repairOpenEnd(block.source, allowedTags)
    : {text: block.source, held: ''};
  const read = {breaks, taskOffset: block.taskOffset, urlTransform, allowedTags};
  return {nodes: parseIn(topLevel, text, read, block.definitions), held};
}

/**
 * A long list's or table's parts, in `context`, with the text's `definitions`: each complete part
 * parsed once, and the last again, repaired when open. `undefined` should they not make one list or
 * table.
 */
function parseParts(
  {head, complete, last}: MarkdownBlockParts,
  options: ParseBlockOptions,
  context: BlockContext,
  definitions: LinkDefinitions | undefined,
): ParsedBlock | undefined {
  const {breaks = false, open = false, urlTransform, allowedTags} = options;
  const nodes = complete.flatMap(
    (part) => onlyPartNode(part.nodes(breaks, urlTransform, allowedTags, definitions)) ?? [],
  );
  const lastRead = head + last.source;
  const repaired = open ? repairOpenEnd(lastRead, allowedTags) : {text: lastRead, held: ''};
  const lastNodes = parseIn(
    context,
    repaired.text,
    {breaks, taskOffset: last.taskOffset, urlTransform, allowedTags},
    definitions,
  );
  const lastNode = onlyPartNode(lastNodes);
  if (nodes.length < complete.length || (lastNode === undefined && lastNodes.length > 0))
    return undefined;
  const node = joined(lastNode === undefined ? nodes : [...nodes, lastNode], complete);
  return node === undefined ? undefined : {nodes: [node], held: repaired.held};
}

class ListInParts extends ParsedBlocks {
  readonly source: string;
  readonly #nodes: readonly BlockNode[];

  constructor(source: string, nodes: readonly BlockNode[]) {
    super();
    this.source = source;
    this.#nodes = nodes;
  }

  nodes(): readonly BlockNode[] {
    return this.#nodes;
  }
}

/**
 * Where an element's block grows: its last blocks, repaired when open; or a long list or table
 * there, in its parts. `undefined` should the parts not make one list or table.
 */
function growingEnd(
  last: MarkdownHeldParts['last'],
  options: ParseBlockOptions,
  definitions: LinkDefinitions | undefined,
): {readonly pieces: readonly (string | ParsedBlocks)[]; readonly held: string} | undefined {
  const {open = false, allowedTags} = options;
  if (last.list === undefined) {
    const {text, held} = open
      ? repairOpenEnd(last.source, allowedTags)
      : {text: last.source, held: ''};
    return {pieces: [text], held};
  }
  const {start, parts, context} = last.list;
  const parsed = parseParts(parts, options, context, definitions);
  if (parsed === undefined) return undefined;
  const list = new ListInParts(last.source.slice(start), parsed.nodes);
  return {pieces: [last.source.slice(0, start), list], held: parsed.held};
}

function parseHeld(
  {taskOffset, definitions}: MarkdownBlock,
  {complete, last}: MarkdownHeldParts,
  options: ParseBlockOptions,
): ParsedBlock | undefined {
  const {breaks = false, urlTransform, allowedTags} = options;
  const end = growingEnd(last, options, definitions);
  if (end === undefined) return undefined;
  const nodes = parseWithParts(
    [...complete, ...end.pieces],
    {breaks, taskOffset, urlTransform, allowedTags},
    definitions,
  );
  return nodes === undefined ? undefined : {nodes, held: end.held};
}

/**
 * A block from `MarkdownBlocks`: what `parse` makes of its source, repaired when it's `open` as
 * `repairOpenEnd` repairs it, its reference links finding the text's definitions (the block's
 * `definitions`), its own among them once their lines end. A long list or table, or an element
 * that holds the blocks after it, which `MarkdownBlocks` reads in parts (the block's `parts` or
 * `held`), is parsed in them: each complete part once, and only its last part again, so a block
 * that grows as it's written takes time in proportion to its length. A block without parts parses
 * whole.
 */
export function parseBlock(block: MarkdownBlock, options: ParseBlockOptions = {}): ParsedBlock {
  const inParts =
    block.held !== undefined
      ? parseHeld(block, block.held, options)
      : block.parts === undefined
        ? undefined
        : parseParts(block.parts, options, topLevel, block.definitions);
  return inParts ?? parseWhole(block, options);
}
