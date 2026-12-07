// Properties of a text streamed in one character at a time, as functions of what streams it, so a
// stand-in can show that each one fails where it should. Each throws an error naming the first
// prefix that breaks it.
import {MarkdownBlocks, parse, repairOpenEnd} from '../../src/core/index.ts';
import type {
  BlockNode,
  InlineNode,
  MarkdownBlocksUpdate,
  ParseOptions,
  RepairedEnd,
} from '../../src/core/index.ts';
import {taskItems} from '../support/tasks.ts';
import {toHtml} from '../support/to-html.ts';

export interface Streaming {
  readonly createBlocks: () => {update(text: string, writing: boolean): MarkdownBlocksUpdate};
  readonly parse: (text: string, options: ParseOptions) => readonly BlockNode[];
  readonly repairOpenEnd: (source: string) => RepairedEnd;
}

export const core: Streaming = {createBlocks: () => new MarkdownBlocks(), parse, repairOpenEnd};

/** Each prefix of `text` while it's written, then `text` once it's complete. */
function* stream(text: string): Generator<{text: string; writing: boolean}> {
  for (let end = 1; end <= text.length; end++) yield {text: text.slice(0, end), writing: true};
  yield {text, writing: false};
}

const at = (prefix: string) => `after ${JSON.stringify(prefix.slice(-24))} (${prefix.length})`;

/** Parses blocks in order, each numbering its task items after those of the blocks before it. */
function parseInOrder(streaming: Streaming, sources: readonly string[]): BlockNode[][] {
  let taskOffset = 0;
  return sources.map((source) => {
    const nodes = [...streaming.parse(source, {breaks: false, taskOffset})];
    taskOffset += taskItems(nodes).filter((task) => task !== null).length;
    return nodes;
  });
}

/** A block, once settled, keeps its source; the blocks add up to the text; a complete text has no open rest. */
export function settledBlocksNeverChange(streaming: Streaming, text: string): void {
  const blocks = streaming.createBlocks();
  let settled: readonly string[] = [];
  for (const prefix of stream(text)) {
    const update = blocks.update(prefix.text, prefix.writing);
    const changed = settled.findIndex((source, index) => update.settled[index] !== source);
    if (changed !== -1) {
      const now = update.settled[changed];
      throw new Error(
        `Settled block ${changed} changed ${at(prefix.text)}: ${JSON.stringify(settled[changed])} ${now === undefined ? 'is open again' : `became ${JSON.stringify(now)}`}`,
      );
    }
    if (update.settled.join('') + update.open !== prefix.text) {
      throw new Error(`The blocks don't add up to the text ${at(prefix.text)}`);
    }
    if (!prefix.writing && update.open !== '') {
      throw new Error(`The complete text has an open rest: ${JSON.stringify(update.open)}`);
    }
    settled = update.settled;
  }
}

/**
 * Parsing each block once, as it settles, ends with the nodes parsing the whole text once gives,
 * task numbers included.
 */
export function streamingEndsAsWhole(streaming: Streaming, text: string): void {
  const blocks = streaming.createBlocks();
  const parsed: BlockNode[][] = [];
  for (const prefix of stream(text)) {
    const {settled} = blocks.update(prefix.text, prefix.writing);
    // Blocks parsed once stay as they were parsed, even if they changed after settling.
    parsed.push(...parseInOrder(streaming, settled).slice(parsed.length));
  }
  const streamed = parsed.flat();
  const whole = streaming.parse(text, {breaks: false, taskOffset: 0});
  if (JSON.stringify(streamed) !== JSON.stringify(whole)) {
    throw new Error(
      `Streamed:\n${toHtml(streamed)}\ndiffers from the whole text parsed once:\n${toHtml(whole)}`,
    );
  }
}

function* blockNodes(nodes: readonly BlockNode[]): Generator<BlockNode> {
  for (const node of nodes) {
    yield node;
    if (node.type === 'blockquote') yield* blockNodes(node.children);
    if (node.type === 'list') for (const item of node.children) yield* blockNodes(item.children);
  }
}

function* inlineNodes(nodes: readonly BlockNode[]): Generator<InlineNode> {
  function* inline(children: readonly InlineNode[]): Generator<InlineNode> {
    for (const node of children) {
      yield node;
      if ('children' in node) yield* inline(node.children);
    }
  }
  for (const node of blockNodes(nodes)) {
    if (node.type === 'paragraph' || node.type === 'heading') yield* inline(node.children);
    if (node.type === 'table') {
      for (const row of [node.head, ...node.body]) {
        for (const cell of row.children) yield* inline(cell.children);
      }
    }
  }
}

// Markers, half a link (`](`, or a `[` not closed in the same text) and a link to something other
// than a web or mail address.
const syntax = /\*\*|~~|```|\]\(|\[[^\]]*$/;
const safeAddress = /^(?:https?:|mailto:)/i;

function shownSyntax(node: InlineNode): string | null {
  if (node.type === 'text' && syntax.test(node.value)) return `text ${JSON.stringify(node.value)}`;
  if (node.type === 'link' && !safeAddress.test(node.href)) return `a link to ${node.href}`;
  if (node.type === 'image' && !safeAddress.test(node.src)) return `a picture from ${node.src}`;
  return null;
}

/** No prefix shows Markdown's syntax or an unsafe link: what's open is repaired, or held back. */
export function noPrefixShowsSyntax(streaming: Streaming, text: string): void {
  const blocks = streaming.createBlocks();
  for (const prefix of stream(text)) {
    const {settled, open} = blocks.update(prefix.text, prefix.writing);
    const shown = parseInOrder(streaming, [...settled, streaming.repairOpenEnd(open).text]).flat();
    for (const node of inlineNodes(shown)) {
      const shows = shownSyntax(node);
      if (shows !== null) throw new Error(`Shows ${shows} ${at(prefix.text)}`);
    }
  }
}

// An opening that is surely a formula's (the Text reveal spec): `$$`, `\(`, `\[`, or `$` before a
// backslash or a letter. A `$` before a digit is a price.
const formulaOpening = /\$\$|\\\(|\\\[|\$[\\\p{L}]/u;

function halfFormulaOrDiagram(node: BlockNode): string | null {
  if (node.type === 'codeBlock' && node.open && /^(?:math|mermaid)$/.test(node.language ?? '')) {
    return `an open \`\`\`${node.language} block`;
  }
  return null;
}

/**
 * No prefix shows a formula or a diagram before it's complete: the open rest holds them back, so
 * neither their source nor half of them shows. Settled blocks are complete: there, an opening
 * without its closing delimiter is text.
 */
export function noPrefixShowsHalfFormulaOrDiagram(streaming: Streaming, text: string): void {
  const blocks = streaming.createBlocks();
  for (const prefix of stream(text)) {
    const {settled, open} = blocks.update(prefix.text, prefix.writing);
    if (!prefix.writing) continue;
    const [nodes = []] = parseInOrder(streaming, [
      ...settled,
      streaming.repairOpenEnd(open).text,
    ]).slice(-1);
    for (const node of blockNodes(nodes)) {
      const shows = halfFormulaOrDiagram(node);
      if (shows !== null) throw new Error(`Shows ${shows} ${at(prefix.text)}`);
    }
    for (const node of inlineNodes(nodes)) {
      if (node.type === 'text' && formulaOpening.test(node.value)) {
        throw new Error(
          `Shows half a formula, text ${JSON.stringify(node.value)} ${at(prefix.text)}`,
        );
      }
    }
  }
}
