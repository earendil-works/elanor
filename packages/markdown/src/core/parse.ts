// Markdown to Elanor's nodes: marked's lexer reads the text, and this module turns its tokens into
// nodes. marked's types end here.
import type {Token, Tokens} from 'marked';

import {
  inlineTag,
  inlineTagNode,
  type InlineTagName,
  isBreakTag,
  onlyAllowedTags,
} from './inline-tags.ts';
import {type ElanorToken, known, lex, lexInline, normalizeLineBreaks} from './lexer.ts';
import {maxTagNesting} from './limits.ts';
import type {
  BlockNode,
  HeadingDepth,
  InlineNode,
  ListItemNode,
  ParagraphNode,
  TableAlign,
  TableRowNode,
} from './nodes.ts';
import {decodeReferences} from './references.ts';
import {linkTarget, safeSrc, type UrlTransform} from './safety.ts';
import {textWidth} from './text-width.ts';

export interface ParseOptions {
  /**
   * A single line break in a paragraph breaks the line, as people expect in chat. Else, as by
   * default, it's a space.
   */
  readonly breaks?: boolean | undefined;
  /**
   * How many task items come before `text` in the whole text, when `text` is one of its blocks:
   * `text`'s task items are numbered from there. 0, the default, for a whole text.
   */
  readonly taskOffset?: number | undefined;
  /** Decides each link's and picture's address: see `UrlTransform`. */
  readonly urlTransform?: UrlTransform | undefined;
}

/** What one `parse` reads with: its `urlTransform`, and the next task item's number. */
interface Reading {
  readonly urlTransform: UrlTransform | undefined;
  nextTask: number;
}

/**
 * Appends `node`, joining neighbouring texts. Spaces after a line break don't show, nor a line break
 * right after a `<br>`.
 */
function append(nodes: InlineNode[], node: InlineNode): void {
  const last = nodes.at(-1);
  if (node.type !== 'text') {
    nodes.push(node);
  } else if (last?.type === 'text') {
    nodes[nodes.length - 1] = {type: 'text', value: last.value + node.value};
  } else {
    const value = last?.type === 'break' ? node.value.replace(/^[ \t]*\n?[ \t]*/, '') : node.value;
    if (value !== '') nodes.push({type: 'text', value});
  }
}

/**
 * The allowed tags' pairs among `tokens`, inside `outer` tags: each opening tag's index, with its
 * name and closing tag's. Tags nested deeper than `maxTagNesting`, and the closing tags that close
 * them, stay text.
 */
function tagPairs(
  tokens: readonly Token[],
  outer: number,
): Map<number, {name: InlineTagName; close: number}> {
  const pairs = new Map<number, {name: InlineTagName; close: number}>();
  const opened: {name: InlineTagName; index: number}[] = [];
  let openedDeeper = 0;
  tokens.forEach((token, index) => {
    const html = known(token);
    const tag = html.type === 'html' ? inlineTag(html.text) : null;
    if (tag === null) return;
    const last = opened.at(-1);
    if (!tag.closing) {
      if (outer + opened.length < maxTagNesting) opened.push({name: tag.name, index});
      else openedDeeper++;
    } else if (openedDeeper > 0) {
      openedDeeper--;
    } else if (last?.name === tag.name) {
      opened.pop();
      pairs.set(last.index, {name: tag.name, close: index});
    }
  });
  return pairs;
}

/** `tokens` as nodes, inside `outerTags` allowed tags. */
function inline(tokens: readonly Token[], reading: Reading, outerTags = 0): InlineNode[] {
  const nodes: InlineNode[] = [];
  const pairs = tagPairs(tokens, outerTags);
  // A paired tag's node holds the tokens up to its closing tag.
  let closed = -1;
  for (const [index, token] of tokens.entries()) {
    const pair = pairs.get(index);
    if (index <= closed) continue;
    if (pair === undefined) {
      for (const node of inlineNodes(known(token), reading)) append(nodes, node);
    } else {
      const inner = tokens.slice(index + 1, pair.close);
      const source = decodeReferences(inner.map((child) => child.raw).join(''));
      append(nodes, inlineTagNode(pair.name, inline(inner, reading, outerTags + 1), source));
      closed = pair.close;
    }
  }
  // Spaces and tabs around a soft line break don't show.
  return nodes.map((node) =>
    node.type === 'text'
      ? {type: 'text', value: node.value.replace(/[ \t]*\n[ \t]*/g, '\n')}
      : node,
  );
}

/** The text of inline nodes, without their formatting: a picture's description. */
function plainText(nodes: readonly InlineNode[]): string {
  return nodes
    .map((node) => {
      switch (node.type) {
        case 'text':
          return node.value;
        case 'inlineCode':
          return node.code;
        case 'math':
          return node.tex;
        case 'mention':
          return `@${node.name}`;
        case 'fileReference':
          return `@${node.place}:${node.path}`;
        case 'image':
          return node.alt;
        case 'break':
          return '\n';
        default:
          return plainText(node.children);
      }
    })
    .join('');
}

