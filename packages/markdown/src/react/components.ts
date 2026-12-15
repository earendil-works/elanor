import type {ClipboardEventHandler, ComponentType, ReactNode} from 'react';

import type {
  BlockAlign,
  CodeBlockNode,
  DiagramNode,
  ElementNode,
  FileReferenceNode,
  HeadingNode,
  ImageNode,
  InlineCodeNode,
  LinkNode,
  ListItemNode,
  MathNode,
  MentionNode,
  TableAlign,
} from '../core/index.ts';

/** A node's fields as props: everything but its `type` and its `children`. */
type NodeProps<Node> = Omit<Node, 'type' | 'children'>;

/** The props of a construct that holds other content. */
export interface MarkdownContentProps {
  readonly children: ReactNode;
}

/**
 * The element around the whole text. Spread `onCopy` on it: a copied formula then gives its TeX
 * with its delimiters.
 */
export interface MarkdownRootComponentProps extends MarkdownContentProps {
  readonly onCopy: ClipboardEventHandler<HTMLElement>;
}

/** `align`: a raw `<p align>`'s. */
export interface MarkdownParagraphProps extends MarkdownContentProps {
  readonly align?: BlockAlign | undefined;
}

/** `align`: a raw `<h1 align>`'s. */
export interface MarkdownHeadingProps extends MarkdownContentProps, NodeProps<HeadingNode> {}

/**
 * `loose`: the items are separated by blank lines, and their paragraphs render as `paragraph`. In
 * a tight list, an item's paragraph is its text alone. `start`: a numbered list's first number.
 */
export type MarkdownListProps = MarkdownContentProps &
  (
    | {readonly ordered: false; readonly loose: boolean}
    | {readonly ordered: true; readonly loose: boolean; readonly start: number}
  );

export interface MarkdownListItemProps extends MarkdownContentProps, NodeProps<ListItemNode> {}

/**
 * A table: its head rows, and its body rows, which may be none. A raw `<table>` may have no head,
 * `null`, and a `<caption>`; a table of Markdown's has neither.
 */
export interface MarkdownTableProps {
  readonly head: ReactNode;
  readonly body: ReactNode;
  readonly caption?: ReactNode;
}

/**
 * `head`: the row is in the table's head. `spannedEdges`: in a raw table, the table's edges that
 * cells of the rows above take with `rowspan`, as Table's row has them.
 */
export interface MarkdownTableRowProps extends MarkdownContentProps {
  readonly head: boolean;
  readonly spannedEdges?: 'start' | 'end' | 'both' | undefined;
}

/**
 * `head`: the cell heads its column, as in the table's head or a raw `<th>`. `align`: the column's
 * alignment, or `null` when the delimiter row, or a raw cell's `align`, sets none. `column`: the
 * cell's column, from 0. `columnWidth`: how wide the column's widest text sets, in characters of a
 * monospace font, a wide CJK character or an emoji as two (the table node's `columnWidths`).
 * `colSpan` and `rowSpan`: a raw cell's.
 */
export interface MarkdownTableCellProps extends MarkdownContentProps {
  readonly head: boolean;
  readonly align: TableAlign;
  readonly column: number;
  readonly columnWidth: number;
  readonly colSpan?: number | undefined;
  readonly rowSpan?: number | undefined;
}

export type MarkdownCodeBlockProps = NodeProps<CodeBlockNode>;

export type MarkdownMathProps = NodeProps<MathNode>;

export type MarkdownDiagramProps = NodeProps<DiagramNode>;

export type MarkdownInlineCodeProps = NodeProps<InlineCodeNode>;

export interface MarkdownLinkProps extends MarkdownContentProps, NodeProps<LinkNode> {}

/**
 * `inLink`: the picture is inside a link, at any depth, or another thing a press acts on, such as a
 * `<details>`' summary: it isn't pressable itself.
 */
export interface MarkdownImageProps extends NodeProps<ImageNode> {
  readonly inLink: boolean;
}

export type MarkdownMentionProps = NodeProps<MentionNode>;

export type MarkdownFileReferenceProps = NodeProps<FileReferenceNode>;

