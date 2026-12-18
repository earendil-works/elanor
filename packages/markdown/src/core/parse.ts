// Markdown to Elanor's nodes: marked's lexer reads the text, and this module turns its tokens into
// nodes. marked's types end here.
import type {Token, Tokens} from 'marked';

import {type LinkDefinitions, links} from './definitions.ts';
import {
  type BlockContext,
  flow,
  type FlowBlock,
  type FlowPart,
  htmlText,
  ParsedBlocks,
  topLevel,
} from './flow.ts';
import {
  blockAlign,
  codeEnds,
  elementAttributes,
  type AllowedTags,
  headingDepths,
  type HtmlRules,
  htmlRules,
  imageSource,
  isBlockTag,
  isHeading,
  isBreak,
  inlineAsWritten,
  isMarkdownTag,
  isVoid,
  markdownTags,
  type OpeningTag,
  tableAlign,
  tokenTag,
} from './html.ts';
import {type ElanorToken, known, lex, normalizeLineBreaks} from './lexer.ts';
import type {
  BlockNode,
  ElementNode,
  HeadingDepth,
  ImageSource,
  InlineNode,
  ListItemNode,
  ParagraphNode,
  PhrasingNode,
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
  /**
   * The raw HTML drawn, such as `githubTags`: see `AllowedTags`. Without it, raw HTML shows as
   * written, but for a few formatting tags, such as `<kbd>` and `<sub>`, without their attributes.
   */
  readonly allowedTags?: AllowedTags | undefined;
}

interface Reading {
  readonly breaks: boolean;
  readonly allowedTags: AllowedTags | undefined;
  readonly urlTransform: UrlTransform | undefined;
  readonly definitions: LinkDefinitions | undefined;
  readonly rules: HtmlRules;
  readonly tasks: {next: number};
  readonly preformatted: boolean;
}

/**
 * Appends `node`, joining neighbouring texts. Spaces after a line break don't show, nor a line break
 * right after a `<br>`, but where spaces show as written.
 */
function append(nodes: InlineNode[], node: InlineNode, preformatted: boolean): void {
  const last = nodes.at(-1);
  if (node.type !== 'text') {
    nodes.push(node);
  } else if (last?.type === 'text') {
    nodes[nodes.length - 1] = {type: 'text', value: last.value + node.value};
  } else {
    const value =
      last?.type === 'break' && !preformatted
        ? node.value.replace(/^[ \t]*\n?[ \t]*/, '')
        : node.value;
    if (value !== '') nodes.push({type: 'text', value});
  }
}

const isSpaceOrTab = (character: string | undefined) => character === ' ' || character === '\t';

/**
 * `text` without the spaces and tabs before its first line break, `from` its start, and after its
 * last, `to` its end, each searched for a character at a time: a regular expression takes time in
 * the square of a long run of spaces.
 */
function trimSpaces(text: string, {from, to}: {readonly from: boolean; readonly to: boolean}) {
  let start = 0;
  let end = text.length;
  while (from && start < end && isSpaceOrTab(text[start])) start++;
  while (to && end > start && isSpaceOrTab(text[end - 1])) end--;
  return text.slice(start, end);
}

const softBreaks = (value: string) =>
  value.includes('\n')
    ? value
        .split('\n')
        .map((line, index, lines) =>
          trimSpaces(line, {from: index > 0, to: index < lines.length - 1}),
        )
        .join('\n')
    : value;

const withoutSoftBreaks = (nodes: readonly InlineNode[], reading: Reading): InlineNode[] =>
  reading.preformatted
    ? [...nodes]
    : nodes.map((node) =>
        node.type === 'text' ? {type: 'text', value: softBreaks(node.value)} : node,
      );

const source = (tokens: readonly Token[]) =>
  decodeReferences(tokens.map((token) => token.raw).join(''));

interface OpenElement {
  readonly tag: OpeningTag;
  readonly token: Token;
  readonly index: number;
  readonly nodes: InlineNode[];
}

