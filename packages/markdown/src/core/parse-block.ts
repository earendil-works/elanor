import type {MarkdownBlock, MarkdownBlockPart} from './blocks.ts';
import type {BlockNode, ListNode, TableNode} from './nodes.ts';
import {parse, type ParseOptions} from './parse.ts';
import {repairOpenEnd} from './repair.ts';

/**
 * `parse`'s options, but `taskOffset`, which the block has, and `allowedTags`: a block draws the
 * default tags.
 */
export interface ParseBlockOptions extends Omit<ParseOptions, 'taskOffset' | 'allowedTags'> {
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
    return {...first, body: tables.flatMap((table) => table.body), columnWidths};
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
  const {breaks, open = false, urlTransform} = options;
  const {text, held} = open ? repairOpenEnd(block.source) : {text: block.source, held: ''};
  return {nodes: parse(text, {breaks, taskOffset: block.taskOffset, urlTransform}), held};
}

/**
 * A block from `MarkdownBlocks`, parsed: what `parse` makes of its source, repaired when it's `open`
 * as `repairOpenEnd` repairs it. A long list or table, which `MarkdownBlocks` reads in parts (the
 * block's `parts`), is parsed in them: each complete part once, and only its last part again, so a
 * list or table that grows as it's written takes time in proportion to its length. A block without
 * parts parses whole.
 */
export function parseBlock(block: MarkdownBlock, options: ParseBlockOptions = {}): ParsedBlock {
  const {breaks = false, open = false, urlTransform} = options;
  const {parts} = block;
  if (parts === undefined) return parseWhole(block, options);
  const {head, complete, last} = parts;
  const nodes = complete.flatMap((part) => onlyPartNode(part.nodes(breaks, urlTransform)) ?? []);
  const lastRead = head + last.source;
  const repaired = open ? repairOpenEnd(lastRead) : {text: lastRead, held: ''};
  const lastNodes = parse(repaired.text, {breaks, taskOffset: last.taskOffset, urlTransform});
  const lastNode = onlyPartNode(lastNodes);
  if (nodes.length < complete.length || (lastNode === undefined && lastNodes.length > 0))
    return parseWhole(block, options);
  const node = joined(lastNode === undefined ? nodes : [...nodes, lastNode], complete);
  return node === undefined ? parseWhole(block, options) : {nodes: [node], held: repaired.held};
}
