// Elanor's Markdown node tree: what `parse` returns and the react subpath draws. Each construct has its
// own `type`. Nodes hold what a renderer needs and nothing of the parser behind them.
import type {SafeHref} from './safety.ts';

export type BlockNode =
  | ParagraphNode
  | HeadingNode
  | ThematicBreakNode
  | BlockquoteNode
  | ListNode
  | TableNode
  | CodeBlockNode
  | MathNode<'display'>
  | DiagramNode
  | BreakNode;

export type InlineNode =
  | TextNode
  | StrongNode
  | EmphasisNode
  | StrikethroughNode
  | InlineCodeNode
  | LinkNode
  | ImageNode
  | BreakNode
  | MathNode
  | KeyboardNode
  | SubscriptNode
  | SuperscriptNode
  | UnderlineNode
  | HighlightNode
  | SmallNode
  | MentionNode
  | FileReferenceNode;

export interface ParagraphNode {
  readonly type: 'paragraph';
  readonly children: readonly InlineNode[];
}

/** The number of `#`, or 1 and 2 for a heading underlined with `=` and `-`. */
export type HeadingDepth = 1 | 2 | 3 | 4 | 5 | 6;

export interface HeadingNode {
  readonly type: 'heading';
  readonly depth: HeadingDepth;
  readonly children: readonly InlineNode[];
}

export interface ThematicBreakNode {
  readonly type: 'thematicBreak';
}

export interface BlockquoteNode {
  readonly type: 'blockquote';
  readonly children: readonly BlockNode[];
}

/**
 * `loose`: CommonMark's loose list, whose items are separated by blank lines. A tight list's
 * paragraphs are drawn without paragraph spacing.
 */
export interface BulletListNode {
  readonly type: 'list';
  readonly ordered: false;
  readonly loose: boolean;
  readonly children: readonly ListItemNode[];
}

/** `start`: the first item's number as written. */
export interface OrderedListNode {
  readonly type: 'list';
  readonly ordered: true;
  readonly start: number;
  readonly loose: boolean;
  readonly children: readonly ListItemNode[];
}

export type ListNode = BulletListNode | OrderedListNode;

/** `task`: the item's checkbox (`- [ ]`, `- [x]`), or `null` for an item without one. */
export interface ListItemNode {
  readonly type: 'listItem';
  readonly task: ListItemTask | null;
  readonly children: readonly BlockNode[];
}

/**
 * `index`: the task's place among the whole text's task items, from 0, so a tick can be kept for it.
 * A block parsed alone counts from `parse`'s `taskOffset`.
 */
export interface ListItemTask {
  readonly checked: boolean;
  readonly index: number;
}

/** A column's alignment from the delimiter row (`:--`, `:-:`, `--:`), or `null` when it sets none. */
export type TableAlign = 'start' | 'center' | 'end' | null;

/**
 * Every row has a cell for each of the head's columns. `columnWidths`: for each column, how wide its
 * widest cell's text sets, head included, in characters of a monospace font: a wide CJK character
 * or an emoji counts as two. A cell's line breaks start new lines; markup counts as its text.
 */
export interface TableNode {
  readonly type: 'table';
  readonly head: TableRowNode;
  readonly body: readonly TableRowNode[];
  readonly columnWidths: readonly number[];
}

export interface TableRowNode {
  readonly type: 'tableRow';
  readonly children: readonly TableCellNode[];
}

export interface TableCellNode {
  readonly type: 'tableCell';
  readonly align: TableAlign;
  readonly children: readonly InlineNode[];
}

/**
 * A fenced or indented code block. `code`: its text, without the line break that ends it.
 * `language`: the first word of its fence's info string, in lower case. `open`: its closing fence
 * hasn't arrived.
 */
export interface CodeBlockNode {
  readonly type: 'codeBlock';
  readonly code: string;
  readonly language: string | null;
  readonly open: boolean;
}

/** Where a formula sits: in a line of text, or on a line of its own. */
export type MathLayout = 'inline' | 'display';