const title = (value: string | null | undefined) =>
  value === null || value === undefined || value === '' ? null : decodeReferences(value);

function inlineNodes(token: ElanorToken, reading: Reading): InlineNode[] {
  switch (token.type) {
    case 'text':
      // marked decodes numeric character references only: decode the source, once.
      return [{type: 'text', value: decodeReferences(token.raw)}];
    case 'escape':
      return [{type: 'text', value: token.text}];
    // Raw HTML shows as written, except `<br>` and the allowed tags `inline` pairs.
    case 'html':
      return [isBreakTag(token.text) ? {type: 'break'} : {type: 'text', value: token.text}];
    case 'strong':
      return [{type: 'strong', children: inline(token.tokens, reading)}];
    case 'em':
      return [{type: 'emphasis', children: inline(token.tokens, reading)}];
    case 'del':
      return [{type: 'strikethrough', children: inline(token.tokens, reading)}];
    case 'codespan':
      return [{type: 'inlineCode', code: token.text}];
    case 'br':
      return [{type: 'break'}];
    case 'inlineMath':
      return [{type: 'math', tex: token.tex, layout: token.layout}];
    case 'mention':
      return [{type: 'mention', name: token.name}];
    case 'fileReference':
      return [{type: 'fileReference', place: token.place, path: token.path}];
    case 'link': {
      const children = inline(token.tokens, reading);
      // An autolink's address is literal; a written one may hold character references.
      const target = linkTarget(
        token.autolink === true ? token.href : decodeReferences(token.href),
        reading.urlTransform,
      );
      return target === null
        ? children
        : [{type: 'link', target, title: title(token.title), children}];
    }
    case 'image': {
      const alt = plainText(inline(token.tokens, reading));
      const src = safeSrc(decodeReferences(token.href), reading.urlTransform);
      return src === null
        ? [{type: 'text', value: alt}]
        : [{type: 'image', src, alt, title: title(token.title)}];
    }
    // A task item's box: its list item has it.
    case 'checkbox':
      return [];
    case 'space':
    case 'code':
    case 'heading':
    case 'hr':
    case 'blockquote':
    case 'list':
    case 'list_item':
    case 'paragraph':
    case 'table':
    case 'def':
    case 'blockMath':
      throw new Error(`marked made the block token "${token.type}" inline`);
    default:
      return token satisfies never;
  }
}

/** `token` with `trim` applied to its source, when it's text. */
function trimText(token: Token, trim: (raw: string) => string): Token {
  const text = known(token);
  return text.type === 'text' ? {...text, raw: trim(text.raw)} : token;
}

/** Spaces and tabs at a paragraph's start, and spaces, tabs and line breaks at its end, don't show. */
function paragraph(tokens: readonly Token[], reading: Reading): ParagraphNode {
  const trimmed = [...tokens];
  const first = trimmed[0];
  if (first !== undefined) trimmed[0] = trimText(first, (raw) => raw.replace(/^[ \t]+/, ''));
  const last = trimmed.at(-1);
  if (last !== undefined) {
    trimmed[trimmed.length - 1] = trimText(last, (raw) => raw.replace(/[ \t\n]+$/, ''));
  }
  return {type: 'paragraph', children: inline(trimmed, reading)};
}

function headingDepth(depth: number): HeadingDepth {
  // SAFETY: marked's headings have one to six `#`, or are underlined for depth 1 or 2.
  return depth as HeadingDepth;
}

const openingFence = /^ {0,3}(`{3,}|~{3,})/;
const closingFence = /^ {0,3}(`{3,}|~{3,})[ \t]*$/;

/** A code block's text without the line break that ends it, and whether its closing fence is missing. */
interface CodeContent {
  readonly text: string;
  readonly open: boolean;
}

function code(token: Tokens.Code): CodeContent {
  // An indented block ends before its last line break and the blank lines after it.
  if (token.codeBlockStyle === 'indented')
    return {text: token.text.replace(/\n+$/, ''), open: false};
  const lines = token.raw.replace(/\n+$/, '').split('\n');
  const opening = openingFence.exec(lines[0] ?? '')?.[1] ?? '';
  const closing = lines.length > 1 ? closingFence.exec(lines.at(-1) ?? '')?.[1] : undefined;
  const open = !(
    closing !== undefined &&
    closing[0] === opening[0] &&
    closing.length >= opening.length
  );
  // The lines between the fences. marked keeps a line break after trailing blank lines.
  const text = token.text
    .split('\n')
    .slice(0, lines.length - (open ? 1 : 2))
    .join('\n');
  return {text, open};
}