class InlineTree {
  readonly #reading: Reading;
  readonly #tokens: readonly Token[];
  readonly #root: InlineNode[] = [];
  readonly #open: OpenElement[] = [];

  constructor(reading: Reading, tokens: readonly Token[]) {
    this.#reading = reading;
    this.#tokens = tokens;
  }

  get depth(): number {
    return this.#open.length;
  }

  get names(): string[] {
    return this.#open.map((element) => element.tag.name);
  }

  add(nodes: readonly InlineNode[]) {
    const into = this.#open.at(-1)?.nodes ?? this.#root;
    for (const node of nodes) append(into, node, this.#reading.preformatted);
  }

  text(value: string) {
    this.add([{type: 'text', value}]);
  }

  /**
   * As in a browser: `<a>` closes the `<a>` it's in, and `<rt>` and `<rp>` the one before them.
   * `<rt>` and `<rp>` open right in a `<ruby>` only, so whatever wraps them renders as itself.
   */
  open(tag: OpeningTag, token: Token, index: number) {
    if (tag.name === 'a') {
      const link = this.names.lastIndexOf('a');
      if (link >= 0) this.close(link, index);
    } else if (tag.name === 'rt' || tag.name === 'rp') {
      const last = this.names.at(-1);
      if (last === 'rt' || last === 'rp') this.close(this.#open.length - 1, index);
      if (this.names.at(-1) !== 'ruby') return;
    }
    this.#open.push({tag, token, index, nodes: []});
  }

  close(count: number, end: number) {
    for (let element = this.#open.pop(); element !== undefined; element = this.#open.pop()) {
      const inner = this.#tokens.slice(element.index + 1, end);
      this.add(
        tagNodes(
          element.tag,
          withoutSoftBreaks(element.nodes, this.#reading),
          inner,
          this.#reading,
        ),
      );
      if (this.#open.length <= count) return;
    }
  }

  end(): InlineNode[] {
    if (this.#reading.rules.reads === 'browser') this.close(0, this.#tokens.length);
    for (let element = this.#open.pop(); element !== undefined; element = this.#open.pop()) {
      this.text(element.token.raw);
      this.add(element.nodes);
    }
    return withoutSoftBreaks(this.#root, this.#reading);
  }
}

/**
 * Of the open elements, innermost last, the one `</name>` closes, or -1: only the innermost, as
 * Markdown pairs tags, or the innermost of its name, as a browser closes them.
 */
const closes = (open: readonly string[], name: string, rules: HtmlRules) =>
  rules.reads === 'markdown'
    ? open.at(-1) === name
      ? open.length - 1
      : -1
    : open.lastIndexOf(name);

/**
 * `tokens` as nodes, inside `depth` tags. Raw HTML reads as `reading.rules` has it: what it shows as
 * written (`<script>`) as written; then each tag drawn, and the rest as written or removed.
 * `<code>` holds its source as written. Tags nested deeper than the rules' nesting, and the closing
 * tags after them, show as written.
 */
function inline(tokens: readonly Token[], reading: Reading, depth: number): InlineNode[] {
  const rules = reading.rules;
  const undrawn = (raw: string) => (rules.reads === 'markdown' ? raw : '');
  const {tokens: items} = inlineAsWritten(tokens, rules);
  const code = codeEnds(items, rules);
  const tree = new InlineTree(reading, items);
  let deeper = 0;
  for (let index = 0; index < items.length; index++) {
    const token = items[index];
    if (token === undefined) break;
    const inlineToken = known(token);
    if (inlineToken.type !== 'html') {
      tree.add(inlineNodes(inlineToken, reading, depth + tree.depth));
      continue;
    }
    const tag = tokenTag(token, rules);
    if (tag === null || isBlockTag(tag.name)) {
      tree.text(undrawn(token.raw));
    } else if (tag.kind === 'closing' && deeper > 0) {
      deeper--;
      tree.text(token.raw);
    } else if (tag.kind === 'closing') {
      const at = closes(tree.names, tag.name, rules);
      if (at >= 0) tree.close(at, index);
      else tree.text(undrawn(token.raw));
    } else if (isVoid(tag.name)) {
      tree.add(tagNodes(tag, [], [], reading));
    } else if (depth + tree.depth >= rules.nesting) {
      deeper++;
      tree.text(token.raw);
    } else if (tag.name === 'code') {
      const end = code.get(index);
      if (end === undefined) tree.open(tag, token, index);
      else {
        tree.add([{type: 'inlineCode', code: source(items.slice(index + 1, end))}]);
        index = end;
      }
    } else tree.open(tag, token, index);
  }
  return tree.end();
}

/** The text of nodes, without their formatting: a picture's description, a table cell's text. */
export function plainText(
  nodes: readonly (BlockNode | InlineNode | PhrasingNode | ListItemNode)[],
): string {
  return nodes
    .map((node) => {
      switch (node.type) {
        case 'text':
          return node.value;
        case 'inlineCode':
        case 'codeBlock':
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
          return 'children' in node ? plainText(node.children) : '';
      }
    })
    .join('');
}

const title = (value: string | null | undefined) =>
  value === null || value === undefined || value === '' ? null : decodeReferences(value);

const nonEmpty = (value: string | undefined) =>
  value === undefined || value === '' ? null : value;

/**
 * A `<picture>`'s image: its `<img>` with the `<source>`s before it, `inner` being its tokens, which
 * may be only those and spaces; else `undefined`.
 */
function picture(inner: readonly Token[], reading: Reading): InlineNode | undefined {
  const sources: ImageSource[] = [];
  let image: InlineNode | undefined;
  for (const token of inner) {
    const tag = tokenTag(token, reading.rules);
    if (tag?.kind === 'opening' && image === undefined && tag.name === 'source') {
      const source = imageSource(tag, reading.urlTransform);
      if (source !== undefined) sources.push(source);
    } else if (tag?.kind === 'opening' && image === undefined && tag.name === 'img') {
      [image] = tagNodes(tag, [], [], reading);
    } else if (token.type !== 'text' || token.raw.trim() !== '') return undefined;
  }
  return image?.type === 'image' && sources.length > 0 ? {...image, sources} : image;
}

/**
 * The nodes of the tag `tag` around `children`, made of the tokens `inner`: a node of Markdown's,
 * or an element. `<code>` holds its source; `<a>` and `<img>` are a link and a picture only with an
 * address `safety.ts` allows, else `<a>` an anchor with an `id` or `name`, or its content, and
 * `<img>` its description. A `<picture>` of `<source>`s and an `<img>` is the picture.
 */
function tagNodes(
  tag: OpeningTag,
  children: InlineNode[],
  inner: readonly Token[],
  reading: Reading,
): InlineNode[] {
  const {name, attributes} = tag;
  switch (name) {
    case 'br':
      return [{type: 'break'}];
    case 'a': {
      const href = attributes.get('href');
      const target = href === undefined ? null : linkTarget(href, reading.urlTransform);
      if (target !== null)
        return [{type: 'link', target, title: nonEmpty(attributes.get('title')), children}];
      const anchor = new Map([...attributes].filter(([key]) => key !== 'href'));
      if (!anchor.has('id') && !anchor.has('name')) return children;
      return [
        {
          type: 'element',
          name,
          attributes: elementAttributes(anchor, reading.urlTransform),
          children,
        },
      ];
    }
    case 'img': {
      const alt = attributes.get('alt') ?? '';
      const written = attributes.get('src');
      const src = written === undefined ? null : safeSrc(written, reading.urlTransform);
      if (src === null) return [{type: 'text', value: alt}];
      const size = (name: string) => nonEmpty(attributes.get(name)) ?? undefined;
      return [
        {
          type: 'image',
          src,
          alt,
          title: nonEmpty(attributes.get('title')),
          width: size('width'),
          height: size('height'),
        },
      ];
    }
    case 'picture': {
      const image = picture(inner, reading);
      return image === undefined ? children : [image];
    }
    case 'source':
      return [];
    default:
      if (isMarkdownTag(name)) return [markdownTags[name](children)];
      return [
        {
          type: 'element',
          name,
          attributes: elementAttributes(attributes, reading.urlTransform),
          children,
        },
      ];
  }
}

type InlineToken = Exclude<ElanorToken, {readonly type: 'html'}>;

function inlineNodes(token: InlineToken, reading: Reading, depth: number): InlineNode[] {
  switch (token.type) {
    case 'text':
      // marked decodes numeric character references only: decode the source, once.
      return [{type: 'text', value: decodeReferences(token.raw)}];
    case 'escape':
      return [{type: 'text', value: token.text}];
    case 'strong':
      return [{type: 'strong', children: inline(token.tokens, reading, depth)}];
    case 'em':
      return [{type: 'emphasis', children: inline(token.tokens, reading, depth)}];
    case 'del':
      return [{type: 'strikethrough', children: inline(token.tokens, reading, depth)}];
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
      const children = inline(token.tokens, reading, depth);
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
      const alt = plainText(inline(token.tokens, reading, depth));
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

const isBlank = (character: string | undefined) => character === '\n' || isSpaceOrTab(character);

function trimEnds(tokens: readonly Token[]): Token[] {
  const trimmed = [...tokens];
  const first = trimmed[0];
  if (first !== undefined) {
    trimmed[0] = trimText(first, (raw) => {
      let start = 0;
      while (isBlank(raw[start])) start++;
      return raw.slice(start);
    });
  }
  const last = trimmed.at(-1);
  if (last !== undefined) {
    trimmed[trimmed.length - 1] = trimText(last, (raw) => {
      let end = raw.length;
      while (end > 0 && isBlank(raw[end - 1])) end--;
      return raw.slice(0, end);
    });
  }
  return trimmed;
}

function paragraph(tokens: readonly Token[], reading: Reading, depth: number): ParagraphNode {
  return {type: 'paragraph', children: inline(trimEnds(tokens), reading, depth)};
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

function tableRow(
  cells: readonly Tokens.TableCell[],
  reading: Reading,
  depth: number,
): TableRowNode {
  return {
    type: 'tableRow',
    children: cells.map((cell) => ({
      type: 'tableCell',
      align: tableAlign(cell.align),
      children: inline(cell.tokens, reading, depth),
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

function listItem(item: Tokens.ListItem, reading: Reading, depth: number): ListItemNode {
  // Numbered before its nested items, in the order the text has them.
  const task = item.task ? {checked: item.checked === true, index: reading.tasks.next++} : null;
  return {type: 'listItem', task, children: blocks(item.tokens, reading, depth, 'li')};
}

const taskCount = (nodes: readonly (BlockNode | PhrasingNode)[]): number =>
  nodes.reduce((count, node) => {
    if (node.type === 'blockquote' || node.type === 'element')
      return count + taskCount(node.children);
    if (node.type !== 'list') return count;
    return node.children.reduce(
      (items, item) => items + (item.task === null ? 0 : 1) + taskCount(item.children),
      count,
    );
  }, 0);

function blockNodes(token: ElanorToken, reading: Reading, depth: number): BlockNode[] {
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
      return [paragraph(token.tokens ?? [], reading, depth)];
    case 'heading':
      return [
        {
          type: 'heading',
          depth: headingDepth(token.depth),
          children: inline(token.tokens, reading, depth),
        },
      ];
    case 'hr':
      return [{type: 'thematicBreak'}];
    case 'blockMath':
      return [{type: 'math', tex: token.tex, layout: 'display'}];
    case 'blockquote':
      return [{type: 'blockquote', children: blocks(token.tokens, reading, depth)}];
    case 'code':
      return [codeBlock(token)];
    case 'list': {
      const children = token.items.map((item) => listItem(item, reading, depth));
      return [
        token.ordered
          ? {type: 'list', ordered: true, start: Number(token.start), loose: token.loose, children}
          : {type: 'list', ordered: false, loose: token.loose, children},
      ];
    }
    case 'table': {
      const head = tableRow(token.header, reading, depth);
      const body = token.rows.map((row) => tableRow(row, reading, depth));
      return [{type: 'table', head, body, columnWidths: columnWidths([head, ...body])}];
    }
    case 'html': {
      const raw = htmlText(token);
      if (isBreak(raw, reading.rules)) return [{type: 'break'}];
      return [{type: 'paragraph', children: [{type: 'text', value: raw}]}];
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

const asWritten = (text: string): ParagraphNode => ({
  type: 'paragraph',
  children: [{type: 'text', value: text}],
});

/** Inline nodes, and whether any content is in them. */
interface InlineContent {
  readonly nodes: readonly InlineNode[];
  readonly content: boolean;
}

/**
 * `nodes` without the line breaks they start with, `\r` too, also in a link, which may render as
 * its content (a local one does, and any in a link).
 */
function withoutBreaksFirst(nodes: readonly InlineNode[]): InlineContent {
  const kept: InlineNode[] = [];
  let content = false;
  for (const node of nodes) {
    if (content) kept.push(node);
    else if (node.type === 'text') {
      const value = node.value.replace(/^[\r\n]+/, '');
      content = value !== '';
      if (content) kept.push({type: 'text', value});
    } else if (node.type === 'link' || (node.type === 'element' && node.name === 'a')) {
      const inner = withoutBreaksFirst(node.children);
      kept.push({...node, children: inner.nodes});
      content = inner.content;
    } else {
      kept.push(node);
      content = true;
    }
  }
  return {nodes: kept, content};
}

/**
 * A `<pre>`'s children without the line breaks its content starts with, `\r` too, also in what may
 * render as its content and after what renders as nothing. A browser drops only the first, but
 * React writes one in front for it to drop only when a `<pre>` holds a string alone: Elanor drops
 * them all.
 */
function withoutLeadingBreaks(
  children: readonly (BlockNode | PhrasingNode)[],
): readonly (BlockNode | PhrasingNode)[] {
  const [first, ...rest] = children;
  if (first?.type !== 'phrasing') return children;
  const {nodes, content} = withoutBreaksFirst(first.children);
  if (content) return [{...first, children: nodes}, ...rest];
  const after = withoutLeadingBreaks(rest);
  return nodes.length === 0 ? after : [{...first, children: nodes}, ...after];
}

const nonEmptyParagraph = (node: ParagraphNode): ParagraphNode[] =>
  node.children.length === 0 ? [] : [node];

function partNodes(
  part: Exclude<FlowPart, {readonly kind: 'run'}>,
  reading: Reading,
  depth: number,
): BlockNode[] {
  switch (part.kind) {
    case 'block':
      return blockNodes(known(part.token), reading, depth);
    case 'parsed': {
      const {breaks, urlTransform, allowedTags, definitions} = reading;
      const nodes = part.blocks.nodes(breaks, urlTransform, allowedTags, definitions);
      reading.tasks.next += taskCount(nodes);
      return [...nodes];
    }
    case 'paragraph':
      return nonEmptyParagraph(paragraph(part.tokens, reading, depth));
    case 'literal':
      return [asWritten(part.text)];
    case 'element':
      return [element(part.tag, part.parts, reading, part.implied ? depth : depth + 1)];
  }
}

/**
 * An element of raw HTML among blocks, its content `depth` tags deep: blocks, elements, and the
 * inline content between them. A `<pre>` keeps its spaces. A tag with a block of Markdown's draws
 * as that block, where what it holds fits it.
 */
function element(
  tag: OpeningTag,
  parts: readonly FlowPart[],
  reading: Reading,
  depth: number,
): BlockNode {
  const inner = tag.name === 'pre' ? {...reading, preformatted: true} : reading;
  const children = parts.flatMap<BlockNode | PhrasingNode>((part) => {
    if (part.kind !== 'run') return partNodes(part, inner, depth);
    const nodes = inline(inner.preformatted ? part.tokens : trimEnds(part.tokens), inner, depth);
    return nodes.length === 0 ? [] : [{type: 'phrasing', children: nodes}];
  });
  const node: ElementNode<BlockNode | PhrasingNode> = {
    type: 'element',
    name: tag.name,
    attributes: elementAttributes(tag.attributes, reading.urlTransform),
    children: tag.name === 'pre' ? withoutLeadingBreaks(children) : children,
  };
  return markdownBlock(node, parts) ?? node;
}

/** `children` that are all inline content, as inline nodes, or `undefined`. */
const inlineOnly = (children: readonly (BlockNode | PhrasingNode)[]) =>
  children.every((child) => child.type === 'phrasing')
    ? children.flatMap((child) => (child.type === 'phrasing' ? child.children : []))
    : undefined;

/** `children` as blocks: inline content as a paragraph. */
const asBlocks = (children: readonly (BlockNode | PhrasingNode)[]): BlockNode[] =>
  children.map((child) =>
    child.type === 'phrasing' ? {type: 'paragraph', children: child.children} : child,
  );

/** A list's start, as a browser reads `<ol start>`: 1 without one. */
const listStart = (written: string | undefined) => {
  const start = /^\s*([-+]?\d+)/.exec(written ?? '')?.[1];
  return start === undefined ? 1 : Number.parseInt(start, 10);
};

/**
 * The block of Markdown's a raw element draws as, `parts` being what it laid out of: `<p>`,
 * `<h1>` to `<h6>` of inline content, `<blockquote>`, `<hr>`, and `<ul>` and `<ol>` of `<li>`s
 * alone, loose where an item holds a `<p>`. Else `undefined`: the element draws as itself.
 */
function markdownBlock(
  {name, attributes, children}: ElementNode<BlockNode | PhrasingNode>,
  parts: readonly FlowPart[],
): BlockNode | undefined {
  const align = blockAlign(attributes.align);
  const content = inlineOnly(children);
  if (name === 'p' && content !== undefined) return {type: 'paragraph', align, children: content};
  if (isHeading(name) && content !== undefined)
    return {type: 'heading', depth: headingDepths[name], align, children: content};
  if (name === 'blockquote') return {type: 'blockquote', children: asBlocks(children)};
  if (name === 'hr') return {type: 'thematicBreak'};
  if (name !== 'ul' && name !== 'ol') return undefined;
  const items = children.flatMap((child) =>
    child.type === 'element' && child.name === 'li' ? [child] : [],
  );
  if (items.length < children.length) return undefined;
  const loose = parts.some(
    (item) =>
      item.kind === 'element' &&
      item.parts.some((part) => part.kind === 'element' && part.tag.name === 'p'),
  );
  const listItems = items.map((item): ListItemNode => ({
    type: 'listItem',
    task: null,
    children: asBlocks(item.children),
  }));
  return name === 'ol'
    ? {type: 'list', ordered: true, start: listStart(attributes.start), loose, children: listItems}
    : {type: 'list', ordered: false, loose, children: listItems};
}

function blocks(
  tokens: readonly FlowBlock[],
  reading: Reading,
  depth: number,
  container?: string,
): BlockNode[] {
  return flow(tokens, reading.rules, depth, {container})
    .parts()
    .flatMap((part) =>
      part.kind === 'run'
        ? nonEmptyParagraph(paragraph(part.tokens, reading, depth))
        : partNodes(part, reading, depth),
    );
}

function reading(
  options: ParseOptions,
  context: BlockContext,
  definitions: LinkDefinitions | undefined,
): Reading {
  const {breaks = false, taskOffset = 0, urlTransform, allowedTags} = options;
  return {
    breaks,
    allowedTags,
    urlTransform,
    definitions,
    rules: htmlRules(allowedTags),
    tasks: {next: taskOffset},
    preformatted: context.preformatted,
  };
}

/**
 * The nodes of an element's blocks (`MarkdownBlocks`' held parts): `pieces`, each a source read
 * with the others or blocks parsed on their own, in order, with the text's `definitions`.
 * `undefined` should the sources not cut into tokens where the parsed blocks go, or hold a link
 * reference definition, which `MarkdownBlocks` keeps out of parts: then the whole parses.
 */
export function parseWithParts(
  pieces: readonly (string | ParsedBlocks)[],
  options: ParseOptions,
  definitions: LinkDefinitions | undefined,
): readonly BlockNode[] | undefined {
  const sources = pieces.map((piece) => (piece instanceof ParsedBlocks ? '' : piece));
  const tokens = lex(
    readable(sources.join(''), options),
    options.breaks ?? false,
    links(definitions),
  );
  if (tokens.some((token) => token.type === 'def')) return undefined;
  const placed: FlowBlock[] = [];
  let next = 0;
  for (const piece of pieces) {
    if (piece instanceof ParsedBlocks) {
      placed.push(piece);
      continue;
    }
    let length = 0;
    while (length < piece.length) {
      const token = tokens[next++];
      if (token === undefined) return undefined;
      placed.push(token);
      length += token.raw.length;
    }
    if (length !== piece.length) return undefined;
  }
  return blocks(placed, reading(options, topLevel, definitions), 0);
}

/**
 * `text`'s blocks in `context`. `definitions`: those of the text it's a block of, its own among
 * them as far as they're written, which its references find; without them, it finds its own, as
 * `parse` does.
 */
export function parseIn(
  context: BlockContext,
  text: string,
  options: ParseOptions,
  definitions?: LinkDefinitions,
): readonly BlockNode[] {
  const tokens = lex(
    readable(normalizeLineBreaks(text), options),
    options.breaks ?? false,
    links(definitions),
  );
  return blocks(tokens, reading(options, context, definitions), context.depth);
}

/**
 * How a text reads with some definitions: what it shows, as JSON, each address as written, and the
 * labels of link reference definitions it looks up, found or not. Lines that break or not, it looks
 * up the same.
 */
export interface Lexed {
  readonly shown: string;
  readonly lookedUp: ReadonlySet<string>;
}

/** A `urlTransform` that keeps each address as written, so that two show otherwise. */
const addressesAsWritten: UrlTransform = (url) => `/u-${encodeURIComponent(url)}`;

/** How `text` reads with `definitions`. */
export function lexedWith(
  text: string,
  definitions: LinkDefinitions,
  allowedTags: AllowedTags | undefined,
): Lexed {
  const lookedUp = new Set<string>();
  const options = {allowedTags, urlTransform: addressesAsWritten};
  const tokens = lex(readable(text, options), false, links(definitions, lookedUp));
  const shown = blocks(tokens, reading(options, topLevel, definitions), 0);
  return {shown: JSON.stringify(shown), lookedUp};
}

/**
 * `text` as `parse` reads it: with an allowlist, a NUL as U+FFFD, as GitHub reads Markdown, where a
 * page's HTML parser would drop it, and with it the text it may be all of.
 */
export const readable = (text: string, {allowedTags}: ParseOptions): string =>
  allowedTags === undefined ? text : text.replaceAll('\0', '\uFFFD');

/**
 * `text`'s blocks: CommonMark with GitHub's tables, task lists, strikethrough and autolinks, and
 * formulas and Mermaid diagrams. Raw HTML shows as written, except the tags `allowedTags` draws (by
 * default a few formatting tags), and only web and mail addresses become links, and the paths on
 * the page's own site a `urlTransform` gives.
 */
export function parse(text: string, options: ParseOptions = {}): readonly BlockNode[] {
  return parseIn(topLevel, text, options);
}
