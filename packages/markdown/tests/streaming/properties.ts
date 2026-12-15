// Properties of a text streamed in one character at a time, as functions of what streams it, so a
// stand-in can show that each one fails where it should. Each throws an error naming the first
// prefix that breaks it.
import {MarkdownBlocks, parse, parseBlock, repairOpenEnd} from '../../src/core/index.ts';
import type {
  AllowedTags,
  BlockNode,
  InlineNode,
  MarkdownBlock,
  MarkdownBlocksUpdate,
  MarkdownBlocksUpdateOptions,
  ParseOptions,
  PhrasingNode,
  RepairedEnd,
} from '../../src/core/index.ts';
import {toHtml} from '../support/to-html.ts';

export interface Streaming {
  readonly createBlocks: () => {
    update(text: string, options?: MarkdownBlocksUpdateOptions): MarkdownBlocksUpdate;
  };
  readonly parse: (text: string, options?: ParseOptions) => readonly BlockNode[];
  readonly repairOpenEnd: (source: string) => RepairedEnd;
  /** A block as it shows, repaired when it's where the text grows. */
  readonly parseBlock: (block: MarkdownBlock, growing: boolean) => readonly BlockNode[];
}

/** `./core`, drawing the raw HTML tags `allowedTags` draws. */
export const coreWith = (allowedTags?: AllowedTags): Streaming => ({
  createBlocks: () => new MarkdownBlocks({allowedTags}),
  parse: (text, options) => parse(text, {...options, allowedTags}),
  repairOpenEnd: (source) => repairOpenEnd(source, allowedTags),
  parseBlock: (block, growing) => parseBlock(block, {open: growing, allowedTags}).nodes,
});

export const core = coreWith();

/** Each prefix of `text` while it's written, then `text` once it's complete. */
function* stream(text: string): Generator<{text: string; writing: boolean}> {
  for (let end = 1; end <= text.length; end++) yield {text: text.slice(0, end), writing: true};
  yield {text, writing: false};
}

const at = (prefix: string) => `after ${JSON.stringify(prefix.slice(-24))} (${prefix.length})`;

/** What shows: each block, the last open one repaired while the text is written. */
const shown = (streaming: Streaming, {settled, open}: MarkdownBlocksUpdate, writing: boolean) => {
  const growing = writing ? open.at(-1) : undefined;
  return [...settled, ...open].flatMap((block) => streaming.parseBlock(block, block === growing));
};

/** What a settled block shows, as JSON. */
const showing = (streaming: Streaming, block: MarkdownBlock) =>
  JSON.stringify(streaming.parseBlock(block, false));

/** How a settled block changed from `was` to `now`, or `null` if it didn't, or only as it may. */
function settledChange(
  streaming: Streaming,
  was: MarkdownBlock,
  now: MarkdownBlock | undefined,
): string | null {
  if (now === was) return null;
  if (now === undefined) return 'is open again';
  if (now.source !== was.source) return `became ${JSON.stringify(now.source)}`;
  if (now.start !== was.start || now.taskOffset !== was.taskOffset) return 'moved';
  // A definition it uses arrived or changed: it shows what it didn't.
  return showing(streaming, now) === showing(streaming, was) ? 'is a new object' : null;
}

/**
 * A block, once settled, keeps its source and its place, and stays the same object unless what it
 * shows changes: a link reference definition it uses arrived or changed. The blocks add up to the
 * text, each starting where the ones before it end.
 */