/**
 * A raw `<details>`: `open`, whether it's written open, `summary`, what its `<summary>` holds, or
 * `null` without one, and `children`, the rest.
 */
export interface MarkdownDetailsProps extends MarkdownContentProps {
  readonly open: boolean;
  readonly summary: ReactNode;
}

/**
 * `name`: the tag's, in lower case. `attributes`: those the allowlist keeps, by their HTML names,
 * as written, each address checked and `id` with the prefix `user-content-`. `children`: its
 * content, none for a void element such as `<hr>`.
 */
export interface MarkdownElementProps extends MarkdownContentProps, NodeProps<ElementNode> {}

/**
 * What each construct renders as, by its node type. Every entry gets Elanor's props for it, its
 * content as `children` where it has content. Text renders as text.
 */
export interface MarkdownComponents {
  /** The whole text. */
  readonly root: ComponentType<MarkdownRootComponentProps>;
  readonly paragraph: ComponentType<MarkdownParagraphProps>;
  readonly heading: ComponentType<MarkdownHeadingProps>;
  readonly thematicBreak: ComponentType;
  readonly blockquote: ComponentType<MarkdownContentProps>;
  readonly list: ComponentType<MarkdownListProps>;
  readonly listItem: ComponentType<MarkdownListItemProps>;
  readonly table: ComponentType<MarkdownTableProps>;
  readonly tableRow: ComponentType<MarkdownTableRowProps>;
  readonly tableCell: ComponentType<MarkdownTableCellProps>;
  readonly codeBlock: ComponentType<MarkdownCodeBlockProps>;
  /** `$…$`, `\(…\)`, `$$…$$`, `\[…\]` and ```math blocks. */
  readonly math: ComponentType<MarkdownMathProps>;
  readonly diagram: ComponentType<MarkdownDiagramProps>;
  /** A line break in a paragraph, or a `<br>` on a line of its own between blocks. */
  readonly break: ComponentType;
  readonly strong: ComponentType<MarkdownContentProps>;
  readonly emphasis: ComponentType<MarkdownContentProps>;
  readonly strikethrough: ComponentType<MarkdownContentProps>;
  readonly inlineCode: ComponentType<MarkdownInlineCodeProps>;
  /**
   * A link. A picture inside it renders with `inLink`, a link inside it as its content, and the
   * components inside it read `useMarkdownInLink()` as `true`. Treat its `children` as opaque React
   * nodes: they're one element around the label, never the label's text.
   */
  readonly link: ComponentType<MarkdownLinkProps>;
  readonly image: ComponentType<MarkdownImageProps>;
  /**
   * A run of pictures, with nothing but spaces and line breaks between them: the pictures, a space
   * between each two. Not inside a link, where each picture renders on its own.
   */
  readonly images: ComponentType<MarkdownContentProps>;
  /** `<kbd>` */
  readonly keyboard: ComponentType<MarkdownContentProps>;
  /** `<sub>` */
  readonly subscript: ComponentType<MarkdownContentProps>;
  /** `<sup>` */
  readonly superscript: ComponentType<MarkdownContentProps>;
  /** `<u>` */
  readonly underline: ComponentType<MarkdownContentProps>;
  /** `<mark>` */
  readonly highlight: ComponentType<MarkdownContentProps>;
  /** `<small>` */
  readonly small: ComponentType<MarkdownContentProps>;
  readonly mention: ComponentType<MarkdownMentionProps>;
  readonly fileReference: ComponentType<MarkdownFileReferenceProps>;
  /** A raw `<details>`, which a press on its summary opens and closes. */
  readonly details: ComponentType<MarkdownDetailsProps>;
  /**
   * The other raw HTML tags an allowlist draws, by their names in lower case, such as `div` or a
   * tag of yours: `{citation: Citation}`. A tag not listed renders as itself, with
   * `MarkdownElement`. Raw `<a>`, `<img>`, `<b>`, `<p>`, `<h1>`, `<table>`, `<ul>` and the other
   * tags of Markdown's constructs render as those: `link`, `image`, `strong`, `paragraph`,
   * `heading`, `table`, `list`…
   */
  readonly elements: Readonly<Partial<Record<string, ComponentType<MarkdownElementProps>>>>;
}