/**
 * A code block; a ```mermaid block as a diagram and a ```math block as a formula once their closing
 * fence is there. As on GitHub, only `mermaid` and `math` in lower case draw (```Mermaid is Mermaid's
 * code), and a language is the same in any case (```TS colors as `ts`): the node has it in lower case.
 */
function codeBlock(token: Tokens.Code): BlockNode {
  // The info string's first word, as CommonMark has it.
  const word = decodeReferences(token.lang?.trim().split(/\s/, 1)[0] ?? '');
  const {text, open} = code(token);
  if (word === 'mermaid' && !open) return {type: 'diagram', source: text};
  if (word === 'math' && !open) return {type: 'math', tex: text, layout: 'display'};
  return {type: 'codeBlock', code: text, language: word === '' ? null : word.toLowerCase(), open};
}

const alignments = {left: 'start', center: 'center', right: 'end'} as const;

function tableRow(cells: readonly Tokens.TableCell[], reading: Reading): TableRowNode {
  return {
    type: 'tableRow',
    children: cells.map((cell) => ({
      type: 'tableCell',
      align: (cell.align === null ? null : alignments[cell.align]) satisfies TableAlign,
      children: inline(cell.tokens, reading),
    })),
  };
}

/** For each column, how wide its widest cell's text sets. */
function columnWidths(rows: readonly TableRowNode[]): number[] {
  const widths: number[] = [];
  for (const row of rows) {
    row.children.forEach((cell, column) => {
      widths[column] = Math.max(widths[column] ?? 0, textWidth(plainText(cell.children)));
    });
  }
  return widths;
}

function listItem(item: Tokens.ListItem, reading: Reading): ListItemNode {
  // Numbered before its nested items, in the order the text has them.
  const task = item.task ? {checked: item.checked === true, index: reading.nextTask++} : null;
  return {type: 'listItem', task, children: blocks(item.tokens, reading)};
}

function blockNodes(token: ElanorToken, reading: Reading): BlockNode[] {
  switch (token.type) {
    // `def`: a link reference definition, whose links marked has resolved. `checkbox`: a task item's
    // box, which its list item has.
    case 'space':
    case 'def':
    case 'checkbox':
      return [];
    // `text`: a tight list item's paragraph.
    case 'paragraph':
    case 'text':
      return [paragraph(token.tokens ?? [], reading)];
    case 'heading':
      return [
        {
          type: 'heading',
          depth: headingDepth(token.depth),
          children: inline(token.tokens, reading),
        },
      ];
    case 'hr':
      return [{type: 'thematicBreak'}];
    case 'blockMath':
      return [{type: 'math', tex: token.tex, layout: 'display'}];
    case 'blockquote':
      return [{type: 'blockquote', children: blocks(token.tokens, reading)}];
    case 'code':
      return [codeBlock(token)];
    case 'list': {
      const children = token.items.map((item) => listItem(item, reading));
      return [
        token.ordered
          ? {type: 'list', ordered: true, start: Number(token.start), loose: token.loose, children}
          : {type: 'list', ordered: false, loose: token.loose, children},
      ];
    }
    case 'table': {
      const head = tableRow(token.header, reading);
      const body = token.rows.map((row) => tableRow(row, reading));
      return [{type: 'table', head, body, columnWidths: columnWidths([head, ...body])}];
    }
    // Raw HTML shows as written. `<br>` on a line of its own is a line break between the blocks; a
    // block of text and the allowed tags is read as a paragraph (`<br>`, then a line).
    case 'html': {
      const html = token.text.replace(/\n+$/, '');
      if (isBreakTag(html)) return [{type: 'break'}];
      if (onlyAllowedTags(html)) return [paragraph(lexInline(html), reading)];
      return [{type: 'paragraph', children: [{type: 'text', value: html}]}];
    }
    case 'list_item':
    case 'escape':
    case 'strong':
    case 'em':
    case 'del':
    case 'codespan':
    case 'br':
    case 'link':
    case 'image':
    case 'inlineMath':
    case 'mention':
    case 'fileReference':
      throw new Error(`marked made the token "${token.type}" a block`);
    default:
      return token satisfies never;
  }
}

function blocks(tokens: readonly Token[], reading: Reading): BlockNode[] {
  return tokens.flatMap((token) => blockNodes(known(token), reading));
}

/**
 * `text`'s blocks: CommonMark with GitHub's tables, task lists, strikethrough and autolinks, and
 * formulas and Mermaid diagrams. Raw HTML stays text, except a few inline tags, and only web and mail
 * addresses become links, and the paths on the page's own site a `urlTransform` gives.
 */
export function parse(text: string, options: ParseOptions = {}): readonly BlockNode[] {
  const {breaks = false, taskOffset = 0, urlTransform} = options;
  return blocks(lex(normalizeLineBreaks(text), breaks), {urlTransform, nextTask: taskOffset});
}
