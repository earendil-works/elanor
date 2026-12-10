import type {ClipboardEventHandler, ComponentType, ReactNode} from 'react';

import type {
  CodeBlockNode,
  DiagramNode,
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

/** A table: its head row, and its body rows, which may be none. */
export interface MarkdownTableProps {
  readonly head: ReactNode;
  readonly body: ReactNode;
}

/** `head`: the row or cell is in the table's head. */
export interface MarkdownTableRowProps extends MarkdownContentProps {
  readonly head: boolean;
}

/**
 * `align`: the column's alignment, or `null` when the delimiter row sets none. `column`: the cell's
 * column, from 0. `columnWidth`: how wide the column's widest text sets, in characters of a
 * monospace font, a wide CJK character or an emoji as two (the table node's `columnWidths`).
 */
export interface MarkdownTableCellProps extends MarkdownContentProps {
  readonly head: boolean;
  readonly align: TableAlign;
  readonly column: number;
  readonly columnWidth: number;
}

export type MarkdownCodeBlockProps = NodeProps<CodeBlockNode>;

export type MarkdownMathProps = NodeProps<MathNode>;

export type MarkdownDiagramProps = NodeProps<DiagramNode>;

export type MarkdownInlineCodeProps = NodeProps<InlineCodeNode>;

export interface MarkdownLinkProps extends MarkdownContentProps, NodeProps<LinkNode> {}

export type MarkdownImageProps = NodeProps<ImageNode>;

export type MarkdownMentionProps = NodeProps<MentionNode>;

export type MarkdownFileReferenceProps = NodeProps<FileReferenceNode>;

/**
 * What each construct renders as, by its node type. Every entry gets Elanor's props for it, its
 * content as `children` where it has content. Text renders as text.
 */
export interface MarkdownComponents {
  /** The whole text. */
  readonly root: ComponentType<MarkdownRootComponentProps>;
  readonly paragraph: ComponentType<MarkdownContentProps>;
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
  /** A link. A picture inside a link renders as its description. */
  readonly link: ComponentType<MarkdownLinkProps>;
  readonly image: ComponentType<MarkdownImageProps>;
  /**
   * A run of pictures, with nothing but spaces and line breaks between them: the pictures, a space
   * between each two.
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
}
