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
import {toHtml} from '../support/to-html.ts';

export interface Streaming {
  readonly createBlocks: () => {update(text: string, writing: boolean): MarkdownBlocksUpdate};
  readonly parse: (text: string, options: ParseOptions) => readonly BlockNode[];
  readonly repairOpenEnd: (source: string) => RepairedEnd;
}

export const core: Streaming = {createBlocks: () => new MarkdownBlocks(), parse, repairOpenEnd};

const options: ParseOptions = {breaks: false};

/** Each prefix of `text` while it's written, then `text` once it's complete. */
function* stream(text: string): Generator<{text: string; writing: boolean}> {
  for (let end = 1; end <= text.length; end++) yield {text: text.slice(0, end), writing: true};
  yield {text, writing: false};
}

const at = (prefix: string) => `after ${JSON.stringify(prefix.slice(-24))} (${prefix.length})`;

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

/** Parsing each block once as it settles ends with what parsing the whole text once gives. */
export function streamingEndsAsWhole(streaming: Streaming, text: string): void {
  const blocks = streaming.createBlocks();
  const parsed: (readonly BlockNode[])[] = [];
  for (const prefix of stream(text)) {
    const {settled} = blocks.update(prefix.text, prefix.writing);
    for (const source of settled.slice(parsed.length))
      parsed.push(streaming.parse(source, options));
  }
  const streamed = toHtml(parsed.flat());
  const whole = toHtml(streaming.parse(text, options));
  if (streamed !== whole) {
    throw new Error(`Streamed:\n${streamed}\ndiffers from the whole text parsed once:\n${whole}`);
  }
}

function* inlineNodes(nodes: readonly BlockNode[]): Generator<InlineNode> {
  function* inline(children: readonly InlineNode[]): Generator<InlineNode> {
    for (const node of children) {
      yield node;
      if ('children' in node) yield* inline(node.children);
    }
  }
  for (const node of nodes) {
    switch (node.type) {
      case 'paragraph':
      case 'heading':
        yield* inline(node.children);
        break;
      case 'blockquote':
        yield* inlineNodes(node.children);
        break;
      case 'list':
        for (const item of node.children) yield* inlineNodes(item.children);
        break;
      case 'table':
        for (const row of [node.head, ...node.body]) {
          for (const cell of row.children) yield* inline(cell.children);
        }
        break;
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
    const shown = [
      ...settled.flatMap((source) => streaming.parse(source, options)),
      ...streaming.parse(streaming.repairOpenEnd(open).text, options),
    ];
    for (const node of inlineNodes(shown)) {
      const shows = shownSyntax(node);
      if (shows !== null) throw new Error(`Shows ${shows} ${at(prefix.text)}`);
    }
  }
}