export function settledBlocksNeverChange(streaming: Streaming, text: string): void {
  const blocks = streaming.createBlocks();
  let settled: readonly MarkdownBlock[] = [];
  for (const prefix of stream(text)) {
    const update = blocks.update(prefix.text, {writing: prefix.writing});
    for (const [index, was] of settled.entries()) {
      const change = settledChange(streaming, was, update.settled[index]);
      if (change !== null) {
        throw new Error(
          `Settled block ${index} changed ${at(prefix.text)}: ${JSON.stringify(was.source)} ${change}`,
        );
      }
    }
    const all = [...update.settled, ...update.open];
    if (all.map((block) => block.source).join('') !== prefix.text.replaceAll(/\r\n?/g, '\n')) {
      throw new Error(`The blocks don't add up to the text ${at(prefix.text)}`);
    }
    let start = 0;
    for (const block of all) {
      if (block.start !== start)
        throw new Error(`A block starts at ${block.start}, not ${start}, ${at(prefix.text)}`);
      start += block.source.length;
    }
    settled = update.settled;
  }
}

/**
 * Parsing each settled block once for each object it is, as a renderer that keeps what it made of
 * one does, ends with the nodes parsing the whole text once gives, task numbers included.
 */
export function streamingEndsAsWhole(streaming: Streaming, text: string): void {
  const blocks = streaming.createBlocks();
  const parsed: {readonly block: MarkdownBlock; readonly nodes: readonly BlockNode[]}[] = [];
  let open: readonly MarkdownBlock[] = [];
  for (const prefix of stream(text)) {
    const update = blocks.update(prefix.text, {writing: prefix.writing});
    for (const [index, block] of update.settled.entries()) {
      if (parsed[index]?.block !== block)
        parsed[index] = {block, nodes: streaming.parseBlock(block, false)};
    }
    open = update.open;
  }
  const streamed = [
    ...parsed.flatMap(({nodes}) => nodes),
    ...open.flatMap((block) => streaming.parseBlock(block, false)),
  ];
  const whole = streaming.parse(text);
  if (JSON.stringify(streamed) !== JSON.stringify(whole)) {
    throw new Error(
      `Streamed:\n${toHtml(streamed)}\ndiffers from the whole text parsed once:\n${toHtml(whole)}`,
    );
  }
}

function* blockNodes(
  nodes: readonly (BlockNode | PhrasingNode)[],
): Generator<BlockNode | PhrasingNode> {
  for (const node of nodes) {
    yield node;
    if (node.type === 'blockquote' || node.type === 'element') yield* blockNodes(node.children);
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
    if (node.type === 'paragraph' || node.type === 'heading' || node.type === 'phrasing')
      yield* inline(node.children);
    if (node.type === 'table') {
      for (const row of [node.head, ...node.body]) {
        for (const cell of row.children) yield* inline(cell.children);
      }
    }
  }
}