/**
 * A formula in TeX, without its delimiters (`$…$`, `\(…\)`, `$$…$$`, `\[…\]`, a ```math block).
 * Always complete: while it's written, the open rest holds it back, and without its closing delimiter
 * it's text.
 */
export interface MathNode<Layout extends MathLayout = MathLayout> {
  readonly type: 'math';
  readonly tex: string;
  readonly layout: Layout;
}

/**
 * A ```mermaid block: its source, without the line break that ends it. Always complete: while it's
 * written, the open rest holds it back.
 */
export interface DiagramNode {
  readonly type: 'diagram';
  readonly source: string;
}

/** Text as it reads: escapes and character references decoded, raw HTML as written. */
export interface TextNode {
  readonly type: 'text';
  readonly value: string;
}

export interface StrongNode {
  readonly type: 'strong';
  readonly children: readonly InlineNode[];
}

export interface EmphasisNode {
  readonly type: 'emphasis';
  readonly children: readonly InlineNode[];
}

/** `~~text~~`. A single tilde stays text. */
export interface StrikethroughNode {
  readonly type: 'strikethrough';
  readonly children: readonly InlineNode[];
}

export interface InlineCodeNode {
  readonly type: 'inlineCode';
  readonly code: string;
}

/** A link to a web or mail address, or to something local. A link to anything else stays text. */
export interface LinkNode {
  readonly type: 'link';
  readonly target: LinkTarget;
  readonly title: string | null;
  readonly children: readonly InlineNode[];
}

/**
 * Where a link goes. `web`: a web or mail address, or a path on the page's own site that an app's
 * `urlTransform` gave, which a link opens. `local`: a relative or absolute path, a `#fragment`, a
 * `?query` or a Windows path, as written; Elanor shows its label as text and never uses it as an
 * address, but the app may draw it, as a file chip for instance.
 */
export type LinkTarget = WebLinkTarget | LocalLinkTarget;

export interface WebLinkTarget {
  readonly kind: 'web';
  readonly href: SafeHref;
}

export interface LocalLinkTarget {
  readonly kind: 'local';
  readonly raw: string;
}

/** `alt`: the picture's description, as plain text. */
export interface ImageNode {
  readonly type: 'image';
  readonly src: SafeHref;
  readonly alt: string;
  readonly title: string | null;
}

/**
 * A line break: a hard one in a paragraph, any one in a paragraph when `parse` is given `breaks`,
 * and `<br>`. A `<br>` on a line of its own, between blocks, is a block of its own.
 */
export interface BreakNode {
  readonly type: 'break';
}

// Raw HTML stays text, except these tags without attributes. `<b>`, `<i>`, `<s>`, `<del>`, `<em>`,
// `<strong>` and `<code>` become the nodes Markdown writes them as.

/** `<kbd>` */
export interface KeyboardNode {
  readonly type: 'keyboard';
  readonly children: readonly InlineNode[];
}

/** `<sub>` */
export interface SubscriptNode {
  readonly type: 'subscript';
  readonly children: readonly InlineNode[];
}

/** `<sup>` */
export interface SuperscriptNode {
  readonly type: 'superscript';
  readonly children: readonly InlineNode[];
}

/** `<u>` */
export interface UnderlineNode {
  readonly type: 'underline';
  readonly children: readonly InlineNode[];
}

/** `<mark>` */
export interface HighlightNode {
  readonly type: 'highlight';
  readonly children: readonly InlineNode[];
}

/** `<small>` */
export interface SmallNode {
  readonly type: 'small';
  readonly children: readonly InlineNode[];
}

/**
 * `@name`: a person or an agent the text names. Syntax only: the app knows who it is, and draws it
 * as a mention or as the text it was written as.
 */
export interface MentionNode {
  readonly type: 'mention';
  readonly name: string;
}

/**
 * `@place:path`: a file the text names, on a machine (`@devbox:scripts/build.mjs`,
 * `@MacBook:~/Downloads/report.pdf`) or uploaded (`@uploads:screenshot.png`). Syntax only: the app
 * knows the file, and draws it as a chip or as the text it was written as.
 */
export interface FileReferenceNode {
  readonly type: 'fileReference';
  readonly place: string;
  readonly path: string;
}