// Markers, a backtick, half a link (`](`, or a `[` not closed in the same text), a table's row as
// text, half a tag and a tag drawn as its node; and a link to something other than a web or mail
// address.
const syntax =
  /\*\*|~~|`|\]\(|\[[^\]]*$|^\||<\/?[A-Za-z][^<>]*$|<\/?(?:b|i|s|u|em|strong|del|code|kbd|sub|sup|mark|small)>/;
const safeAddress = /^(?:https?:|mailto:)/i;

function shownSyntax(node: InlineNode): string | null {
  if (node.type === 'text' && syntax.test(node.value)) return `text ${JSON.stringify(node.value)}`;
  if (node.type === 'link' && node.target.kind === 'web' && !safeAddress.test(node.target.href)) {
    return `a link to ${node.target.href}`;
  }
  if (node.type === 'image' && !safeAddress.test(node.src)) return `a picture from ${node.src}`;
  return null;
}

/** No prefix shows Markdown's syntax or an unsafe link: what's open is repaired, or held back. */
export function noPrefixShowsSyntax(streaming: Streaming, text: string): void {
  const blocks = streaming.createBlocks();
  for (const prefix of stream(text)) {
    const update = blocks.update(prefix.text, {writing: prefix.writing});
    for (const node of inlineNodes(shown(streaming, update, prefix.writing))) {
      const shows = shownSyntax(node);
      if (shows !== null) throw new Error(`Shows ${shows} ${at(prefix.text)}`);
    }
  }
}

// An opening that is surely a formula's (the Text reveal spec): `$$`, `\(`, `\[`, or `$` before a
// backslash or a letter. A `$` before a digit is a price, one before a word in capitals a shell
// variable.
const formulaOpening = /\$\$|\\\(|\\\[|\$(?:\\|(?![A-Z][A-Z0-9_]+(?![\p{L}\p{N}]))\p{L})/u;

/** The first word of the last fence's line in `text`: an open code block's, as written. */
const lastFenceWord = (text: string) =>
  [...text.matchAll(/^[ \t>]*(?:(?:[-*+]|\d{1,9}[.)])[ \t]+)*(?:`{3,}|~{3,})[ \t]*([^\s`]*)/gm)].at(
    -1,
  )?.[1];

/**
 * An open code block that draws a diagram or a formula once closed: only a ```mermaid or ```math
 * fence as written draws (the node has its language in lower case).
 */
function halfFormulaOrDiagram(node: BlockNode | PhrasingNode, written: string): string | null {
  const word = node.type === 'codeBlock' && node.open ? lastFenceWord(written) : undefined;
  if (word !== undefined && /^(?:math|mermaid)$/.test(word)) return `an open \`\`\`${word} block`;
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
    const growing = blocks.update(prefix.text, {writing: prefix.writing}).open.at(-1);
    if (!prefix.writing || growing === undefined) continue;
    const nodes = streaming.parseBlock(growing, true);
    for (const node of blockNodes(nodes)) {
      const shows = halfFormulaOrDiagram(node, prefix.text);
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

/** Each block where a text grows while it's written, one character at a time. */
function* openRests(streaming: Streaming, text: string): Generator<{source: string; at: string}> {
  const blocks = streaming.createBlocks();
  for (const prefix of stream(text)) {
    const growing = blocks.update(prefix.text, {writing: prefix.writing}).open.at(-1);
    if (prefix.writing && growing !== undefined)
      yield {source: growing.source, at: at(prefix.text)};
  }
}

// What a repair may add: closing markers and closing tags.
const closers = /^(?:[*_~`]|<\/[a-z]+>)*$/;

/**
 * Repairs keep the author's characters: they hold an end back, or add closing markers before the
 * trailing spaces, and nothing else.
 */
export function repairKeepsTheAuthorsCharacters(streaming: Streaming, text: string): void {
  for (const open of openRests(streaming, text)) {
    const {text: shown, held} = streaming.repairOpenEnd(open.source);
    if (!open.source.endsWith(held)) {
      throw new Error(`Holds ${JSON.stringify(held)}, not the end of the source, ${open.at}`);
    }
    const kept = open.source.slice(0, open.source.length - held.length);
    const trailing = /\s*$/.exec(kept)?.[0] ?? '';
    const body = kept.slice(0, kept.length - trailing.length);
    const added = shown.slice(body.length, shown.length - trailing.length);
    if (!shown.startsWith(body) || !shown.endsWith(trailing) || !closers.test(added)) {
      throw new Error(
        `Shows ${JSON.stringify(shown)} for ${JSON.stringify(kept)}, not only closing it, ${open.at}`,
      );
    }
  }
}

/** Repairing a repaired open rest changes nothing. */
export function repairIsIdempotent(streaming: Streaming, text: string): void {
  for (const open of openRests(streaming, text)) {
    const once = streaming.repairOpenEnd(open.source).text;
    const twice = streaming.repairOpenEnd(once);
    if (twice.text !== once || twice.held !== '') {
      throw new Error(
        `Repairs ${JSON.stringify(once)} again into ${JSON.stringify(twice)} ${open.at}`,
      );
    }
  }
}

/**
 * The whole text shows as parsing it once: finished, and still written (nothing left to hold at
 * its end); and the repair leaves the complete text as it is.
 */
export function wholeTextShowsAsWritten(streaming: Streaming, text: string): void {
  const whole = toHtml(streaming.parse(text));
  const writing = toHtml(
    shown(streaming, streaming.createBlocks().update(text, {writing: true}), true),
  );
  if (writing !== whole) {
    throw new Error(`Written to its end, shows:\n${writing}\nnot the whole text:\n${whole}`);
  }
  const repaired = streaming.repairOpenEnd(text);
  if (repaired.text !== text || repaired.held !== '') {
    throw new Error(`Repairs the complete text into ${JSON.stringify(repaired)}`);
  }
}

/** A node's text as it reads, without its formatting. */
function plainText(nodes: readonly InlineNode[]): string {
  return nodes
    .map((node) => {
      if (node.type === 'text') return node.value;
      if (node.type === 'inlineCode') return node.code;
      if ('children' in node) return plainText(node.children);
      return '';
    })
    .join('');
}

/**
 * What a text shows that must not change once shown: headings, references and pictures, code
 * blocks, list items.
 */
interface Shown {
  readonly headings: readonly string[];
  readonly references: readonly string[];
  readonly code: readonly string[];
}

function shownParts(nodes: readonly BlockNode[]): Shown & {readonly emptyItems: number} {
  const headings: string[] = [];
  const code: string[] = [];
  let emptyItems = 0;
  for (const node of blockNodes(nodes)) {
    if (node.type === 'heading') headings.push(`${node.depth} ${plainText(node.children)}`);
    if (node.type === 'codeBlock') code.push(`${node.language ?? ''}\n${node.code}`);
    if (node.type === 'list') {
      emptyItems += node.children.filter((item) => item.children.length === 0).length;
    }
  }
  const references = [...inlineNodes(nodes)].flatMap((node) =>
    node.type === 'mention'
      ? [`@${node.name}`]
      : node.type === 'fileReference'
        ? [`@${node.place}:${node.path}`]
        : node.type === 'link' && node.target.kind === 'web'
          ? [node.target.href]
          : node.type === 'image'
            ? [node.src]
            : [],
  );
  return {headings, references, code, emptyItems};
}

/**
 * No prefix shows what the whole text won't have: a heading that turns out to be text (`Title`,
 * then a `-` that starts a list), a mention, file reference or link's address half typed, a picture
 * in a comment, a code block's language half typed or a closing fence half typed in its code, or a
 * list item without its first letter.
 * Headings and code grow as they're written: what shows is the start of what the whole text has.
 */
export function noPrefixShowsWhatTheEndHasNot(streaming: Streaming, text: string): void {
  const end = shownParts(streaming.parse(text));
  const blocks = streaming.createBlocks();
  for (const prefix of stream(text)) {
    const now = shownParts(
      shown(streaming, blocks.update(prefix.text, {writing: prefix.writing}), prefix.writing),
    );
    const missing =
      now.headings.find((heading) => !end.headings.some((last) => last.startsWith(heading))) ??
      now.references.find((reference) => !end.references.includes(reference)) ??
      now.code.find((code) => !end.code.some((last) => last.startsWith(code)));
    if (missing !== undefined) {
      throw new Error(
        `Shows ${JSON.stringify(missing)}, which the whole text hasn't, ${at(prefix.text)}`,
      );
    }
    if (now.emptyItems > end.emptyItems)
      throw new Error(`Shows an empty list item ${at(prefix.text)}`);
  }
}

/**
 * A text whose `writing` turns off and on again as it streams (a pause, a retry) ends as the whole
 * text: each time it's off, what shows is what parsing the text so far once shows.
 */
export function flickeringWritingEndsAsWhole(streaming: Streaming, text: string): void {
  const blocks = streaming.createBlocks();
  let step = 0;
  for (const prefix of stream(text)) {
    step++;
    // Off every seventh character, and at the end.
    const writing = prefix.writing && step % 7 !== 0;
    const update = blocks.update(prefix.text, {writing});
    if (writing) continue;
    const showing = toHtml(shown(streaming, update, false));
    const whole = toHtml(streaming.parse(prefix.text));
    if (showing !== whole) {
      throw new Error(`Shows:\n${showing}\nnot the text so far:\n${whole}\n${at(prefix.text)}`);
    }
  }
}
